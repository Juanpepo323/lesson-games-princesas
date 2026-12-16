/**
 * VoiceActivityDetector + Segmenter (puros, 16 kHz, tramas de 20 ms = 320 muestras).
 *
 * EnergyVAD V2: energía en banda de voz (250–4000 Hz) relativa a un piso de ruido adaptativo,
 * con histéresis. La banda deja afuera zumbidos de red (50/60 Hz y armónicos bajos) y ruido grave
 * de ventiladores; la voz infantil (F0 ~250–400 Hz) queda dentro.
 *
 * SileroVAD (vad-silero.ts) implementa la misma interfaz con un modelo entrenado; se eligen por benchmark.
 */
import { Biquad, rms, toDb } from './dsp';

export const SAMPLE_RATE = 16000;
export const FRAME_MS = 20;
export const FRAME = (SAMPLE_RATE * FRAME_MS) / 1000; // 320

export interface FrameVAD {
  readonly id: string;
  /** Probabilidad de voz 0–1 para una trama de FRAME muestras. `learn=false` congela el piso de ruido (p. ej. mientras habla la narración). */
  process(frame: Float32Array, learn?: boolean): number | Promise<number>;
  reset(): void;
  /** Nivel del piso de ruido en dBFS (para la UI y el diagnóstico). */
  readonly noiseFloorDb: number;
}

export class EnergyVAD implements FrameVAD {
  readonly id = 'energia-banda-v2';
  private hp = Biquad.highpass(SAMPLE_RATE, 250);
  private hp2 = Biquad.highpass(SAMPLE_RATE, 250);
  private lp = Biquad.lowpass(SAMPLE_RATE, 4000);
  private floor = 0.0005; // lineal
  private frames = 0;
  private tmp = new Float32Array(FRAME);
  /** dB sobre el piso para probabilidad 0,5. */
  constructor(private marginDb = 9, private absMinDb = -64) {}

  get noiseFloorDb() { return toDb(this.floor); }

  process(frame: Float32Array, learn = true): number {
    const band = this.lp.process(this.hp2.process(this.hp.process(frame, this.tmp), this.tmp), this.tmp);
    const level = rms(band);
    const db = toDb(level);
    const floorDb = toDb(this.floor);
    const prob = db < this.absMinDb ? 0 : 1 / (1 + Math.exp(-((db - floorDb - this.marginDb) / 2)));
    if (learn) {
      this.frames++;
      // Piso: baja rápido, sube despacio y solo con tramas que no parecen voz.
      if (level < this.floor) this.floor = this.floor * 0.7 + level * 0.3;
      else if (prob < 0.3) this.floor = this.floor * 0.985 + level * 0.015;
      else if (this.frames < 15) this.floor = this.floor * 0.9 + level * 0.1; // arranque
      this.floor = Math.max(this.floor, 2e-5);
    }
    return prob;
  }

  reset() { this.hp.reset(); this.hp2.reset(); this.lp.reset(); this.floor = 0.0005; this.frames = 0; }
}

/**
 * Reimplementación APROXIMADA del detector de la base a partir de la documentación
 * (pasaaltos 140 Hz, energía de banda completa, umbral adaptativo con histéresis).
 * Se usa solo como referencia en el benchmark; no es el código original.
 */
export class BaselineEnergyVAD implements FrameVAD {
  readonly id = 'base-aprox-140hz';
  private hp = Biquad.highpass(SAMPLE_RATE, 140);
  private floor = 0.001;
  private tmp = new Float32Array(FRAME);
  get noiseFloorDb() { return toDb(this.floor); }
  process(frame: Float32Array, learn = true): number {
    const level = rms(this.hp.process(frame, this.tmp));
    const thr = Math.max(0.004, this.floor * 2.5);
    const prob = level > thr ? 1 : level > thr * 0.6 ? 0.45 : 0;
    if (learn && prob === 0) this.floor = this.floor * 0.98 + level * 0.02;
    return prob;
  }
  reset() { this.hp.reset(); this.floor = 0.001; }
}

export interface SegmenterConfig {
  /** Audio que se conserva antes del inicio detectado (para no perder la primera sílaba). */
  preRollMs: number;
  /** Tramas seguidas con voz para declarar inicio. */
  onsetMs: number;
  /** Silencio necesario para cerrar la respuesta (tolerante a pausas entre sílabas). */
  endSilenceMs: number;
  /** Duración máxima de un segmento (límite de memoria y de espera). */
  maxSegmentMs: number;
  /** Voz mínima acumulada para emitir (filtra golpes y clics). */
  minVoicedMs: number;
  /** Cola conservada después de la última trama con voz. */
  tailMs: number;
  /** Umbral de entrada y de salida (histéresis). */
  startThreshold: number;
  continueThreshold: number;
  /** Tras reactivar la escucha (después de la narración) se ignoran estas ms: cola del altavoz. */
  rearmGuardMs: number;
}

