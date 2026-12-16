/**
 * Pruebas del endpoint de transcripción con un proveedor SIMULADO (fetch inyectado).
 * No llaman a ningún servicio real: validan límites, errores tipados y que sin clave no se simula éxito.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error módulo JS del servidor sin tipos
import { createApp } from '../server/index.mjs';
// @ts-expect-error módulo JS del servidor sin tipos
import { readConfig, wavInfo } from '../server/asr.mjs';
import { encodeWav } from '../src/voice/dsp';

let server: Server | null = null;
afterEach(() => new Promise<void>((r) => { if (server) server.close(() => r()); else r(); server = null; }));

async function boot(env: Record<string, string>, fetchImpl?: typeof fetch) {
  server = createServer(createApp(readConfig(env), { fetch: fetchImpl }));
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
}

function wavOf(seconds: number) {
  return Buffer.from(encodeWav(new Float32Array(Math.round(16000 * seconds)).fill(0.01), 16000));
}

const post = (base: string, body: Buffer, locale = 'es-AR') =>
  fetch(`${base}/api/transcribe`, { method: 'POST', body: new Uint8Array(body), headers: { 'Content-Type': 'audio/wav', 'X-Locale': locale } });

describe('servidor ASR', () => {
  it('sin clave: health dice no configurado y transcribe responde 503 (no simula éxito)', async () => {
    const base = await boot({});
    const h = await (await fetch(`${base}/api/health`)).json();
    expect(h.configured).toBe(false);
    const r = await post(base, wavOf(1));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toBe('not-configured');
  });

  it('reenvía al proveedor con idioma y clave del servidor, y devuelve alternativas', async () => {
    const calls: Array<{ url: string; auth: string | null; language: unknown; model: unknown }> = [];
    const fake = (async (url: string, init: RequestInit) => {
      const form = init.body as FormData;
      calls.push({ url, auth: new Headers(init.headers).get('authorization'), language: form.get('language'), model: form.get('model') });
      return new Response(JSON.stringify({ text: ' gato ' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
    const base = await boot({ ASR_API_KEY: 'clave-de-prueba', ASR_BASE_URL: 'https://asr.invalid/v1', ASR_MODEL: 'm1' }, fake);
    const r = await post(base, wavOf(1.2), 'en-US');
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.alternatives).toEqual([{ text: 'gato' }]);
    expect(calls[0]).toMatchObject({ url: 'https://asr.invalid/v1/audio/transcriptions', auth: 'Bearer clave-de-prueba', language: 'en', model: 'm1' });
    expect(JSON.stringify(j)).not.toContain('clave-de-prueba');
  });

  it('rechaza audio demasiado largo, demasiado grande o con idioma no admitido', async () => {
    const fake = (async () => new Response('{"text":"x"}')) as unknown as typeof fetch;
    const base = await boot({ ASR_API_KEY: 'k', ASR_MAX_SECONDS: '5', ASR_MAX_BYTES: '300000' }, fake);
    expect((await post(base, wavOf(6))).status).toBe(413);
    expect((await post(base, wavOf(10))).status).toBe(413); // > maxBytes
    expect((await post(base, wavOf(1), 'fr-FR')).status).toBe(400);
    expect((await post(base, Buffer.from('no es wav'))).status).toBe(400);
  });

  it('timeout del proveedor → 504 transcription-timeout', async () => {
    const slow = ((_: string, init: RequestInit) => new Promise((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(Object.assign(new Error('t'), { name: 'TimeoutError' })));
    })) as unknown as typeof fetch;
    const base = await boot({ ASR_API_KEY: 'k', ASR_TIMEOUT_MS: '50' }, slow);
    const r = await post(base, wavOf(1));
    expect(r.status).toBe(504);
    expect((await r.json()).error).toBe('transcription-timeout');
  });

  it('límite por minuto → 429', async () => {
    const fake = (async () => new Response('{"text":"uno"}')) as unknown as typeof fetch;
    const base = await boot({ ASR_API_KEY: 'k', ASR_RATE_PER_MINUTE: '2' }, fake);
    expect((await post(base, wavOf(0.5))).status).toBe(200);
    expect((await post(base, wavOf(0.5))).status).toBe(200);
    expect((await post(base, wavOf(0.5))).status).toBe(429);
  });

  it('credencial rechazada por el proveedor → error tipado sin exponer la clave', async () => {
    const fake = (async () => new Response('{"error":"bad key"}', { status: 401 })) as unknown as typeof fetch;
    const base = await boot({ ASR_API_KEY: 'secreta' }, fake);
    const r = await post(base, wavOf(1));
    const j = await r.json();
    expect(r.status).toBe(502);
    expect(j.error).toBe('not-configured');
    expect(JSON.stringify(j)).not.toContain('secreta');
  });

  it('wavInfo calcula la duración', () => {
    expect(wavInfo(wavOf(2)).seconds).toBeCloseTo(2, 2);
    expect(wavInfo(Buffer.from('xx'))).toBeNull();
  });
});
