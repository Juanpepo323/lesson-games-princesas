/**
 * Banco comparativo de voz: base≈ vs V2 (y variantes) sobre un manifiesto de audio.
 *
 *   npm run bench -- [--manifest bench/out/synth/manifest.json] [--asr none|whisper-base|whisper-small]
 *                    [--vad energy,silero] [--split test|tune|all] [--limit N]
 *
 * Qué compara:
 *  - Captura/segmentación: «base≈» (reimplementación APROXIMADA de los parámetros documentados de la base;
 *    el código original no estaba disponible) vs V2 (VAD por energía en banda de voz con piso adaptativo,
 *    pre-roll, perfiles por actividad, guarda tras la narración) y V2 con Silero VAD.
 *  - Evaluación: «base≈» (similitud ≥ 0,70 o número exacto, sin categoría «no se entendió») vs V2.
 *  - Con --asr: transcripción real con Whisper (Transformers.js en Node, CPU). Si el modelo no puede
 *    descargarse, se informa «no ejecutado»: nunca se inventan transcripciones.
 *
 * Salida: bench/out/report-<fecha>.json y .md (bench/out/ no se versiona).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { getItem, getLexicon } from '../src/content';
import type { Item } from '../src/content/model';
import { evaluate } from '../src/core/evaluator';
import { basicNormalize, LOCALE, tokenize } from '../src/core/normalize';
import { extractNumbers } from '../src/core/numbers';
import { similarity, SPOKEN_THRESHOLD } from '../src/core/similarity';
import type { Verdict } from '../src/core/types';
import { decodeWav, normalizeGain, resample } from '../src/voice/dsp';
import { BaselineEnergyVAD, EnergyVAD, FRAME, SEGMENTER_PROFILES, Segmenter, type FrameVAD, type SegmenterConfig, type SegmenterEvent } from '../src/voice/vad';
import { SileroVAD, type OrtLike } from '../src/voice/vad-silero';
import { segmenterFor } from '../src/game/session';
import { whisperTextToOutcome } from '../src/voice/engines';
import { WHISPER_MODELS } from '../src/voice/whisper-models';
import type { Manifest, ManifestEntry } from './lib/manifest';

const require = createRequire(import.meta.url);
const argv = process.argv.slice(2);
const arg = (k: string, d: string) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const MANIFEST = resolve(arg('manifest', new URL('./out/synth/manifest.json', import.meta.url).pathname));
const ASR = arg('asr', 'none') as 'none' | 'whisper-base' | 'whisper-small';
const VADS = arg('vad', 'energy,silero').split(',');
const SPLIT = arg('split', 'all');
const LIMIT = Number(arg('limit', '0'));
const OUT = new URL('./out/', import.meta.url).pathname;

type SegEv = Extract<SegmenterEvent, { type: 'segment' }>;

/* ───────── Evaluador aproximado de la base ───────── */
function baseEvaluate(item: Item, text: string): Verdict {
  const t = basicNormalize(text);
  if (!t) return 'no-speech';
  const e = item.expected;
  if (e.kind === 'number') { const nums = extractNumbers(tokenize(t), item.lang); return nums.length && nums[nums.length - 1].value === e.value ? 'correct' : 'incorrect'; }
  // Respuestas aceptadas: alias, frase, etiqueta y la combinación de casilleros en orden (lo más favorable a la base).
  const targets = e.kind === 'word' ? e.accepted : e.kind === 'phrase' ? [e.words.join(' ')]
    : [item.answerLabel, e.slots.map((sl) => ('number' in sl ? String(sl.number) : sl.aliases[0])).join(' ')];
  return targets.some((a) => similarity(t, basicNormalize(a)) >= SPOKEN_THRESHOLD) ? 'correct' : 'incorrect';
}

/* ───────── ASR (opcional) ───────── */
interface Asr { id: string; loadMs: number; run(x: Float32Array, lang: 'es' | 'en'): Promise<{ text: string; ms: number }> }
async function loadAsr(): Promise<{ asr: Asr | null; reason?: string }> {
  if (ASR === 'none') return { asr: null, reason: 'sin --asr (solo segmentación y evaluación sobre texto de referencia)' };
  const spec = WHISPER_MODELS[ASR];
  try {
    const tf = await import('@huggingface/transformers');
    tf.env.cacheDir = join(OUT, '.hf-cache');
    const t0 = performance.now();
    const p = await tf.pipeline('automatic-speech-recognition', spec.repo, { revision: spec.revision, dtype: 'q8', device: 'cpu' } as never);
    const loadMs = performance.now() - t0;
    return {
      asr: {
        id: `${ASR}-q8-cpu`, loadMs,
        async run(x, lang) {
          const t = performance.now();
          const out = await (p as unknown as (a: Float32Array, o: unknown) => Promise<{ text: string }>)(x, { language: lang === 'es' ? 'spanish' : 'english', task: 'transcribe', max_new_tokens: 64 });
          return { text: String(out?.text ?? '').trim(), ms: performance.now() - t };
        },
      },
    };
  } catch (e) {
    return { asr: null, reason: `no se pudo cargar ${spec.repo}: ${(e as Error).message?.slice(0, 200)}` };
  }
}

