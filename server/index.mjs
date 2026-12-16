#!/usr/bin/env node
/**
 * Servidor mínimo de Reino de Estrellas V2.
 *  - Sirve la web compilada (dist/).
 *  - /api/health     → { configured, provider, limits }
 *  - /api/transcribe → recibe WAV mono 16 kHz y lo reenvía a un proveedor ASR
 *                       compatible con la API de transcripción de OpenAI.
 *
 * Las claves viven SOLO en variables de entorno del servidor (ver .env.example).
 * Sin clave, /api/transcribe responde 503 "not-configured": nunca se simula un éxito.
 * No se guarda audio ni transcripciones en disco ni en los logs.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from './env.mjs';
import { createTranscribeHandler, readConfig, sendJson } from './asr.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
loadEnvFile(resolve(here, '..', '.env'));

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const DIST = resolve(here, '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.map': 'application/json', '.onnx': 'application/octet-stream',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
};

export function createApp(config = readConfig(process.env), deps = {}) {
  const transcribe = createTranscribeHandler(config, deps);
  return async function handler(req, res) {
    const url = new URL(req.url ?? '/', 'http://local');
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
    try {
      if (url.pathname === '/api/health') return sendJson(res, 200, transcribe.health());
      if (url.pathname === '/api/transcribe') return await transcribe.handle(req, res);
      if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'not-found' });
      return await serveStatic(url.pathname, res);
    } catch (e) {
      console.error('[server] error', e instanceof Error ? e.message : e);
      if (!res.headersSent) sendJson(res, 500, { error: 'transcription-failed' });
      else res.end();
    }
  };
}

async function serveStatic(pathname, res) {
  const safe = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(DIST, safe);
  if (!file.startsWith(DIST)) return sendJson(res, 403, { error: 'forbidden' });
  try {
    const s = await stat(file);
    if (s.isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(DIST, 'index.html'); // la app usa rutas con #, así que cualquier otra ruta cae al index
  }
  try {
    const body = await readFile(file);
    const type = MIME[extname(file)] ?? 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': file.includes(`${'/'}assets${'/'}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'not-found', message: 'Falta compilar: ejecutá npm run build' });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const config = readConfig(process.env);
  createServer(createApp(config)).listen(PORT, HOST, () => {
    console.log(`Reino de Estrellas V2 en http://${HOST}:${PORT}/`);
    console.log(config.apiKey ? `ASR remoto configurado (${config.provider}, modelo ${config.model}).` : 'ASR remoto NO configurado: /api/transcribe responderá 503 (la web usa el modelo local o el del navegador).');
  });
}
