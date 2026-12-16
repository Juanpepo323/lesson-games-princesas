/**
 * Señales sintéticas para pruebas y benchmark del detector (NO son voz real).
 * «Voz» = serie armónica con F0 variable y envolvente silábica; sirve para medir el
 * comportamiento del VAD/segmentador ante nivel, pausas y ruido, no la transcripción.
 */
export const SR = 16000;

export function lcg(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Sílaba sintética: armónicos de f0 con formantes aproximados y envolvente suave. */
export function syllable(ms: number, f0: number, amp: number, seed = 1): Float32Array {
  const n = Math.round((ms / 1000) * SR);
  const out = new Float32Array(n);
  const r = lcg(seed);
  const formants = [700 + r() * 300, 1500 + r() * 600, 2800 + r() * 400];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.sin(Math.PI * Math.min(1, i / n)) ** 0.6;
    const f = f0 * (1 + 0.04 * Math.sin(2 * Math.PI * 5 * t));
    let v = 0;
    for (let h = 1; h * f0 < 5000; h++) {
      const fh = h * f;
      const g = formants.reduce((acc, fm) => acc + 1 / (1 + ((fh - fm) / 250) ** 2), 0.05);
      v += g * Math.sin(2 * Math.PI * fh * t + h);
    }
    out[i] = v * env;
  }
  // Normalizar a RMS = amp
  let s = 0; for (const x of out) s += x * x;
  const k = amp / Math.sqrt(s / n || 1);
  for (let i = 0; i < n; i++) out[i] *= k;
  return out;
}

export function silence(ms: number): Float32Array { return new Float32Array(Math.round((ms / 1000) * SR)); }

export function concat(...parts: Float32Array[]): Float32Array {
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Float32Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Suma ruido: blanco/rosa/marrón (ventilador) o zumbido de red con armónicos. */
export function addNoise(x: Float32Array, kind: 'white' | 'pink' | 'brown' | 'hum50' | 'hum60', rmsLevel: number, seed = 7): Float32Array {
  const r = lcg(seed);
  const n = new Float32Array(x.length);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < x.length; i++) {
    const w = r() * 2 - 1;
    if (kind === 'white') n[i] = w;
    else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; n[i] = b0 + b1 + b2 + w * 0.1848; }
    else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; n[i] = last * 3.5; }
    else { const f = kind === 'hum50' ? 50 : 60; const t = i / SR; n[i] = Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * 2 * f * t) + 0.25 * Math.sin(2 * Math.PI * 3 * f * t); }
  }
  let s = 0; for (const v of n) s += v * v;
  const k = rmsLevel / Math.sqrt(s / n.length || 1);
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i] + n[i] * k;
  return out;
}

export function scale(x: Float32Array, g: number): Float32Array { return x.map((v) => v * g); }
export const dbToLin = (db: number) => 10 ** (db / 20);
