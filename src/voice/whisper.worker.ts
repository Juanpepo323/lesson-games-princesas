/// <reference lib="webworker" />
/**
 * Worker de transcripción local con Transformers.js. La inferencia ocurre en el dispositivo;
 * el audio nunca sale del navegador.
 */
import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;

type Msg =
  | { type: 'load'; repo: string; revision?: string; preferGpu: boolean }
  | { type: 'transcribe'; id: number; audio: Float32Array; language: 'es' | 'en' };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let asr: any = null;
let loadedKey = '';
let device: 'webgpu' | 'wasm' = 'wasm';

async function load(repo: string, revision: string | undefined, preferGpu: boolean) {
  const key = `${repo}@${revision ?? 'main'}`;
  if (asr && loadedKey === key) return;
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress') postMessage({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total });
  };
  const hasGpu = preferGpu && typeof navigator !== 'undefined' && 'gpu' in navigator;
  if (hasGpu) {
    try {
      asr = await pipeline('automatic-speech-recognition', repo, { revision, device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, progress_callback } as never);
      device = 'webgpu'; loadedKey = key; return;
    } catch { asr = null; }
  }
  asr = await pipeline('automatic-speech-recognition', repo, { revision, device: 'wasm', dtype: 'q8', progress_callback } as never);
  device = 'wasm'; loadedKey = key;
}

self.onmessage = async (ev: MessageEvent<Msg>) => {
  const m = ev.data;
  try {
    if (m.type === 'load') {
      await load(m.repo, m.revision, m.preferGpu);
      postMessage({ type: 'ready', device });
    } else if (m.type === 'transcribe') {
      if (!asr) throw new Error('modelo no cargado');
      const t0 = performance.now();
      const out = await asr(m.audio, { language: m.language, task: 'transcribe', max_new_tokens: 64, return_timestamps: false });
      const text = Array.isArray(out) ? out.map((o: { text: string }) => o.text).join(' ') : (out as { text: string }).text;
      postMessage({ type: 'result', id: m.id, text: String(text ?? '').trim(), ms: performance.now() - t0 });
    }
  } catch (e) {
    postMessage({ type: 'error', id: (m as { id?: number }).id, message: String((e as Error)?.message ?? e) });
  }
};
