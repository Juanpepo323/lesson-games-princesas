/**
 * Proveedores de reconocimiento intercambiables:
 *  - WhisperLocalEngine  (segment, «en este dispositivo»): Transformers.js en un worker.
 *  - ServerEngine        (segment, «mediante un servicio»): POST /api/transcribe, claves solo en el servidor.
 *  - WebSpeechEngine     (streaming): SpeechRecognition del navegador (motor opaco; compatibilidad).
 */
import type { Locale } from '../core/normalize';
import type { ModelChoice } from '../state/schema';
import { encodeWav } from './dsp';
import type { SegmentTranscriber, StreamingHandlers, StreamingRecognizer, TechnicalCode, TranscribeRequest, VoiceOutcome } from './types';
import { WHISPER_MODELS } from './whisper-models';

const tech = (code: TechnicalCode, message?: string) => Object.assign(new Error(message ?? code), { code });

/** Salidas entre corchetes/paréntesis de Whisper («[Música]», «(risas)») = no hubo habla. */
export function whisperTextToOutcome(text: string): VoiceOutcome {
  const t = text.trim();
  if (!t || /^[[(].*[\])]$/.test(t) || /^[.…,!?¡¿\s-]+$/.test(t)) return { kind: 'no-speech' };
  return { kind: 'transcript', alternatives: [{ text: t }] };
}

export class WhisperLocalEngine implements SegmentTranscriber {
  readonly kind = 'segment' as const;
  readonly where = 'dispositivo' as const;
  readonly id: string;
  private worker: Worker | null = null;
  private seq = 0;
  private waiting = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();
  private loading: Promise<void> | null = null;
  ready = false;
  device: 'webgpu' | 'wasm' | null = null;

  constructor(private model: ModelChoice, private preferGpu = true) { this.id = `local:${model}`; }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./whisper.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'result') { this.waiting.get(m.id)?.resolve(m.text); this.waiting.delete(m.id); }
      else if (m.type === 'error' && m.id !== undefined) { this.waiting.get(m.id)?.reject(tech('transcription-failed', m.message)); this.waiting.delete(m.id); }
    };
    this.worker = w;
    return w;
  }

  prepare(_locale: Locale, signal: AbortSignal, onProgress?: (p: { loaded: number; total: number; file?: string }) => void): Promise<void> {
    if (this.ready) return Promise.resolve();
    if (this.loading) return this.loading;
    const w = this.ensureWorker();
    const spec = WHISPER_MODELS[this.model];
    const files = new Map<string, { loaded: number; total: number }>();
    this.loading = new Promise<void>((resolve, reject) => {
      const onMsg = (ev: MessageEvent) => {
        const m = ev.data;
        if (m.type === 'progress') {
          files.set(m.file ?? '?', { loaded: m.loaded ?? 0, total: m.total ?? 0 });
          const all = [...files.values()];
          onProgress?.({ loaded: all.reduce((a, f) => a + f.loaded, 0), total: all.reduce((a, f) => a + f.total, 0), file: m.file });
        } else if (m.type === 'ready') { cleanup(); this.ready = true; this.device = m.device; resolve(); }
        else if (m.type === 'error' && m.id === undefined) { cleanup(); reject(tech('model-load-failed', m.message)); }
      };
      const onAbort = () => { cleanup(); reject(tech('model-timeout')); };
      const cleanup = () => { w.removeEventListener('message', onMsg); signal.removeEventListener('abort', onAbort); this.loading = null; };
      w.addEventListener('message', onMsg);
      signal.addEventListener('abort', onAbort);
      w.postMessage({ type: 'load', repo: spec.repo, revision: spec.revision, preferGpu: this.preferGpu });
    });
    return this.loading;
  }

  async transcribe(req: TranscribeRequest): Promise<VoiceOutcome> {
    const w = this.ensureWorker();
    const id = ++this.seq;
    const audio = req.segment.samples.slice();
    const text = await new Promise<string>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      req.signal.addEventListener('abort', () => { this.waiting.delete(id); reject(tech('aborted')); }, { once: true });
      w.postMessage({ type: 'transcribe', id, audio, language: req.locale.slice(0, 2) }, [audio.buffer]);
    });
    return whisperTextToOutcome(text);
  }

  dispose() { this.worker?.terminate(); this.worker = null; this.ready = false; }
}

