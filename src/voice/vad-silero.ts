/**
 * Silero VAD v6.3 (ONNX, licencia MIT, https://github.com/snakers4/silero-vad) con la interfaz FrameVAD.
 * El modelo procesa bloques de 512 muestras a 16 kHz con 64 muestras de contexto.
 * `ort` se inyecta: onnxruntime-web en el navegador, onnxruntime-node en el benchmark.
 */
import type { FrameVAD } from './vad';

/* Tipos mínimos de onnxruntime (web y node comparten esta forma). */
export interface OrtTensor { data: Float32Array | BigInt64Array; dims: readonly number[] }
export interface OrtSession { run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>> }
export interface OrtLike {
  Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => OrtTensor;
  InferenceSession: { create(model: string | Uint8Array, opts?: unknown): Promise<OrtSession> };
}

const BLOCK = 512;
const CONTEXT = 64;

export class SileroVAD implements FrameVAD {
  readonly id = 'silero-v6.3';
  private state: Float32Array = new Float32Array(2 * 128);
  private context = new Float32Array(CONTEXT);
  private pending = new Float32Array(0);
  private last = 0;
  private floor = 1e-4;
  private constructor(private ort: OrtLike, private session: OrtSession) {}

  static async create(ort: OrtLike, model: string | Uint8Array): Promise<SileroVAD> {
    const session = await ort.InferenceSession.create(model);
    return new SileroVAD(ort, session);
  }

  get noiseFloorDb() { return 20 * Math.log10(this.floor); }

  async process(frame: Float32Array, learn = true): Promise<number> {
    const merged = new Float32Array(this.pending.length + frame.length);
    merged.set(this.pending); merged.set(frame, this.pending.length);
    let off = 0;
    while (merged.length - off >= BLOCK) {
      const input = new Float32Array(CONTEXT + BLOCK);
      input.set(this.context); input.set(merged.subarray(off, off + BLOCK), CONTEXT);
      const out = await this.session.run({
        input: new this.ort.Tensor('float32', input, [1, CONTEXT + BLOCK]),
        state: new this.ort.Tensor('float32', this.state, [2, 1, 128]),
        sr: new this.ort.Tensor('int64', BigInt64Array.from([16000n]), []),
      });
      this.last = (out.output.data as Float32Array)[0];
      this.state = Float32Array.from(out.stateN.data as Float32Array);
      this.context = input.slice(input.length - CONTEXT);
      off += BLOCK;
    }
    this.pending = merged.slice(off);
    if (learn && this.last < 0.3) {
      let s = 0; for (const v of frame) s += v * v;
      this.floor = Math.max(1e-5, this.floor * 0.98 + Math.sqrt(s / frame.length) * 0.02);
    }
    return this.last;
  }

  reset() { this.state = new Float32Array(2 * 128); this.context = new Float32Array(CONTEXT); this.pending = new Float32Array(0); this.last = 0; }
}
