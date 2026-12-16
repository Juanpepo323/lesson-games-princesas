/**
 * Genera un corpus SINTÉTICO con espeak-ng (+ ffmpeg para desplazar formantes).
 *
 * ATENCIÓN: no es voz infantil ni voz humana. Sirve para comparar la captura/segmentación
 * (inicio, pausas, volumen bajo, ruido, eco de la narración) y la regla de evaluación de forma
 * reproducible. Los resultados NO reemplazan las pruebas con voces reales de chicos.
 *
 * Uso: npm run bench:synth [-- --per-stage 10]
 * Salida: bench/out/synth/*.wav + manifest.json (bench/out/ está en .gitignore).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getStageItems } from '../src/content';
import type { Item } from '../src/content/model';
import type { Lang } from '../src/core/normalize';
import { numberToSpoken } from '../src/core/numbers';
import { decodeWav, encodeWav, resample } from '../src/voice/dsp';
import { addNoise, concat, dbToLin, scale, silence } from '../src/voice/synth';
import type { ManifestEntry } from './lib/manifest';

const args = process.argv.slice(2);
const PER_STAGE = Number(args[args.indexOf('--per-stage') + 1]) || 10;
const OUT = new URL('./out/synth/', import.meta.url).pathname;
const TMP = join(OUT, '.tmp');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

const SR = 16000;
const WARMUP_MS = 1000;
/** «Hablantes» sintéticos: variantes de espeak-ng. 0–1 → ajuste (tune), 2–5 → prueba (test). */
const VOICES: Record<Lang, string[]> = {
  es: ['es-419', 'es-419+f2', 'es-419+f3', 'es-419+f4', 'es-419+m3', 'es+f5'],
  en: ['en-us', 'en-us+f2', 'en-us+f3', 'en-us+f4', 'en-us+m3', 'en-us+f5'],
};
const split = (speaker: number) => (speaker < 2 ? 'tune' : 'test') as 'tune' | 'test';

function tts(text: string, voice: string, opts: { pitch: number; speed: number; formant?: number }): Float32Array {
  const raw = join(TMP, 'raw.wav');
  execFileSync('espeak-ng', ['-v', voice, '-p', String(opts.pitch), '-s', String(opts.speed), '-w', raw, text]);
  let file = raw;
  if (opts.formant && opts.formant !== 1) {
    // Sube la frecuencia de muestreo declarada (sube tono y formantes) y corrige el tempo: aproxima un tracto vocal más corto.
    const shifted = join(TMP, 'shift.wav');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `asetrate=22050*${opts.formant},aresample=22050,atempo=${(1 / opts.formant).toFixed(4)}`, shifted]);
    file = shifted;
  }
  const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(file)));
  const x = resample(samples, sampleRate, SR);
  return trim(x);
}

function trim(x: Float32Array): Float32Array {
  let a = 0, b = x.length;
  while (a < b && Math.abs(x[a]) < 1e-3) a++;
  while (b > a && Math.abs(x[b - 1]) < 1e-3) b--;
  return x.slice(a, b);
}
function peakNorm(x: Float32Array, db: number) {
  let p = 0; for (const v of x) p = Math.max(p, Math.abs(v));
  return scale(x, p > 0 ? dbToLin(db) / p : 1);
}
function rmsNorm(x: Float32Array, db: number) {
  let e = 0, n = 0; for (const v of x) if (Math.abs(v) > 1e-3) { e += v * v; n++; }
  const r = Math.sqrt(e / Math.max(1, n));
  return scale(x, r > 0 ? dbToLin(db) / r : 1);
}

/** Texto que diría alguien que responde bien. */
function spokenAnswer(item: Item): string {
  const e = item.expected;
  if (e.kind === 'word') return e.accepted[0];
  if (e.kind === 'phrase') return e.words.join(' ');
  if (e.kind === 'number') return numberToSpoken(e.value, item.lang);
  return e.slots.map((s) => ('number' in s ? numberToSpoken(s.number, item.lang) : s.aliases[0])).join(' ');
}
/** Una respuesta claramente equivocada (distractor o número distinto). */
function wrongAnswer(item: Item): string | null {
  const e = item.expected;
  if (e.kind === 'word') return e.distractors?.[0] ?? null;
  if (e.kind === 'number') return numberToSpoken(e.value + (e.value > 3 ? -2 : 2), item.lang);
  if (e.kind === 'phrase') return null;
  return e.distractors?.[0] ?? null;
}

const entries: ManifestEntry[] = [];
let n = 0;
function emit(meta: Omit<ManifestEntry, 'file' | 'speechStartMs' | 'speechEndMs' | 'armAtMs'>, speech: Float32Array | null, layout: { leadMs: number; tailMs: number; noise?: { kind: 'pink' | 'brown' | 'hum50'; db: number }; floorDb?: number; pre?: Float32Array }) {
  const lead = silence(layout.leadMs);
  // 1 s de ambiente ANTES de abrir la escucha (en la app: micrófono abierto mientras carga/narra).
  const pre = layout.pre ?? silence(WARMUP_MS);
  const body = speech ?? new Float32Array(0);
  let clip = concat(pre, lead, body, silence(layout.tailMs));
  clip = addNoise(clip, 'pink', dbToLin(layout.floorDb ?? -62), 11 + n);
  if (layout.noise) clip = addNoise(clip, layout.noise.kind, dbToLin(layout.noise.db), 97 + n);
  const file = `${String(n++).padStart(4, '0')}-${meta.lang}-${meta.game}-${meta.condition}.wav`;
  writeFileSync(join(OUT, file), encodeWav(clip, SR));
  const startMs = speech ? ((pre.length + lead.length) / SR) * 1000 : null;
  entries.push({ ...meta, file, armAtMs: (pre.length / SR) * 1000, speechStartMs: startMs, speechEndMs: speech ? startMs! + (body.length / SR) * 1000 : null });
}