export class ServerEngine implements SegmentTranscriber {
  readonly kind = 'segment' as const;
  readonly where = 'servicio' as const;
  readonly id = 'servidor';
  ready = false;
  constructor(private endpoint = 'api/transcribe') {}

  async prepare(_locale: Locale, signal: AbortSignal) {
    const r = await fetch(this.endpoint.replace(/transcribe$/, 'health'), { signal }).catch(() => null);
    if (!r || !r.ok) throw tech('network', 'El servidor de reconocimiento no responde');
    const j = await r.json().catch(() => ({}));
    if (!j.configured) throw tech('not-configured', 'El servidor no tiene un proveedor ASR configurado');
    this.ready = true;
  }

  async transcribe(req: TranscribeRequest): Promise<VoiceOutcome> {
    const wav = encodeWav(req.segment.samples, 16000);
    const r = await fetch(this.endpoint, { method: 'POST', body: wav as BodyInit, headers: { 'Content-Type': 'audio/wav', 'X-Locale': req.locale }, signal: req.signal });
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) return { kind: 'technical-error', code: 'rate-limited' };
    if (!r.ok) return { kind: 'technical-error', code: (j.error as TechnicalCode) ?? 'transcription-failed', message: j.message };
    const alts = (j.alternatives ?? []).filter((a: { text?: string }) => typeof a.text === 'string' && a.text.trim());
    return alts.length ? { kind: 'transcript', alternatives: alts } : { kind: 'no-speech' };
  }

  dispose() {}
}

/* Tipos mínimos de Web Speech (no están en lib.dom de todos los TS). */
interface SRResultAlt { transcript: string; confidence: number }
interface SREvent { resultIndex: number; results: ArrayLike<ArrayLike<SRResultAlt> & { isFinal: boolean }> }
interface SR {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onaudiostart: (() => void) | null; onspeechstart: (() => void) | null; onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}

export function webSpeechAvailable(): boolean {
  return typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
}

export class WebSpeechEngine implements StreamingRecognizer {
  readonly kind = 'streaming' as const;
  readonly id = 'navegador';
  readonly where = 'servicio' as const; // muchos navegadores envían el audio a un servicio del fabricante
  private rec: SR | null = null;

  start(locale: Locale, h: StreamingHandlers) {
    this.abort();
    const Ctor = (window as unknown as Record<string, new () => SR>).SpeechRecognition ?? (window as unknown as Record<string, new () => SR>).webkitSpeechRecognition;
    if (!Ctor) { h.onError('unsupported'); return; }
    const rec = new Ctor();
    rec.lang = locale; rec.continuous = true; rec.interimResults = false; rec.maxAlternatives = 3;
    rec.onaudiostart = () => h.onAudioStart();
    rec.onspeechstart = () => h.onSpeechStart();
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res.isFinal) continue;
        const alternatives = Array.from({ length: res.length }, (_, k) => ({ text: res[k].transcript, confidence: res[k].confidence || undefined }));
        h.onResult(alternatives.length ? { kind: 'transcript', alternatives } : { kind: 'no-speech' });
      }
    };
    rec.onerror = (e) => {
      const code = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'permission-denied'
        : e.error === 'no-speech' ? 'no-speech' : e.error === 'network' ? 'network' : e.error === 'audio-capture' ? 'audio-capture'
        : e.error === 'language-not-supported' ? 'unsupported' : e.error === 'aborted' ? null : 'transcription-failed';
      if (code) h.onError(code as TechnicalCode | 'no-speech', e.message);
    };
    rec.onend = () => { if (this.rec === rec) this.rec = null; h.onEnd(); };
    this.rec = rec;
    try { rec.start(); } catch (err) { h.onError('audio-capture', String(err)); }
  }

  stop() { this.rec?.stop(); }
  abort() { const r = this.rec; this.rec = null; if (r) { r.onend = null; r.onresult = null; r.onerror = null; try { r.abort(); } catch { /* ya terminado */ } } }
}
