import { describe, expect, it } from 'vitest';
import { GameStore, MemoryBackend, buyItem, equipItem, checksum, createMutex } from '../src/state/store';
import { migrateLegacy, LEGACY_KEYS, stagesUnlockedFromLegacy } from '../src/state/migrate';
import { SAVE_KEY, newProfile, starBalance, starsEarned } from '../src/state/schema';
import { recordAttempt, finishSession, planSession, stageStatus, isUnlocked, currentStage, MASTERY_DISTINCT } from '../src/progress/engine';
import { getStageItems } from '../src/content';
import type { Verdict } from '../src/core/types';

const LEGACY_PLAYER = JSON.stringify({
  progress: { picture: { es: 13, en: 4 }, reading: { es: 24, en: 0 }, math: { es: 2, en: 0 } },
  doll: 'mila',
  owned: { pink: true, tiara: true, wand: true },
  outfits: {
    luna: { dress: 'lilac', crown: 'bow', extra: 'none' },
    mila: { dress: 'pink', crown: 'tiara', extra: 'wand' },
    sol: { dress: 'lilac', crown: 'bow', extra: 'none' },
  },
});

describe('migración desde loro-club/jugador/v2', () => {
  it('conserva personaje, compras, conjuntos, ID lilac y saldo', () => {
    const m = migrateLegacy({ player: LEGACY_PLAYER, narration: 'false', recognizer: 'device' });
    const p = Object.values(m.save.profiles)[0];
    expect(m.migrated).toBe(true);
    expect(p.doll).toBe('mila');
    // El vestido rosa ya no existe: se conserva como legacy:pink y sus 4 estrellas vuelven al saldo.
    expect(Object.keys(p.owned).sort()).toEqual(['legacy:pink', 'tiara', 'wand']);
    expect(p.outfits.mila).toEqual({ dress: 'lilac', crown: 'tiara', extra: 'wand' });
    expect(p.outfits.luna.dress).toBe('lilac');
    expect(m.notes.join(' ')).toContain('pink');
    // Ganado en la base: 13+4+24+0+2+0 = 43; gastado tiara 4 + varita 6 = 10 → saldo 33.
    expect(starsEarned(p)).toBe(43);
    expect(starBalance(p)).toBe(33);
    expect(m.save.settings.narration).toBe(false);
    expect(m.save.settings.engine).toBe('local');
    expect(m.backups['reino-estrellas/respaldo/loro-club/jugador/v2']).toBe(LEGACY_PLAYER);
  });
  it('desbloquea etapas proporcionalmente sin marcarlas como dominadas', () => {
    expect(stagesUnlockedFromLegacy(0)).toBe(1);
    expect(stagesUnlockedFromLegacy(13)).toBe(5); // 3 niveles de 6 → 4 etapas + 1
    expect(stagesUnlockedFromLegacy(24)).toBe(8);
    const p = Object.values(migrateLegacy({ player: LEGACY_PLAYER }).save.profiles)[0];
    expect(isUnlocked(p, 'reading', 'es', 8)).toBe(true);
    expect(stageStatus(p, 'reading', 'es', 8).completed).toBe(false);
    expect(isUnlocked(p, 'picture', 'en', 3)).toBe(false);
  });
  it('IDs desconocidos no se pierden y se informan', () => {
    const raw = JSON.stringify({ progress: {}, owned: { 'capa-rara': true }, outfits: { luna: { dress: 'capa-rara' } } });
    const m = migrateLegacy({ player: raw });
    const p = Object.values(m.save.profiles)[0];
    expect(p.owned['legacy:capa-rara']).toBeTruthy();
    expect(p.outfits.luna.dress).toBe('lilac');
    expect(m.notes.join(' ')).toContain('capa-rara');
  });
  it('JSON dañado: no rompe y guarda respaldo', () => {
    const m = migrateLegacy({ player: '{no es json' });
    expect(m.backups['reino-estrellas/respaldo/loro-club/jugador/v2']).toBe('{no es json');
    expect(m.notes.length).toBeGreaterThan(0);
  });
  it('el store migra una sola vez y no borra las claves viejas', async () => {
    const backend = new MemoryBackend({ [LEGACY_KEYS.player]: LEGACY_PLAYER });
    const store = new GameStore(backend, null);
    await store.load();
    expect(await backend.get(LEGACY_KEYS.player)).toBe(LEGACY_PLAYER);
    expect(await backend.get(SAVE_KEY)).toBeTruthy();
    await store.updateProfile((p) => { p.name = 'Estrella'; });
    const again = new GameStore(backend, null);
    await again.load();
    expect(again.profile.name).toBe('Estrella');
    expect(starBalance(again.profile)).toBe(33);
  });
});