/* ───────── Pipelines de captura ───────── */
interface Pipeline { id: string; label: string; vad: () => Promise<FrameVAD>; cfg: (item: Item) => SegmenterConfig; gain: boolean; guard: boolean; evaluator: 'base' | 'v2'; continuation: boolean }

async function siloFactory(): Promise<(() => Promise<FrameVAD>) | null> {
  try {
    const ort = require('onnxruntime-node') as OrtLike;
    const model = new Uint8Array(readFileSync(new URL('./models/silero_vad.onnx', import.meta.url)));
    return () => SileroVAD.create(ort, model);
  } catch { return null; }
}

function runSegmenter(samples: Float32Array, vad: FrameVAD, cfg: SegmenterConfig, guard: boolean, armAtMs: number) {
  return (async () => {
    const seg = new Segmenter(cfg);
    seg.disarm();
    const armFrame = Math.round(armAtMs / 20);
    const out: SegEv[] = [];
    let discards = 0;
    let frame = 0;
    for (let off = 0; off + FRAME <= samples.length; off += FRAME, frame++) {
      if (frame === armFrame) seg.arm(guard);
      const f = samples.slice(off, off + FRAME);
      const p = await vad.process(f, true);
      for (const ev of seg.push(f, p)) { if (ev.type === 'segment') out.push(ev); else if (ev.type === 'discard') discards++; }
    }
    for (const ev of seg.flush()) if (ev.type === 'segment') out.push(ev);
    return { segments: out, discards };
  })();
}

/* ───────── Métricas ───────── */
interface Row {
  pipeline: string; file: string; lang: string; game: string; condition: string; split: string; truth: string; speaker: string;
  segments: number; detected: boolean; onsetCutMs: number | null; endCutMs: number | null;
  refVerdict: Verdict; asrText?: string; asrVerdict?: Verdict; asrReason?: string; asrMs?: number; cold?: boolean;
}

function pct(a: number, b: number) { return b ? `${((100 * a) / b).toFixed(1)} %` : '—'; }
function quant(xs: number[], q: number) { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; }

