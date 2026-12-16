/**
 * Detector y segmentador con señales SINTÉTICAS (prueba de comportamiento, no de calidad con voces reales).
 */
import { describe, expect, it } from 'vitest';
import { BaselineEnergyVAD, EnergyVAD, SEGMENTER_PROFILES, segmentBuffer } from '../src/voice/vad';
import { addNoise, concat, dbToLin, silence, syllable } from '../src/voice/synth';
import { normalizeGain, rms, Resampler, resample } from '../src/voice/dsp';

const word = (amp: number, f0 = 300, gapMs = 120, syll = 3) => {
  const parts = [silence(1200)];
  for (let i = 0; i < syll; i++) { parts.push(syllable(220, f0 * (1 - i * 0.05), amp, i + 3)); if (i < syll - 1) parts.push(silence(gapMs)); }
  parts.push(silence(2600));
  return concat(...parts);
};
const segments = async (x: Float32Array, v2 = true, profile: keyof typeof SEGMENTER_PROFILES = 'picture') =>
  (await segmentBuffer(x, v2 ? new EnergyVAD() : new BaselineEnergyVAD(), SEGMENTER_PROFILES[v2 ? profile : 'baseline'])).events.filter((e) => e.type === 'segment');

describe('VAD + segmentador (sintético)', () => {
  it('voz normal (−26 dBFS) con piso de ruido: un segmento que incluye el comienzo', async () => {
    const x = addNoise(word(dbToLin(-26)), 'white', dbToLin(-70));
    const segs = await segments(x);
    expect(segs).toHaveLength(1);
    const s = segs[0];
    if (s.type !== 'segment') throw new Error();
    expect(s.startMs).toBeLessThanOrEqual(1200); // el pre-roll cubre la primera sílaba
  });
  it('voz infantil aguda y suave (F0 400 Hz, −50 dBFS): se detecta', async () => {
    const x = addNoise(word(dbToLin(-50), 400), 'white', dbToLin(-75));
    expect(await segments(x)).toHaveLength(1);
  });
  it('voz muy suave (−56 dBFS ≈ 0,06× de lo normal): V2 la detecta', async () => {
    const x = addNoise(word(dbToLin(-56), 380), 'white', dbToLin(-78));
    expect(await segments(x)).toHaveLength(1);
  });
  it('pausas largas entre sílabas en lectura (1,1 s): un solo segmento con el perfil de lectura', async () => {
    const x = addNoise(word(dbToLin(-35), 320, 1100, 4), 'white', dbToLin(-72));
    expect(await segments(x, true, 'reading')).toHaveLength(1);
  });
  it('frase con pausas de 1,8 s: un solo segmento con el perfil de frases', async () => {
    const x = addNoise(word(dbToLin(-35), 320, 1800, 3), 'white', dbToLin(-72));
    expect(await segments(x, true, 'reading-phrase')).toHaveLength(1);
  });
  it('zumbido de 60 Hz solo (−30 dBFS): no dispara una captura', async () => {
    const x = addNoise(silence(6000), 'hum60', dbToLin(-30));
    expect(await segments(x)).toHaveLength(0);
  });
  it('ventilador (ruido marrón −40 dBFS) solo: no dispara; con voz encima: un segmento', async () => {
    expect(await segments(addNoise(silence(6000), 'brown', dbToLin(-40)))).toHaveLength(0);
    expect(await segments(addNoise(word(dbToLin(-30)), 'brown', dbToLin(-40)))).toHaveLength(1);
  });
  it('silencio puro: nada', async () => {
    expect(await segments(silence(5000))).toHaveLength(0);
  });
  it('la memoria está acotada: un ruido continuo de voz se corta en el máximo', async () => {
    const long = concat(silence(500), ...Array.from({ length: 60 }, (_, i) => syllable(250, 300, dbToLin(-30), i)));
    const segs = await segments(long, true, 'picture');
    for (const s of segs) if (s.type === 'segment') expect(s.samples.length / 16000).toBeLessThanOrEqual(SEGMENTER_PROFILES.picture.maxSegmentMs / 1000 + 0.05);
    expect(segs.some((s) => s.type === 'segment' && s.hitMax)).toBe(true);
  });
});

describe('DSP', () => {
  it('refuerzo de volumen: sube voces bajas sin saturar y marca saturación de entrada', () => {
    const quiet = syllable(500, 300, 0.005);
    const g = normalizeGain(quiet, rms(quiet));
    expect(g.gain).toBeGreaterThan(5);
    expect(Math.max(...g.samples.map(Math.abs))).toBeLessThanOrEqual(0.99);
    const loud = syllable(500, 300, 0.9).map((v) => Math.max(-1, Math.min(1, v * 3)));
    expect(normalizeGain(loud, rms(loud)).clipped).toBe(true);
  });
  it('remuestreo 48 kHz → 16 kHz conserva un tono de 1 kHz y elimina uno de 12 kHz', () => {
    const tone = (f: number) => Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * f * i) / 48000));
    expect(rms(resample(tone(1000), 48000, 16000).subarray(100, 15900))).toBeGreaterThan(0.6);
    expect(rms(resample(tone(12000), 48000, 16000).subarray(100, 15900))).toBeLessThan(0.05);
  });
  it('remuestreo por bloques = remuestreo completo', () => {
    const x = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 7));
    const r = new Resampler(48000, 16000);
    const parts = [r.process(x.subarray(0, 1000)), r.process(x.subarray(1000, 2500)), r.process(x.subarray(2500))];
    const joined = parts.reduce((a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; });
    const whole = new Resampler(48000, 16000).process(x);
    expect(joined.length).toBe(whole.length);
    for (let i = 0; i < whole.length; i++) expect(Math.abs(joined[i] - whole[i])).toBeLessThan(1e-5);
  });
});

describe('guarda tras la narración', () => {
  it('si el chico empieza a hablar durante la guarda, el inicio queda en el pre-roll y no se corta', async () => {
    const { Segmenter, SEGMENTER_PROFILES, FRAME } = await import('../src/voice/vad');
    const seg = new Segmenter(SEGMENTER_PROFILES.picture);
    seg.arm(true); // guarda de 250 ms
    const frame = new Float32Array(FRAME);
    const evs = [] as Array<{ type: string; startMs?: number }>;
    // voz desde la trama 2 (40 ms después de armar) durante 600 ms, luego silencio
    for (let i = 0; i < 2; i++) evs.push(...seg.push(frame, 0));
    for (let i = 0; i < 30; i++) evs.push(...seg.push(frame, 0.95));
    for (let i = 0; i < 90; i++) evs.push(...seg.push(frame, 0.02));
    const s = evs.find((e) => e.type === 'segment');
    expect(s).toBeTruthy();
    expect(s!.startMs!).toBeLessThanOrEqual(40);
  });
});
