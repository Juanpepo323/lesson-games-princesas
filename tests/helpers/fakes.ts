/**
 * Dobles de prueba para el flujo de voz. ATENCIÓN: validan el FLUJO (estados, IDs, turnos),
 * no la calidad acústica ni un micrófono físico.
 */
import type { AudioInput, NarratorLike } from '../../src/voice/controller';
import type { FrameVAD } from '../../src/voice/vad';
import { FRAME } from '../../src/voice/vad';
import type { SegmentTranscriber, TranscribeRequest, VoiceOutcome } from '../../src/voice/types';

export class Deferred<T> {
  promise: Promise<T>;
  resolve!: (v: T) => void;
  reject!: (e: unknown) => void;
  constructor() { this.promise = new Promise<T>((res, rej) => { this.resolve = res; this.reject = rej; }); }
}

export class FakeInput implements AudioInput {
  onFrame: ((f: Float32Array) => void) | null = null;
  opened = 0; closed = 0;
  denyWith: string | null = null;
  /** Si se define, la apertura espera a que la prueba la resuelva (micrófono lento). */
  openGate: Deferred<void> | null = null;
  async open(_profile: unknown, onFrame: (f: Float32Array) => void) {
    this.opened++;
    if (this.openGate) await this.openGate.promise;
    if (this.denyWith) throw Object.assign(new Error('denied'), { code: this.denyWith });
    this.onFrame = onFrame;
    return { settings: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, sampleRate: 48000 } };
  }
  close() { this.closed++; this.onFrame = null; }
  /** Empuja n tramas de 20 ms: «voz» (amplitud 0,3) o silencio con un poco de ruido. */
  push(kind: 'voice' | 'silence', frames: number) {
    for (let i = 0; i < frames; i++) {
      const f = new Float32Array(FRAME);
      for (let k = 0; k < FRAME; k++) f[k] = kind === 'voice' ? 0.3 * Math.sin((2 * Math.PI * 300 * k) / 16000) : 0.001 * Math.sin(k);
      this.onFrame?.(f);
    }
  }
}

/** VAD trivial: voz si la amplitud supera 0,1. */
export class FakeVAD implements FrameVAD {
  readonly id = 'fake';
  readonly noiseFloorDb = -60;
  process(frame: Float32Array) { let p = 0; for (const v of frame) p = Math.max(p, Math.abs(v)); return p > 0.1 ? 1 : 0; }
  reset() {}
}

export class FakeTranscriber implements SegmentTranscriber {
  readonly kind = 'segment' as const;
  readonly id = 'fake-asr';
  readonly where = 'dispositivo' as const;
  ready = false;
  prepareDeferred = new Deferred<void>();
  calls: Array<{ req: TranscribeRequest; d: Deferred<VoiceOutcome> }> = [];
  locales: string[] = [];
  async prepare(locale: string) { this.locales.push(locale); await this.prepareDeferred.promise; this.ready = true; }
  transcribe(req: TranscribeRequest) {
    const d = new Deferred<VoiceOutcome>();
    this.calls.push({ req, d });
    this.locales.push(req.locale);
    return d.promise;
  }
  dispose() {}
  answer(i: number, text: string) { this.calls[i].d.resolve({ kind: 'transcript', alternatives: [{ text }] }); }
}

export class FakeNarrator implements NarratorLike {
  spoken: string[] = [];
  pending: Deferred<void> | null = null;
  autoFinish = false;
  cancelled = 0;
  speak(text: string) {
    this.spoken.push(text);
    if (this.autoFinish) return Promise.resolve();
    this.pending = new Deferred<void>();
    return this.pending.promise;
  }
  finish() { const p = this.pending; this.pending = null; p?.resolve(); }
  cancel() { this.cancelled++; const p = this.pending; this.pending = null; p?.resolve(); }
}

export const tick = () => new Promise((r) => setTimeout(r, 0));
export async function flush(n = 5) { for (let i = 0; i < n; i++) await tick(); }

/** Reconocedor del navegador simulado (Web Speech). Valida el FLUJO, no el reconocimiento. */
export class FakeStreaming {
  readonly kind = 'streaming' as const;
  readonly id = 'navegador';
  readonly where = 'servicio' as const;
  handlers: import('../../src/voice/types').StreamingHandlers | null = null;
  starts: string[] = [];
  aborts = 0;
  start(locale: string, h: import('../../src/voice/types').StreamingHandlers) { this.starts.push(locale); this.handlers = h; }
  abort() { this.aborts++; this.handlers = null; }
  stop() { this.handlers = null; }
  dispose() {}
}