for (const lang of ['es', 'en'] as Lang[]) {
  const pools: Item[] = [
    ...getStageItems('picture', lang, 1).slice(0, PER_STAGE),
    ...getStageItems('picture', lang, 5).slice(0, Math.ceil(PER_STAGE / 2)),
    ...getStageItems('reading', lang, 2).slice(0, PER_STAGE),
    ...getStageItems('reading', lang, 6).slice(0, Math.ceil(PER_STAGE / 2)),
    ...getStageItems('math', lang, 2).slice(0, PER_STAGE),
    ...getStageItems('math', lang, 5).slice(0, Math.ceil(PER_STAGE / 2)),
  ];
  pools.forEach((item, idx) => {
    const speaker = idx % VOICES[lang].length;
    const voice = VOICES[lang][speaker];
    const base = { lang, game: item.game, itemId: item.id, speaker: `sint-${lang}-${speaker}`, split: split(speaker), synthetic: true } as const;
    const answer = spokenAnswer(item);
    const isPhrase = item.expected.kind === 'phrase';

    const adult = peakNorm(tts(answer, voice, { pitch: 50, speed: 150 }), -6);
    const child = peakNorm(tts(answer, voice, { pitch: 85, speed: 125, formant: 1.2 }), -6);
    emit({ ...base, condition: 'adulto-claro', truth: 'correct', said: answer }, adult, { leadMs: 600, tailMs: 2800 });
    emit({ ...base, condition: 'agudo-claro', truth: 'correct', said: answer }, child, { leadMs: 600, tailMs: 2800 });
    emit({ ...base, condition: 'agudo-bajito', truth: 'correct', said: answer }, rmsNorm(child, -44), { leadMs: 600, tailMs: 2800 });
    emit({ ...base, condition: 'agudo-ruido', truth: 'correct', said: answer }, rmsNorm(child, -24), { leadMs: 600, tailMs: 2800, noise: { kind: 'pink', db: -34 } });
    emit({ ...base, condition: 'inicio-inmediato', truth: 'correct', said: answer }, child, { leadMs: 30, tailMs: 2800 });
    if (isPhrase || item.game === 'reading') {
      // Lectura lenta: pausas de 1,2–1,6 s entre palabras o sílabas.
      const parts = isPhrase ? answer.split(' ') : (item.hints.find((h) => h.includes('-'))?.split(/[ :]/).pop()?.split('-') ?? [answer]);
      if (parts.length > 1) {
        const pieces: Float32Array[] = [];
        parts.forEach((w, i) => { if (i) pieces.push(silence(i % 2 ? 1600 : 1200)); pieces.push(peakNorm(tts(w, voice, { pitch: 85, speed: 115, formant: 1.2 }), -8)); });
        emit({ ...base, condition: 'pausas-largas', truth: 'correct', said: parts.join(' … ') }, concat(...pieces), { leadMs: 600, tailMs: 3200 });
      }
    }
    const wrong = wrongAnswer(item);
    if (wrong) emit({ ...base, condition: 'respuesta-equivocada', truth: 'incorrect', said: wrong }, peakNorm(tts(wrong, voice, { pitch: 85, speed: 125, formant: 1.2 }), -6), { leadMs: 600, tailMs: 2800 });
    if (idx % 3 === 0) {
      emit({ ...base, condition: 'silencio', truth: 'no-speech', said: '' }, null, { leadMs: 3000, tailMs: 1000 });
      emit({ ...base, condition: 'solo-ruido', truth: 'no-speech', said: '' }, null, { leadMs: 3000, tailMs: 1000, noise: { kind: idx % 2 ? 'brown' : 'hum50', db: -30 } });
      const narr = tts(item.narration, VOICES[lang][0], { pitch: 50, speed: 170 });
      // Cola de la narración (reverberación del altavoz) justo cuando se abre la escucha: últimos 400 ms, bajos.
      const tail = narr.slice(Math.max(0, narr.length - Math.round(0.4 * SR)));
      for (let k = 0; k < tail.length; k++) tail[k] *= 1 - k / tail.length; // se apaga
      emit({ ...base, condition: 'cola-narracion', truth: 'no-speech', said: '' }, peakNorm(tail, -30), { leadMs: 0, tailMs: 2500 });
      // Narración completa captured por el micrófono (p. ej. altavoz fuerte sin cancelación): no debe valer como respuesta.
      emit({ ...base, condition: 'eco-narracion', truth: 'no-speech', said: item.narration }, peakNorm(narr, -20), { leadMs: 0, tailMs: 2500 });
    }
  });
}

rmSync(TMP, { recursive: true, force: true });
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ kind: 'sintetico', generator: 'espeak-ng + ffmpeg (formantes ×1.2)', note: 'No es voz real ni infantil.', entries }, null, 1));
const by = (k: keyof ManifestEntry) => entries.reduce<Record<string, number>>((a, e) => { const v = String(e[k]); a[v] = (a[v] ?? 0) + 1; return a; }, {});
console.log(`Corpus sintético: ${entries.length} clips en ${OUT}`);
console.log('por condición', by('condition'));
console.log('por verdad', by('truth'), 'por split', by('split'));
