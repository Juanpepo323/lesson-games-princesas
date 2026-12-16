// Descarga Silero VAD v6.3 (MIT, https://github.com/snakers4/silero-vad) para el banco de pruebas.
// Verifica el hash para no usar un archivo distinto al evaluado.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
const URL_SILERO = 'https://raw.githubusercontent.com/snakers4/silero-vad/v6.3/src/silero_vad/data/silero_vad.onnx';
const SHA256 = 'f6f4407b41e05e277e7f5cfd9b9ae957b1dfe763c6076a934734c0b448e09b31';
const r = await fetch(URL_SILERO);
if (!r.ok) { console.error(`No se pudo descargar (${r.status})`); process.exit(1); }
const buf = Buffer.from(await r.arrayBuffer());
const got = createHash('sha256').update(buf).digest('hex');
if (got !== SHA256) { console.error(`Hash distinto: ${got}`); process.exit(1); }
mkdirSync(new URL('./models/', import.meta.url), { recursive: true });
writeFileSync(new URL('./models/silero_vad.onnx', import.meta.url), buf);
console.log('Silero VAD v6.3 descargado y verificado.');
