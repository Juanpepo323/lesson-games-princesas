/**
 * Prueba de humo en Chromium real (headless) sobre la web compilada (dist/).
 * Es una PRUEBA DE FLUJO: el micrófono es el dispositivo falso de Chromium (un tono), no una voz.
 * No mide calidad de reconocimiento. Uso: npm run build && npm run test:e2e
 */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
// @ts-expect-error módulo JS sin tipos
import { createApp } from '../../server/index.mjs';
// @ts-expect-error módulo JS sin tipos
import { readConfig } from '../../server/asr.mjs';
import { getStageItems } from '../../src/content';

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pw: any;
try { pw = require('playwright'); } catch { console.error('Falta Playwright: npm i -D playwright && npx playwright install chromium'); process.exit(2); }

const OUT = new URL('../../bench/out/e2e/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const LEGACY = JSON.stringify({
  progress: { picture: { es: 13, en: 0 }, reading: { es: 0, en: 0 }, math: { es: 4, en: 0 } },
  doll: 'mila',
  owned: { pink: true },
  outfits: { mila: { dress: 'pink', crown: 'bow', extra: 'none' } },
});

const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
async function step(name: string, fn: () => Promise<void>) {
  try { await fn(); results.push({ name, ok: true }); console.log(`✔ ${name}`); }
  catch (e) { results.push({ name, ok: false, detail: String(e instanceof Error ? e.message : e) }); console.log(`✘ ${name}\n   ${e instanceof Error ? e.message : e}`); }
}
function assert(c: unknown, msg: string) { if (!c) throw new Error(msg); }
/** Perfil nuevo: la primera vez se elige mundo (princesas / superhéroes). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function chooseWorld(page: any, world: 'princesas' | 'superhéroes') {
  await page.waitForSelector('.world-chooser');
  await page.getByRole('button', { name: `Jugar con ${world}` }).click();
  await page.waitForSelector('.who');
}

const server = createServer(createApp(readConfig({})));
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

const browser = await pw.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });

// ---------- 1) Migración en el navegador + juego escrito + persistencia ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  page.on('console', (m: { type(): string; text(): string }) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(BASE);
  await page.evaluate((legacy: string) => { localStorage.clear(); localStorage.setItem('loro-club/jugador/v2', legacy); localStorage.setItem('loro-club/narration/v1', 'false'); }, LEGACY);
  await page.reload();

  await step('migración: saldo (17 ganadas; el vestido rosa ya no existe y se devuelve) y respaldo', async () => {
    await page.waitForSelector('.who');
    await page.goto(`${BASE}#juegos`);
    await page.waitForSelector('.stars-pill');
    const pill = await page.textContent('.stars-pill');
    assert(pill?.includes('17'), `saldo esperado 17, se vio «${pill}»`);
    const backup = await page.evaluate(() => localStorage.getItem('reino-estrellas/respaldo/loro-club/jugador/v2'));
    assert(backup, 'falta respaldo');
    const still = await page.evaluate(() => localStorage.getItem('loro-club/jugador/v2'));
    assert(still, 'la clave vieja no debe borrarse');
  });

  await step('inicio sin errores de consola', async () => { assert(errors.length === 0, errors.join(' | ')); });

  await step('mapa: 8 etapas y etapas desbloqueadas por migración', async () => {
    await page.goto(`${BASE}#juego/picture/es`);
    await page.waitForSelector('.stage-path');
    const n = await page.locator('.stage').count();
    assert(n === 8, `esperaba 8 etapas, hay ${n}`);
    const open = await page.locator('.stage.open, .stage.current, .stage.done').count();
    assert(open >= 3, `con 13 aciertos viejos (3 niveles) deberían abrirse ≥3 etapas; abiertas ${open}`);
    await page.screenshot({ path: `${OUT}mapa.png` });
  });

  await step('selector de idioma antes de jugar', async () => {
    await page.goto(`${BASE}#juegos`);
    await page.locator('.game-card').first().click();
    await page.waitForSelector('.lang-pick');
    assert(await page.locator('.btn.lang').count() === 2, 'faltan los dos idiomas');
    await page.screenshot({ path: `${OUT}idioma.png` });
  });

  await step('jugar escribiendo: respuesta incorrecta no da estrella, la correcta sí y persiste tras recargar', async () => {
    await page.goto(`${BASE}#jugar/picture/es/1/e2e1`);
    await page.getByRole('button', { name: 'Jugar escribiendo' }).click();
    await page.waitForSelector('.card.revealed .emoji');
    const emoji = (await page.textContent('.card.revealed .emoji'))?.trim();
    const item = getStageItems('picture', 'es', 1).find((i) => i.display.type === 'picture' && i.display.emojis[0] === emoji);
    assert(item, `no encontré el ítem para ${emoji}`);
    const before = Number((await page.textContent('.stars-pill'))!.replace(/\D/g, ''));
    await page.fill('#typed-answer', 'zzzz');
    await page.getByRole('button', { name: 'Responder' }).click();
    await page.waitForSelector('.feedback.v-incorrect');
    const mid = Number((await page.textContent('.stars-pill'))!.replace(/\D/g, ''));
    assert(mid === before, 'una respuesta incorrecta no debe sumar');
    await page.waitForSelector('.feedback', { state: 'detached', timeout: 8000 }).catch(() => {});
    await page.fill('#typed-answer', item!.answerLabel);
    await page.getByRole('button', { name: 'Responder' }).click();
    await page.waitForFunction((b: number) => Number(document.querySelector('.stars-pill')?.textContent?.replace(/\D/g, '')) === b + 1, before, { timeout: 8000 });
    await page.screenshot({ path: `${OUT}partida-escrita.png` });
    await page.reload();
    await page.goto(`${BASE}#juegos`);
    await page.waitForSelector('.stars-pill');
    const after = Number((await page.textContent('.stars-pill'))!.replace(/\D/g, ''));
    assert(after === before + 1, `tras recargar se esperaba ${before + 1}, hay ${after}`);
  });

  await step('vestidor: comprar con estrellas y no perder la compra al recargar', async () => {
    await page.goto(`${BASE}#vestidor`);
    await page.waitForSelector('.shop-item');
    await page.screenshot({ path: `${OUT}vestidor.png` });
    const buy = page.locator('.shop-item button[aria-label^="Comprar"]:not([disabled])').first();
    assert(await buy.count(), 'no hay nada para comprar');
    const before = Number((await page.textContent('.stars-pill'))!.replace(/\D/g, ''));
    await buy.click();
    await page.waitForFunction((b: number) => Number(document.querySelector('.stars-pill')?.textContent?.replace(/\D/g, '')) < b, before, { timeout: 5000 });
    const spent = before - Number((await page.textContent('.stars-pill'))!.replace(/\D/g, ''));
    await page.reload();
    await page.waitForSelector('.stars-pill');
    const after = Number((await page.textContent('.stars-pill'))!.replace(/\D/g, ''));
    assert(after === before - spent, `saldo tras recargar ${after}, esperado ${before - spent}`);
  });

  await step('matemática y lectura muestran tarjetas válidas', async () => {
    for (const g of ['math', 'reading'] as const) {
      await page.goto(`${BASE}#jugar/${g}/en/1/e2e-${g}`);
      await page.getByRole('button', { name: 'Jugar escribiendo' }).click();
      await page.waitForSelector('.card.revealed');
      await page.screenshot({ path: `${OUT}partida-${g}.png` });
    }
  });

  await step('prueba de nivel: se ofrece la primera vez, 2 bien + «No sé» → empieza en la etapa 2', async () => {
    await page.goto(`${BASE}#juego/reading/es`);
    await page.waitForSelector('.modal');
    assert(/prueba de nivel/i.test((await page.textContent('.modal')) ?? ''), 'no se ofreció la prueba');
    await page.screenshot({ path: `${OUT}nivelador-oferta.png` });
    await page.getByRole('button', { name: /Hacer la prueba/ }).click();
    await page.getByRole('button', { name: 'Jugar escribiendo' }).click();
    for (let i = 0; i < 2; i++) {
      await page.waitForSelector('.card.revealed .read-text');
      assert(!(await page.getByRole('button', { name: /Pista/ }).count()), 'la prueba no debe tener pistas');
      const text = (await page.textContent('.card.revealed .read-text'))!.trim();
      await page.fill('#typed-answer', text);
      await page.getByRole('button', { name: 'Responder' }).click();
      await page.waitForFunction((n: number) => document.querySelector('.topbar h1')?.textContent?.includes(`${n}/10`), i + 2, { timeout: 8000 });
    }
    await page.waitForSelector('.card.revealed .read-text');
    await page.getByRole('button', { name: /No sé/ }).click();
    await page.waitForSelector('.summary');
    const sum = (await page.textContent('.summary')) ?? '';
    assert(/etapa 2/.test(sum), `resumen inesperado: ${sum}`);
    await page.screenshot({ path: `${OUT}nivelador-resultado.png` });
    await page.goto(`${BASE}#juego/reading/es`);
    await page.waitForSelector('.stage-path');
    assert(!(await page.locator('.modal').count()), 'no debe volver a ofrecerse');
    assert(/Salteada por la prueba/.test((await page.textContent('.stage-path')) ?? ''), 'la etapa 1 debería figurar salteada');
    assert(await page.locator('.stage.current').filter({ hasText: /Palabras simples/ }).count(), 'la etapa actual debería ser la 2');
  });
  await ctx.close();
}

// ---------- 2) Voz: servidor sin clave → error claro, nunca «Te escucho» ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.grantPermissions(['microphone'], { origin: BASE.replace(/\/$/, '') });
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.reload();
  await step('perfil nuevo: elegir superhéroes y ver el cuartel de héroes', async () => {
    await page.waitForSelector('.world-chooser');
    await page.screenshot({ path: `${OUT}elegir-mundo.png` });
    await chooseWorld(page, 'superhéroes');
    assert(/superhéroe/.test((await page.textContent('.lead')) ?? ''), 'el inicio debería hablar del superhéroe');
    await page.getByRole('button', { name: 'Cuartel de héroes' }).click();
    await page.waitForSelector('.shop-item');
    assert(await page.getByRole('tab', { name: 'Trajes' }).count(), 'falta la pestaña Trajes');
    const names = (await page.textContent('.items')) ?? '';
    assert(/Pijama con capa/.test(names) && !/Vestido/.test(names), `catálogo de héroes inesperado: ${names.slice(0, 80)}`);
    await page.screenshot({ path: `${OUT}cuartel-heroes.png` });
  });
  await page.evaluate(() => {
    const k = 'reino-estrellas/v3';
    const s = JSON.parse(localStorage.getItem(k)!);
    s.settings.engine = 'server'; s.settings.narration = false;
    localStorage.setItem(k, JSON.stringify(s));
  });

  await step('voz con servidor sin proveedor: muestra error tipado y no dice «Te escucho»', async () => {
    await page.goto(`${BASE}#jugar/picture/es/1/e2e2`);
    await page.reload();
    let sawListening = false;
    await page.exposeFunction('__sawListening', () => { sawListening = true; });
    await page.evaluate(() => {
      new MutationObserver(() => { if (/Te escucho/i.test(document.querySelector('.status-text')?.textContent ?? '')) (window as unknown as { __sawListening(): void }).__sawListening(); })
        .observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await page.getByRole('button', { name: 'Empezar', exact: true }).click();
    await page.waitForSelector('.banner.error', { timeout: 15000 });
    const txt = await page.textContent('.banner.error');
    assert(/proveedor configurado/.test(txt ?? ''), `texto inesperado: ${txt}`);
    assert(!sawListening, 'apareció «Te escucho» sin motor listo');
    assert(!(await page.locator('.card.revealed').count()), 'la tarjeta no debe mostrarse sin escucha');
    await page.screenshot({ path: `${OUT}voz-sin-proveedor.png` });
  });

  await step('desde el error se puede seguir escribiendo', async () => {
    await page.getByRole('button', { name: 'Responder escribiendo' }).click();
    await page.waitForSelector('.card.revealed', { timeout: 5000 });
    await page.waitForSelector('#typed-answer');
  });
  await ctx.close();
}

// ---------- 3) Voz: modelo local cuya descarga falla (sin red al repositorio) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.grantPermissions(['microphone'], { origin: BASE.replace(/\/$/, '') });
  await ctx.route(/huggingface\.co|hf\.co|jsdelivr/, (r: { abort(): Promise<void> }) => r.abort());
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await chooseWorld(page, 'princesas');
  await page.evaluate(() => {
    const k = 'reino-estrellas/v3';
    const s = JSON.parse(localStorage.getItem(k)!);
    s.settings.engine = 'local'; s.settings.narration = false;
    localStorage.setItem(k, JSON.stringify(s));
  });
  await step('modelo local sin descarga posible: error de modelo, sin éxito simulado; al salir se libera el micrófono', async () => {
    await page.goto(`${BASE}#jugar/math/es/1/e2e3`);
    await page.reload();
    await page.addScriptTag({ content: `
      window.__tracks = [];
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => { const s = await orig(c); window.__tracks.push(...s.getTracks()); return s; };` });
    await page.getByRole('button', { name: 'Empezar', exact: true }).click();
    await page.waitForSelector('.banner.error', { timeout: 60000 });
    const txt = await page.textContent('.banner.error');
    assert(/modelo/.test(txt ?? ''), `texto inesperado: ${txt}`);
    const live = await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((t) => t.readyState));
    await page.goto(`${BASE}#juegos`);
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => (window as unknown as { __tracks?: MediaStreamTrack[] }).__tracks?.map((t) => t.readyState) ?? []);
    console.log(`   pistas de micrófono durante el error: ${JSON.stringify(live)}; al salir: ${JSON.stringify(after)}`);
    assert(live.every((s: string) => s === 'ended'), 'con el modelo fallido el micrófono debe soltarse');
    assert(after.every((s: string) => s === 'ended'), 'quedó una pista de micrófono activa al salir');
  });
  await ctx.close();
}

// ---------- 4) Permiso denegado ----------
{
  const b2 = await pw.chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream=deny'] });
  const ctx = await b2.newContext();
  const page = await ctx.newPage();
  await page.goto(BASE);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await chooseWorld(page, 'princesas');
  await step('permiso de micrófono denegado: mensaje para el adulto y alternativa escrita', async () => {
    await page.goto(`${BASE}#jugar/reading/es/1/e2e4`);
    await page.getByRole('button', { name: 'Empezar', exact: true }).click();
    await page.waitForSelector('.banner.error', { timeout: 15000 });
    const txt = await page.textContent('.banner.error');
    assert(/permiso|micrófono/i.test(txt ?? ''), `texto inesperado: ${txt}`);
    assert(await page.getByRole('button', { name: 'Responder escribiendo' }).count(), 'falta la alternativa escrita');
  });
  await b2.close();
}

await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} pasos OK (prueba de flujo en Chromium headless; micrófono falso).`);
process.exit(failed.length ? 1 : 0);