/** Perfiles por actividad: la lectura tolera pausas largas («ma… ri… po… sa»). */
export const SEGMENTER_PROFILES: Record<'picture' | 'reading' | 'reading-phrase' | 'math' | 'baseline', SegmenterConfig> = {
  picture: { preRollMs: 500, onsetMs: 60, endSilenceMs: 1300, maxSegmentMs: 9000, minVoicedMs: 120, tailMs: 300, startThreshold: 0.6, continueThreshold: 0.35, rearmGuardMs: 250 },
  reading: { preRollMs: 500, onsetMs: 60, endSilenceMs: 2000, maxSegmentMs: 12000, minVoicedMs: 120, tailMs: 300, startThreshold: 0.6, continueThreshold: 0.35, rearmGuardMs: 250 },
  'reading-phrase': { preRollMs: 500, onsetMs: 60, endSilenceMs: 2400, maxSegmentMs: 20000, minVoicedMs: 200, tailMs: 300, startThreshold: 0.6, continueThreshold: 0.35, rearmGuardMs: 250 },
  math: { preRollMs: 500, onsetMs: 60, endSilenceMs: 1600, maxSegmentMs: 10000, minVoicedMs: 120, tailMs: 300, startThreshold: 0.6, continueThreshold: 0.35, rearmGuardMs: 250 },
  // Parámetros documentados de la base (para el benchmark comparativo).
  baseline: { preRollMs: 320, onsetMs: 50, endSilenceMs: 1400, maxSegmentMs: 8000, minVoicedMs: 70, tailMs: 180, startThreshold: 0.6, continueThreshold: 0.4, rearmGuardMs: 0 },
};

export type SegmenterEvent =
  | { type: 'speech-start'; atMs: number }
  | { type: 'segment'; samples: Float32Array; voicedMs: number; voicedRms: number; startMs: number; endMs: number; hitMax: boolean; speechAtPrerollStart: boolean }
  | { type: 'discard'; reason: 'too-short'; voicedMs: number };

/**
 * Corta la entrada en respuestas. Puro y síncrono: recibe tramas + probabilidad de voz.
 * Memoria acotada: pre-roll + maxSegmentMs.
 */
export class Segmenter {
  private pre: Float32Array[] = [];
  private seg: Float32Array[] = [];
  private inSpeech = false;
  private onsetFrames = 0;
  private silenceFrames = 0;
  private voicedFrames = 0;
  private voicedEnergy = 0;
  private segFrames = 0;
  private tFrames = 0;
  private startFrame = 0;
  private guardFrames = 0;
  private preProbs: number[] = [];
  private prerollVoiced = false;
  armed = true;

  constructor(readonly cfg: SegmenterConfig) {}

  private ms(frames: number) { return frames * FRAME_MS; }
  private frames(ms: number) { return Math.max(1, Math.round(ms / FRAME_MS)); }

  get speaking() { return this.inSpeech; }

  /** Desactiva la escucha (narración, procesamiento): descarta lo que llegue. */
  disarm() { this.armed = false; this.resetSegment(); this.pre = []; this.preProbs = []; }
  /** `guard`: ignorar los primeros ms (solo tras la narración, por la cola del altavoz). */
  arm(guard = true) { this.armed = true; this.guardFrames = guard ? this.frames(this.cfg.rearmGuardMs) : 0; this.resetSegment(); }

  private resetSegment() {
    this.seg = []; this.inSpeech = false; this.onsetFrames = 0; this.silenceFrames = 0;
    this.voicedFrames = 0; this.voicedEnergy = 0; this.segFrames = 0;
  }