describe('estrellas y compras idempotentes', () => {
  const item = getStageItems('picture', 'es', 1)[0];
  it('el mismo intento repetido no duplica estrellas', () => {
    let p = newProfile();
    const rec = { item, verdict: 'correct' as Verdict, reason: 'exacto', helped: false, engine: 'test', source: 'voice' as const, attemptKey: 's1:q1:a1' };
    const r1 = recordAttempt(p, rec); p = r1.profile;
    const r2 = recordAttempt(p, rec); p = r2.profile;
    expect(r1.starsAwarded).toBe(1);
    expect(r2.duplicate).toBe(true);
    expect(starBalance(p)).toBe(1);
    // Otro intento correcto del mismo ítem: no da otra estrella.
    const r3 = recordAttempt(p, { ...rec, attemptKey: 's2:q1:a1' });
    expect(r3.starsAwarded).toBe(0);
  });
  it('doble clic en comprar descuenta una sola vez', () => {
    let p = newProfile();
    p.legacyStars = 10;
    const a = buyItem(p, 'tiara'); p = a.profile;
    const b = buyItem(p, 'tiara'); p = b.profile;
    expect(a.ok && !a.alreadyOwned).toBe(true);
    expect(b.ok && b.alreadyOwned).toBe(true);
    expect(starBalance(p)).toBe(6);
    expect(buyItem(p, 'star').ok).toBe(false);
  });
  it('no se puede equipar lo no comprado; el remendado siempre', () => {
    const p = newProfile();
    expect(equipItem(p, 'luna', 'aurora').outfits.luna.dress).toBe('lilac');
    const p2 = equipItem(p, 'luna', 'lilac');
    expect(p2.outfits.luna.dress).toBe('lilac');
  });
  it('compras concurrentes en el store (dos pestañas) no se pisan', async () => {
    const backend = new MemoryBackend();
    const lock = createMutex(); // en el navegador: navigator.locks, compartido entre pestañas
    const s1 = new GameStore(backend, lock); await s1.load();
    await s1.updateProfile((p) => { p.legacyStars = 12; });
    const s2 = new GameStore(backend, lock); await s2.load();
    await Promise.all([
      s1.updateProfile((p) => buyItem(p, 'tiara').profile),
      s2.updateProfile((p) => buyItem(p, 'flowers').profile),
    ]);
    const s3 = new GameStore(backend, null); await s3.load();
    expect(Object.keys(s3.profile.owned).sort()).toEqual(['flowers', 'tiara']);
    expect(starBalance(s3.profile)).toBe(0);
  });
});

