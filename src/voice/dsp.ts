/**
 * Procesamiento de audio puro (sin APIs del navegador): se usa igual en la app y en el benchmark de Node.
 */

/** Biquad (RBJ cookbook), estado por canal. */
export class Biquad {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  private constructor(private b0: number, private b1: number, private b2: number, private a1: number, private a2: number) {}

  static highpass(sampleRate: number, freq: number, q = Math.SQRT1_2): Biquad {
    const w = (2 * Math.PI * freq) / sampleRate; const cos = Math.cos(w); const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    return new Biquad((1 + cos) / 2 / a0, -(1 + cos) / a0, (1 + cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0);
  }

  static lowpass(sampleRate: number, freq: number, q = Math.SQRT1_2): Biquad {
    const w = (2 * Math.PI * freq) / sampleRate; const cos = Math.cos(w); const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    return new Biquad((1 - cos) / 2 / a0, (1 - cos) / a0, (1 - cos) / 2 / a0, (-2 * cos) / a0, (1 - alpha) / a0);
  }

  process(input: Float32Array, out = new Float32Array(input.length)): Float32Array {
    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
      out[i] = y;
    }
    return out;
  }

  reset() { this.x1 = this.x2 = this.y1 = this.y2 = 0; }
}

export function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return x.length ? Math.sqrt(s / x.length) : 0;
}

export function peak(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; }
  return p;
}

export const toDb = (v: number) => 20 * Math.log10(Math.max(v, 1e-9));

/**
 * Remuestreo con sinc enventanado (Blackman), apto para flujo continuo.
 * Corte en 0,45 × la frecuencia de salida para evitar aliasing.
 */
export class Resampler {
  private buf: Float32Array = new Float32Array(0);
  private pos = 0; // posición fraccional del próximo sample de salida en `buf`
  private readonly ratio: number;
  private readonly half = 16;
  private readonly cutoff: number;

  constructor(readonly inRate: number, readonly outRate: number) {
    this.ratio = inRate / outRate;
    this.cutoff = Math.min(1, outRate / inRate) * 0.9;
  }

  private kernel(t: number): number {
    if (t === 0) return this.cutoff;
    const x = Math.PI * t;
    const w = Math.abs(t) >= this.half ? 0 : 0.42 + 0.5 * Math.cos((Math.PI * t) / this.half) + 0.08 * Math.cos((2 * Math.PI * t) / this.half);
    return (Math.sin(this.cutoff * x) / x) * w;
  }

  process(input: Float32Array): Float32Array {
    if (this.inRate === this.outRate) return input.slice();
    const merged = new Float32Array(this.buf.length + input.length);
    merged.set(this.buf); merged.set(input, this.buf.length);
    const out: number[] = [];
    while (this.pos + this.half < merged.length) {
      const center = Math.floor(this.pos);
      const frac = this.pos - center;
      let acc = 0;
      for (let k = -this.half + 1; k <= this.half; k++) {
        const idx = center + k;
        if (idx < 0 || idx >= merged.length) continue;
        acc += merged[idx] * this.kernel(k - frac);
      }
      out.push(acc);
      this.pos += this.ratio;
    }
    // Conservar las muestras necesarias para la próxima llamada.
    const keepFrom = Math.max(0, Math.floor(this.pos) - this.half);
    this.buf = merged.slice(keepFrom);
    this.pos -= keepFrom;
    return Float32Array.from(out);
  }
}

/** Remuestreo de un búfer completo (benchmark). */
export function resample(input: Float32Array, inRate: number, outRate: number): Float32Array {
  const r = new Resampler(inRate, outRate);
  const a = r.process(input);
  const b = r.process(new Float32Array(64));
  const n = Math.round((input.length * outRate) / inRate);
  const out = new Float32Array(n);
  out.set(a.subarray(0, n)); if (a.length < n) out.set(b.subarray(0, n - a.length), a.length);
  return out;
}

export interface GainResult { samples: Float32Array; gain: number; clipped: boolean }

/**
 * Refuerzo de volumen para voces bajas, medido SOLO sobre tramos con voz (el silencio no diluye la medida).
 * Ganancia máxima 16× (+24 dB), objetivo RMS 0,06, limitador suave para no saturar.
 * No «arregla» una transcripción: solo acerca el nivel al rango con el que se entrenó el ASR.
 */
export function normalizeGain(samples: Float32Array, voicedRms: number, opts: { target?: number; maxGain?: number } = {}): GainResult {
  const target = opts.target ?? 0.06;
  const maxGain = opts.maxGain ?? 16;
  const p = peak(samples);
  const clipped = p >= 0.985;
  let gain = voicedRms > 1e-6 ? target / voicedRms : 1;
  gain = Math.max(1, Math.min(maxGain, gain));
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] * gain;
    // Limitador suave por encima de 0,8.
    out[i] = Math.abs(v) <= 0.8 ? v : Math.sign(v) * (0.8 + 0.19 * Math.tanh((Math.abs(v) - 0.8) / 0.19));
  }
  return { samples: out, gain, clipped };
}

/** Codifica PCM float32 mono como WAV 16 bits (para el proveedor por servidor y el benchmark). */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Uint8Array(buf);
}

/** Decodifica WAV PCM 16 bits / float32 (mono o se mezcla a mono). */
export function decodeWav(bytes: Uint8Array): { samples: Float32Array; sampleRate: number } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('No es WAV');
  let off = 12; let fmt = 1; let channels = 1; let rate = 16000; let bits = 16;
  while (off + 8 <= bytes.length) {
    const id = tag(off); const size = v.getUint32(off + 4, true);
    if (id === 'fmt ') { fmt = v.getUint16(off + 8, true); channels = v.getUint16(off + 10, true); rate = v.getUint32(off + 12, true); bits = v.getUint16(off + 22, true); }
    if (id === 'data') {
      const bps = bits / 8; const n = Math.floor(size / bps / channels);
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let c = 0; c < channels; c++) {
          const o = off + 8 + (i * channels + c) * bps;
          s += fmt === 3 && bits === 32 ? v.getFloat32(o, true) : bits === 16 ? v.getInt16(o, true) / 32768 : bits === 32 ? v.getInt32(o, true) / 2147483648 : (v.getUint8(o) - 128) / 128;
        }
        out[i] = s / channels;
      }
      return { samples: out, sampleRate: rate };
    }
    off += 8 + size + (size % 2);
  }
  throw new Error('WAV sin datos');
}