async function main() {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Manifest;
  const dir = dirname(MANIFEST);
  let entries = manifest.entries.filter((e) => SPLIT === 'all' || e.split === SPLIT);
  if (LIMIT) entries = entries.slice(0, LIMIT);

  const silero = VADS.includes('silero') ? await siloFactory() : null;
  const pipelines: Pipeline[] = [
    { id: 'base≈', label: 'Base (aprox.): VAD energía 140 Hz, pre-roll 320 ms, fin 1,4 s, evaluador solo similitud', vad: async () => new BaselineEnergyVAD(), cfg: () => SEGMENTER_PROFILES.baseline, gain: false, guard: false, evaluator: 'base', continuation: false },
    { id: 'v2-energia', label: 'V2: VAD energía en banda de voz + piso adaptativo, perfiles por juego, ganancia, evaluador V2', vad: async () => new EnergyVAD(), cfg: segmenterFor, gain: true, guard: true, evaluator: 'v2', continuation: true },
  ];
  if (silero) pipelines.push({ id: 'v2-silero', label: 'V2 con Silero VAD v6.3 (ONNX)', vad: silero, cfg: segmenterFor, gain: true, guard: true, evaluator: 'v2', continuation: true });

  const { asr, reason: asrReason } = await loadAsr();
  console.log(`Manifiesto: ${manifest.kind} · ${entries.length} clips · ASR: ${asr ? asr.id : `no ejecutado (${asrReason})`}`);

  const rows: Row[] = [];
  let first = true;
  for (const [i, e] of entries.entries()) {
    const item = getItem(e.itemId);
    if (!item) { console.warn(`ítem desconocido ${e.itemId}`); continue; }
    const wav = decodeWav(new Uint8Array(readFileSync(join(dir, e.file))));
    const x = wav.sampleRate === 16000 ? wav.samples : resample(wav.samples, wav.sampleRate, 16000);
    const ctx = { lang: item.lang, game: item.game, lexicon: getLexicon(item.game, item.lang) };
    for (const p of pipelines) {
      const vad = await p.vad();
      const { segments } = await runSegmenter(x, vad, p.cfg(item), p.guard, e.armAtMs ?? 0);
      const hasSpeech = e.speechStartMs != null && e.truth !== 'no-speech';
      const overlapping = hasSpeech ? segments.filter((s) => s.endMs > e.speechStartMs! && s.startMs < e.speechEndMs!) : segments;
      const firstSeg = overlapping[0];
      const lastSeg = overlapping[overlapping.length - 1];
      const row: Row = {
        pipeline: p.id, file: e.file, lang: e.lang, game: e.game, condition: e.condition, split: e.split, truth: e.truth, speaker: e.speaker,
        segments: segments.length, detected: hasSpeech ? overlapping.length > 0 : segments.length > 0,
        onsetCutMs: hasSpeech && firstSeg ? Math.max(0, firstSeg.startMs - e.speechStartMs!) : null,
        endCutMs: hasSpeech && lastSeg ? Math.max(0, e.speechEndMs! - lastSeg.endMs) : null,
        // Evaluador con el texto de referencia (como si la transcripción fuera perfecta).
        refVerdict: e.truth === 'no-speech' && e.condition !== 'eco-narracion' ? 'no-speech'
          : p.evaluator === 'base' ? baseEvaluate(item, e.said) : evaluate(item.expected, { alternatives: [{ text: e.said }], source: 'voice', lastNarration: item.narration }, ctx).verdict,
      };
      if (asr) {
        const segs = (p.continuation ? segments : segments.slice(0, 1));
        let verdict: Verdict = 'no-speech'; let text = ''; let reason = 'sin-segmento'; let ms = 0; let partial: string | null = null;
        for (const s of segs) {
          const audio = p.gain ? normalizeGain(s.samples, s.voicedRms).samples : s.samples;
          const r = await asr.run(audio, item.lang);
          ms += r.ms; row.cold = first; first = false;
          const outcome = whisperTextToOutcome(r.text);
          if (outcome.kind !== 'transcript') { verdict = 'no-speech'; reason = 'sin-voz'; text = r.text; if (!p.continuation) break; continue; }
          const said = partial ? `${partial} ${outcome.alternatives[0].text}` : outcome.alternatives[0].text;
          text = said;
          if (p.evaluator === 'base') { verdict = baseEvaluate(item, said); reason = 'base'; break; }
          const ev = evaluate(item.expected, { alternatives: [{ text: said }], source: 'voice', lastNarration: item.narration }, ctx);
          verdict = ev.verdict; reason = ev.reason;
          if (ev.reason === 'posible-corte-final') { partial = said; continue; }
          break;
        }
        Object.assign(row, { asrText: text, asrVerdict: verdict, asrReason: reason, asrMs: ms });
      }
      rows.push(row);
    }
    if ((i + 1) % 50 === 0) console.log(`  ${i + 1}/${entries.length}`);
  }

  /* ───────── Resumen ───────── */
  const groups = (rs: Row[], key: (r: Row) => string) => rs.reduce<Record<string, Row[]>>((a, r) => { (a[key(r)] ??= []).push(r); return a; }, {});
  function summarize(rs: Row[]) {
    const pos = rs.filter((r) => r.truth === 'correct');
    const neg = rs.filter((r) => r.truth !== 'correct');
    const sp = rs.filter((r) => r.truth !== 'no-speech');
    const silent = rs.filter((r) => r.truth === 'no-speech');
    const onset = sp.map((r) => r.onsetCutMs).filter((v): v is number => v != null);
    const end = sp.map((r) => r.endCutMs).filter((v): v is number => v != null);
    const s: Record<string, string | number> = {
      n: rs.length,
      'voz detectada': pct(sp.filter((r) => r.detected).length, sp.length),
      'disparos en silencio/ruido/cola': pct(silent.filter((r) => r.condition !== 'eco-narracion' && r.segments > 0).length, silent.filter((r) => r.condition !== 'eco-narracion').length),
      'corte de inicio >40 ms': pct(onset.filter((v) => v > 40).length, onset.length),
      'corte de final >120 ms': pct(end.filter((v) => v > 120).length, end.length),
      'respuesta partida en >1 segmento': pct(sp.filter((r) => r.segments > 1).length, sp.length),
      'texto ref.: correctas aceptadas': pct(pos.filter((r) => r.refVerdict === 'correct').length, pos.length),
      'texto ref.: falsas aceptaciones': pct(neg.filter((r) => r.refVerdict === 'correct').length, neg.length),
    };
    if (rs.some((r) => r.asrVerdict)) {
      const ms = rs.filter((r) => r.asrMs && !r.cold).map((r) => r.asrMs!);
      Object.assign(s, {
        'ASR: correctas aceptadas': pct(pos.filter((r) => r.asrVerdict === 'correct').length, pos.length),
        'ASR: correctas marcadas incorrectas': pct(pos.filter((r) => r.asrVerdict === 'incorrect').length, pos.length),
        'ASR: «no se entendió»/sin voz (pide repetir)': pct(pos.filter((r) => r.asrVerdict === 'unclear' || r.asrVerdict === 'no-speech').length, pos.length),
        'ASR: falsas aceptaciones (equivocadas)': pct(rs.filter((r) => r.truth === 'incorrect' && r.asrVerdict === 'correct').length, rs.filter((r) => r.truth === 'incorrect').length),
        'ASR: falsas aceptaciones (silencio/ruido/eco)': pct(silent.filter((r) => r.asrVerdict === 'correct').length, silent.length),
        'latencia ASR tibia p50 (ms)': Math.round(quant(ms, 0.5)), 'latencia ASR tibia p95 (ms)': Math.round(quant(ms, 0.95)),
      });
    }
    return s;
  }

  const byPipe = groups(rows, (r) => r.pipeline);
  const report = {
    date: new Date().toISOString(), manifest: { kind: manifest.kind, generator: manifest.generator, note: manifest.note, clips: entries.length, split: SPLIT },
    asr: asr ? { id: asr.id, loadMsCold: Math.round(asr.loadMs), firstCallMs: Math.round(rows.find((r) => r.cold)?.asrMs ?? NaN), machine: `Node ${process.version}, CPU (no es un teléfono)` } : { id: null, reason: asrReason },
    pipelines: pipelines.map((p) => ({ id: p.id, label: p.label })),
    overall: Object.fromEntries(Object.entries(byPipe).map(([k, v]) => [k, summarize(v)])),
    byCondition: Object.fromEntries(Object.entries(byPipe).map(([k, v]) => [k, Object.fromEntries(Object.entries(groups(v, (r) => r.condition)).map(([c, rs]) => [c, summarize(rs)]))])),
    byGameLang: Object.fromEntries(Object.entries(byPipe).map(([k, v]) => [k, Object.fromEntries(Object.entries(groups(v, (r) => `${r.game}/${r.lang}`)).map(([c, rs]) => [c, summarize(rs)]))])),
    rows,
  };

  mkdirSync(OUT, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const base = join(OUT, `report-${manifest.kind}-${ASR}-${stamp}`);
  writeFileSync(`${base}.json`, JSON.stringify(report, null, 1));

  const table = (title: string, data: Record<string, Record<string, string | number>>) => {
    const cols = Object.keys(Object.values(data)[0] ?? {});
    return `### ${title}\n\n| | ${cols.join(' | ')} |\n|---|${cols.map(() => '---').join('|')}|\n${Object.entries(data).map(([k, v]) => `| ${k} | ${cols.map((c) => v[c] ?? '—').join(' | ')} |`).join('\n')}\n`;
  };
  const md = [
    `# Informe de banco de voz (${manifest.kind})`, '',
    `- Fecha: ${report.date}`, `- Clips: ${entries.length} (split: ${SPLIT}) · ${manifest.note ?? ''}`,
    `- ASR: ${asr ? `${asr.id}; carga en frío ${Math.round(asr.loadMs)} ms` : `NO ejecutado — ${asrReason}`}`, '',
    table('Global por pipeline', report.overall),
    ...Object.entries(report.byCondition).map(([k, v]) => table(`Por condición — ${k}`, v)),
    ...Object.entries(report.byGameLang).map(([k, v]) => table(`Por juego/idioma — ${k}`, v)),
  ].join('\n');
  writeFileSync(`${base}.md`, md);
  console.log(`\n${table('Global por pipeline', report.overall)}\nInforme: ${base}.md`);
  process.exit(0);
}

void main().catch((e) => { console.error(e); process.exit(1); });
// LOCALE se importa para mantener el contrato de idioma documentado (es-AR / en-US).
void LOCALE;