  push(frame: Float32Array, prob: number): SegmenterEvent[] {
    this.tFrames++;
    if (!this.armed) return [];
    if (this.guardFrames > 0) {
      // Durante la guarda (cola del altavoz) no se puede INICIAR una respuesta, pero el audio queda en el
      // pre-roll: si el chico empezó a hablar enseguida, su primera sílaba no se pierde.
      this.guardFrames--;
      this.pre.push(frame); this.preProbs.push(prob);
      const maxPre = this.frames(this.cfg.preRollMs);
      while (this.pre.length > maxPre) { this.pre.shift(); this.preProbs.shift(); }
      return [];
    }
    const out: SegmenterEvent[] = [];
    if (!this.inSpeech) {
      this.pre.push(frame); this.preProbs.push(prob);
      const maxPre = this.frames(this.cfg.preRollMs);
      while (this.pre.length > maxPre) { this.pre.shift(); this.preProbs.shift(); }
      if (prob >= this.cfg.startThreshold) this.onsetFrames++; else this.onsetFrames = 0;
      if (this.onsetFrames >= this.frames(this.cfg.onsetMs)) {
        this.inSpeech = true;
        this.seg = [...this.pre];
        this.segFrames = this.seg.length;
        this.startFrame = this.tFrames - this.seg.length;
        // Voz contada desde el inicio: las tramas de onset que ya estaban en el pre-roll.
        for (let i = this.preProbs.length - this.onsetFrames; i < this.preProbs.length; i++) this.addVoiced(this.pre[i]);
        this.silenceFrames = 0;
        // Si la trama más vieja del pre-roll ya tenía voz, el inicio pudo quedar afuera.
        this.prerollVoiced = this.preProbs.length >= this.frames(this.cfg.preRollMs) && this.preProbs[0] >= this.cfg.continueThreshold;
        out.push({ type: 'speech-start', atMs: this.ms(this.tFrames - this.onsetFrames) });
        this.pre = []; this.preProbs = [];
      }
      return out;
    }
    this.seg.push(frame); this.segFrames++;
    if (prob >= this.cfg.continueThreshold) { this.silenceFrames = 0; this.addVoiced(frame); } else this.silenceFrames++;
    const hitMax = this.segFrames >= this.frames(this.cfg.maxSegmentMs);
    if (this.silenceFrames >= this.frames(this.cfg.endSilenceMs) || hitMax) {
      const keepTail = hitMax ? 0 : Math.max(0, this.silenceFrames - this.frames(this.cfg.tailMs));
      const frames = this.seg.slice(0, this.seg.length - keepTail);
      const voicedMs = this.ms(this.voicedFrames);
      const speechAtPrerollStart = this.prerollVoiced;
      if (voicedMs < this.cfg.minVoicedMs) out.push({ type: 'discard', reason: 'too-short', voicedMs });
      else {
        const total = new Float32Array(frames.length * FRAME);
        frames.forEach((f, i) => total.set(f, i * FRAME));
        out.push({
          type: 'segment', samples: total, voicedMs, voicedRms: Math.sqrt(this.voicedEnergy / Math.max(1, this.voicedFrames)),
          startMs: this.ms(this.startFrame), endMs: this.ms(this.startFrame + frames.length), hitMax, speechAtPrerollStart,
        });
      }
      this.resetSegment();
    }
    return out;
  }

  private addVoiced(frame: Float32Array) {
    this.voicedFrames++;
    const r = rms(frame);
    this.voicedEnergy += r * r;
  }

  /** Cierra lo que haya (p. ej. el usuario toca «Listo»). */
  flush(): SegmenterEvent[] {
    if (!this.inSpeech) return [];
    const frames = this.seg;
    const voicedMs = this.ms(this.voicedFrames);
    const ev: SegmenterEvent[] = voicedMs < this.cfg.minVoicedMs
      ? [{ type: 'discard', reason: 'too-short', voicedMs }]
      : [{
          type: 'segment', samples: (() => { const t = new Float32Array(frames.length * FRAME); frames.forEach((f, i) => t.set(f, i * FRAME)); return t; })(),
          voicedMs, voicedRms: Math.sqrt(this.voicedEnergy / Math.max(1, this.voicedFrames)), startMs: this.ms(this.startFrame),
          endMs: this.ms(this.startFrame + frames.length), hitMax: false, speechAtPrerollStart: this.prerollVoiced,
        }];
    this.resetSegment();
    return ev;
  }
}

/** Corre VAD + segmentador sobre un búfer completo (benchmark y pruebas). */
export async function segmentBuffer(samples: Float32Array, vad: FrameVAD, cfg: SegmenterConfig): Promise<{ events: SegmenterEvent[]; probs: number[] }> {
  const seg = new Segmenter({ ...cfg, rearmGuardMs: 0 });
  const events: SegmenterEvent[] = [];
  const probs: number[] = [];
  for (let off = 0; off + FRAME <= samples.length; off += FRAME) {
    const frame = samples.subarray(off, off + FRAME);
    const p = await vad.process(frame, true);
    probs.push(p);
    events.push(...seg.push(frame.slice(), p));
  }
  events.push(...seg.flush());
  return { events, probs };
}