describe('progresión', () => {
  const items = getStageItems('math', 'es', 1);
  const att = (i: number, verdict: Verdict, helped = false) => ({ item: items[i % items.length], verdict, reason: 'x', helped, engine: 't', source: 'voice' as const, attemptKey: `k${Math.random()}` });
  it('repetir una sola tarjeta no domina la etapa', () => {
    let p = newProfile();
    for (let k = 0; k < 30; k++) p = recordAttempt(p, att(0, 'correct')).profile;
    expect(stageStatus(p, 'math', 'es', 1).completed).toBe(false);
  });
  it('dominio con ítems distintos desbloquea la siguiente y da bonus', () => {
    let p = newProfile();
    let bonus = 0;
    for (let k = 0; k < MASTERY_DISTINCT; k++) { const r = recordAttempt(p, att(k, 'correct')); p = r.profile; if (r.stageCompleted) bonus++; }
    expect(bonus).toBe(1);
    expect(isUnlocked(p, 'math', 'es', 2)).toBe(true);
    expect(currentStage(p, 'math', 'es')).toBe(2);
    expect(starsEarned(p)).toBe(MASTERY_DISTINCT + 5);
  });
  it('«no entendido» y fallos técnicos no bajan el dominio', () => {
    let p = newProfile();
    for (let k = 0; k < 8; k++) p = recordAttempt(p, att(k, 'correct')).profile;
    const before = stageStatus(p, 'math', 'es', 1);
    for (let k = 0; k < 10; k++) p = recordAttempt(p, att(k, k % 2 ? 'unclear' : 'technical')).profile;
    expect(stageStatus(p, 'math', 'es', 1)).toEqual(before);
  });
  it('con pista: estrella sí, dominio no', () => {
    let p = newProfile();
    const r = recordAttempt(p, att(3, 'correct', true)); p = r.profile;
    expect(r.starsAwarded).toBe(1);
    expect(stageStatus(p, 'math', 'es', 1).distinctUnaided).toBe(0);
  });
  it('la sesión prioriza lo que cuesta e incluye repaso de etapas previas', () => {
    let p = newProfile();
    for (let k = 0; k < 12; k++) p = recordAttempt(p, att(k, 'correct')).profile;
    p = recordAttempt(p, att(13, 'incorrect')).profile;
    p = finishSession(p, 'math', 'es'); // el repaso llega en una sesión posterior
    const plan = planSession(p, 'math', 'es', 2, 6, 42);
    expect(plan.items).toHaveLength(6);
    expect(plan.reviewIds.length).toBe(1);
    expect(plan.items.some((i) => i.stage === 1)).toBe(true);
    expect(new Set(plan.items.map((i) => i.id)).size).toBe(6);
  });
});

describe('exportar / importar', () => {
  it('ida y vuelta conserva todo', async () => {
    const a = new GameStore(new MemoryBackend(), null); await a.load();
    await a.updateProfile((p) => { p.legacyStars = 20; return buyItem(p, 'flowers').profile; });
    const text = a.exportText();
    const b = new GameStore(new MemoryBackend(), null); await b.load();
    expect(await b.importText(text)).toEqual({ ok: true });
    expect(b.profile.owned.flowers).toBeTruthy();
    expect(starBalance(b.profile)).toBe(12);
  });
  it('rechaza archivos modificados o ajenos', async () => {
    const a = new GameStore(new MemoryBackend(), null); await a.load();
    const env = JSON.parse(a.exportText());
    env.data.profiles[env.data.activeProfile].legacyStars = 9999;
    const r = await a.importText(JSON.stringify(env));
    expect(r.ok).toBe(false);
    expect((await a.importText('{"hola":1}')).ok).toBe(false);
    expect(checksum('abc')).toHaveLength(8);
  });
});

describe('traer guardado pegado desde otra dirección web', () => {
  it('crea un perfil nuevo con el saldo y las compras de la versión anterior, sin pisar el actual', async () => {
    const store = new GameStore(new MemoryBackend());
    await store.load();
    const before = store.profile.id;
    const r = await store.importLegacyText(JSON.stringify(LEGACY_PLAYER)); // como lo copia la consola: string entre comillas
    expect(r.ok).toBe(true);
    expect(store.profile.id).not.toBe(before);
    expect(store.profile.owned['legacy:pink']).toBeTruthy();
    expect(store.profile.outfits.luna.dress).toBe('lilac');
    expect(starBalance(store.profile)).toBe(13 + 4 + 24 + 2 - 4 - 6);
    expect(Object.keys(store.state.profiles)).toContain(before);
    const bad = await store.importLegacyText('{"hola":1}');
    expect(bad.ok).toBe(false);
  });
});
