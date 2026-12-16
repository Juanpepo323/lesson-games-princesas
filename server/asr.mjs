/**
 * Adaptador de ASR remoto (lado servidor).
 * Contrato hacia el proveedor: POST {ASR_BASE_URL}/audio/transcriptions (multipart) al estilo OpenAI,
 * que también implementan otros servicios y servidores propios (p. ej. faster-whisper con API compatible).
 * Contrato hacia la web: { alternatives: [{ text, confidence? }], language, engine, latencyMs } o
 * { error: <código técnico>, message } con estado HTTP acorde.
 */
export function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

export function readConfig(env) {
  const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    provider: env.ASR_PROVIDER ?? 'openai-compatible',
    baseUrl: (env.ASR_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, ''),
    apiKey: env.ASR_API_KEY ?? '',
    model: env.ASR_MODEL ?? 'whisper-1',
    timeoutMs: num(env.ASR_TIMEOUT_MS, 15000),
    maxBytes: num(env.ASR_MAX_BYTES, 1_000_000), // ~31 s de WAV 16 kHz/16 bit; se corta antes por duración
    maxSeconds: num(env.ASR_MAX_SECONDS, 20),
    ratePerMinute: num(env.ASR_RATE_PER_MINUTE, 30),
    maxConcurrent: num(env.ASR_MAX_CONCURRENT, 4),
  };
}

const LOCALES = { 'es-AR': 'es', 'en-US': 'en' };

/** Lee duración de un WAV PCM16 mono; null si no es válido. */
export function wavInfo(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let off = 12, rate = 0, channels = 0, bits = 0, dataLen = -1;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const len = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') { channels = buf.readUInt16LE(off + 10); rate = buf.readUInt32LE(off + 12); bits = buf.readUInt16LE(off + 22); }
    if (id === 'data') { dataLen = Math.min(len, buf.length - off - 8); break; }
    off += 8 + len + (len % 2);
  }
  if (!rate || !channels || !bits || dataLen < 0) return null;
  return { rate, channels, bits, seconds: dataLen / (rate * channels * (bits / 8)) };
}

function readBody(req, limit) {
  return new Promise((resolveBody, reject) => {
    const chunks = []; let size = 0; let done = false;
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > limit) { done = true; reject(Object.assign(new Error('too-large'), { code: 'too-large' })); req.resume(); return; }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolveBody(Buffer.concat(chunks)); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

export function createTranscribeHandler(config, deps = {}) {
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const now = deps.now ?? (() => Date.now());
  const hits = new Map(); // ip → timestamps del último minuto (solo en memoria)
  let inFlight = 0;

  function rateLimited(ip) {
    const t = now();
    const arr = (hits.get(ip) ?? []).filter((x) => t - x < 60_000);
    if (arr.length >= config.ratePerMinute) { hits.set(ip, arr); return true; }
    arr.push(t); hits.set(ip, arr);
    if (hits.size > 5000) hits.clear();
    return false;
  }

  return {
    health() {
      return {
        configured: Boolean(config.apiKey),
        provider: config.apiKey ? config.provider : null,
        model: config.apiKey ? config.model : null,
        limits: { maxSeconds: config.maxSeconds, maxBytes: config.maxBytes, ratePerMinute: config.ratePerMinute, timeoutMs: config.timeoutMs },
      };
    },
    async handle(req, res) {
      if (req.method !== 'POST') return sendJson(res, 405, { error: 'method-not-allowed' });
      if (!config.apiKey) return sendJson(res, 503, { error: 'not-configured', message: 'No hay proveedor ASR configurado en el servidor.' });
      const locale = String(req.headers['x-locale'] ?? '');
      const language = LOCALES[locale];
      if (!language) return sendJson(res, 400, { error: 'transcription-failed', message: 'Idioma no admitido' });
      const ip = req.socket.remoteAddress ?? 'unknown';
      if (rateLimited(ip)) return sendJson(res, 429, { error: 'rate-limited' });
      if (inFlight >= config.maxConcurrent) return sendJson(res, 429, { error: 'rate-limited', message: 'Servidor ocupado' });

      let body;
      try { body = await readBody(req, config.maxBytes); } catch (e) {
        return sendJson(res, e.code === 'too-large' ? 413 : 400, { error: 'too-large', message: 'Audio demasiado grande' });
      }
      const info = wavInfo(body);
      if (!info) return sendJson(res, 400, { error: 'transcription-failed', message: 'Se esperaba WAV PCM' });
      if (info.seconds > config.maxSeconds) return sendJson(res, 413, { error: 'too-large', message: `Máximo ${config.maxSeconds} s` });
      if (info.seconds < 0.1) return sendJson(res, 200, { alternatives: [], language: locale, engine: config.model, latencyMs: 0 });

      inFlight++;
      const t0 = now();
      try {
        const form = new FormData();
        form.append('file', new Blob([body], { type: 'audio/wav' }), 'segmento.wav');
        form.append('model', config.model);
        form.append('language', language);
        form.append('response_format', 'json');
        form.append('temperature', '0');
        const r = await fetchImpl(`${config.baseUrl}/audio/transcriptions`, {
          method: 'POST', body: form, headers: { Authorization: `Bearer ${config.apiKey}` }, signal: AbortSignal.timeout(config.timeoutMs),
        });
        const latencyMs = now() - t0;
        if (r.status === 429) return sendJson(res, 429, { error: 'rate-limited', message: 'El proveedor limitó las solicitudes' });
        if (r.status === 401 || r.status === 403) { console.error('[asr] credencial rechazada por el proveedor'); return sendJson(res, 502, { error: 'not-configured', message: 'Credencial del proveedor inválida' }); }
        if (!r.ok) return sendJson(res, 502, { error: 'transcription-failed', message: `Proveedor respondió ${r.status}` });
        const j = await r.json().catch(() => null);
        const text = typeof j?.text === 'string' ? j.text.trim() : '';
        return sendJson(res, 200, { alternatives: text ? [{ text }] : [], language: locale, engine: config.model, latencyMs });
      } catch (e) {
        const timeout = e?.name === 'TimeoutError' || e?.name === 'AbortError';
        return sendJson(res, timeout ? 504 : 502, { error: timeout ? 'transcription-timeout' : 'network', message: timeout ? 'El proveedor tardó demasiado' : 'No se pudo contactar al proveedor' });
      } finally { inFlight--; }
    },
  };
}
