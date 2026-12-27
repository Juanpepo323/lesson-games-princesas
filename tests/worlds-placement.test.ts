/**
 * Mundo superhéroes (vestidor) y prueba de nivel (nivelador).
 */
import { describe, expect, it } from 'vitest';
import { GameSession } from '../src/game/session';
import { SessionController } from '../src/voice/controller';
import { GameStore, MemoryBackend, buyItem, equipItem } from '../src/state/store';
import { migrateLegacy } from '../src/state/migrate';
import { defaultOutfits, newProfile, newSave, normalizeProfile, normalizeSave, starBalance } from '../src/state/schema';
import { CATALOG, DEFAULT_OUTFITS, DOLLS, catalogItem, dollsOf, fitsWorld, worldOf } from '../src/state/wardrobe';
import { currentStage, isUnlocked, recordAttempt } from '../src/progress/engine';
import { PlacementRun, applyPlacement, awardPlacementStar, canTakePlacement, needsPlacement, planPlacement, PLACEMENT_TRIES } from '../src/progress/placement';
import { STAGES, getStageItems, type Item } from '../src/content';
import type { GameId } from '../src/core/types';
import type { Lang } from '../src/core/normalize';
import { SEGMENTER_PROFILES } from '../src/voice/vad';
import { FakeInput, FakeNarrator, FakeTranscriber, FakeVAD, flush } from './helpers/fakes';

describe('superhéroes', () => {
  it('3 princesas y 3 superhéroes, cada mundo con su catálogo y gratis de inicio', () => {
    expect(dollsOf('princesas').map((d) => d.id)).toEqual(['luna', 'mila', 'sol']);
    expect(dollsOf('heroes').map((d) => d.id)).toEqual(['rayo', 'cometa', 'volcan']);
    for (const w of ['princesas', 'heroes'] as const) {
      for (const slot of ['dress', 'crown', 'extra'] as const) {
        const items = CATALOG.filter((c) => c.slot === slot && fitsWorld(c, w));
        expect(items.length).toBeGreaterThanOrEqual(2);
        const def = catalogItem(DEFAULT_OUTFITS[w][slot])!;
        expect(def.price).toBe(0);
        expect(fitsWorld(def, w)).toBe(true);
      }
    }
    // IDs únicos (los de la base no cambian).
    expect(new Set(CATALOG.map((c) => c.id)).size).toBe(CATALOG.length);
    expect(catalogItem('lilac')!.price).toBe(0);
  });

  it('conjuntos iniciales: princesas solo con el vestido remendado, héroes solo con pijama y capa de toalla', () => {
    const o = defaultOutfits();
    expect(Object.keys(o).sort()).toEqual(DOLLS.map((d) => d.id).sort());
    expect(o.luna).toEqual({ dress: 'lilac', crown: 'head-none', extra: 'none' });
    expect(o.rayo).toEqual({ dress: 'pijama-capa', crown: 'head-none', extra: 'none' });
  });

  it('no se puede poner un objeto de otro mundo; «Sin accesorio» sirve para todos', () => {
    let p = newProfile('Prueba', 'rayo', true);
    p.legacyStars = 40;
    const r = buyItem(p, 'tiara');
    expect(r.ok).toBe(true);
    p = r.profile;
    expect(equipItem(p, 'rayo', 'tiara').outfits.rayo.crown).toBe('head-none');
    expect(equipItem(p, 'luna', 'tiara').outfits.luna.crown).toBe('tiara');
    p = buyItem(p, 'robot').profile;
    expect(equipItem(p, 'rayo', 'robot').outfits.rayo.extra).toBe('robot');
    expect(equipItem(p, 'mila', 'robot').outfits.mila.extra).toBe('none');
    expect(equipItem(equipItem(p, 'rayo', 'robot'), 'rayo', 'none').outfits.rayo.extra).toBe('none');
    // Mapa, farol y dragoncito sirven en los dos mundos.
    p = buyItem(p, 'map').profile;
    expect(equipItem(p, 'rayo', 'map').outfits.rayo.extra).toBe('map');
    expect(equipItem(p, 'mila', 'map').outfits.mila.extra).toBe('map');
    // Las estrellas son una sola bolsa para los dos mundos.
    expect(starBalance(p)).toBe(40 - 4 - 18 - 10);
  });

  it('normalizar: acepta héroes, descarta conjuntos cruzados y recuerda la elección de mundo', () => {
    const p = newProfile(undefined, 'volcan', true);
    expect(p.name).toBe('Aventurero');
    expect(worldOf(p.doll)).toBe('heroes');
    const raw = JSON.parse(JSON.stringify(p));
    raw.owned = { tiara: { price: 4, at: 1 }, robot: { price: 18, at: 2 } };
    raw.outfits.volcan = { dress: 'lilac', crown: 'tiara', extra: 'robot' };
    const n = normalizeProfile(raw)!;
    expect(n.doll).toBe('volcan');
    expect(n.worldChosen).toBe(true);
    expect(n.outfits.volcan).toEqual({ dress: 'pijama-capa', crown: 'head-none', extra: 'robot' });
    // Un guardado viejo sin superhéroes se completa con sus conjuntos iniciales.
    delete raw.outfits.rayo;
    expect(normalizeProfile(raw)!.outfits.rayo.dress).toBe('pijama-capa');
    expect(newProfile().worldChosen).toBeUndefined();
  });

  it('quien viene de la versión anterior ya eligió princesas', () => {
    const m = migrateLegacy({ player: JSON.stringify({ progress: { picture: { es: 3 } }, doll: 'sol' }) });
    const p = Object.values(m.save.profiles)[0];
    expect(p.worldChosen).toBe(true);
    expect(p.outfits.cometa.dress).toBe('pijama-capa');
  });
});

const GAMES: GameId[] = ['picture', 'reading', 'math'];
const LANGS: Lang[] = ['es', 'en'];

describe('prueba de nivel: plan y reglas', () => {
  it('10 preguntas: 2 por etapa de la 1 a la 5, en orden, sin repetir', () => {
    for (const g of GAMES) for (const l of LANGS) {
      const items = planPlacement(g, l, 42);
      expect(items).toHaveLength(10);
      expect(items.map((i) => i.stage)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
      expect(new Set(items.map((i) => i.id)).size).toBe(10);
      expect(items.every((i) => i.lang === l && i.game === g)).toBe(true);
    }
    expect(planPlacement('math', 'es', 7).map((i) => i.id)).toEqual(planPlacement('math', 'es', 7).map((i) => i.id));
  });

  it('las etapas 1–5 se pueden saltear en orden (sus requisitos son anteriores)', () => {
    for (const g of GAMES) for (const def of STAGES[g].slice(0, 5)) expect(def.prerequisites.every((p) => p < def.stage)).toBe(true);
  });

  it('se saltea una etapa solo con sus 2 preguntas bien; termina en la primera que no sale', () => {
    const items = planPlacement('math', 'es', 1);
    const run = new PlacementRun();
    expect(run.answer(items[0], true)).toBe('continue');
    expect(run.answer(items[1], true)).toBe('continue');
    expect(run.answer(items[2], true)).toBe('continue');
    expect(run.answer(items[3], false)).toBe('stop');
    expect(run.passedUpTo()).toBe(1);
    expect(run.asked).toBe(4);
    expect(run.correct).toBe(3);
    const none = new PlacementRun();
    none.answer(items[0], false);
    expect(none.passedUpTo()).toBe(0);
  });

  it('aplicar: etapas dominadas «por la prueba», se empieza en la siguiente y no se vuelve a ofrecer', () => {
    let p = newProfile();
    expect(needsPlacement(p, 'math', 'es')).toBe(true);
    p = applyPlacement(p, 'math', 'es', { passedUpTo: 3, asked: 7, correct: 6 }, 1000);
    const gl = p.progress['math:es'];
    expect([1, 2, 3].every((s) => gl.stages[s].completed && gl.stages[s].placedByTest)).toBe(true);
    expect(currentStage(p, 'math', 'es')).toBe(4);
    expect(isUnlocked(p, 'math', 'es', 6)).toBe(true); // Grupos iguales pide «Pasar el 10»
    expect(isUnlocked(p, 'math', 'es', 5)).toBe(false);
    expect(needsPlacement(p, 'math', 'es')).toBe(false);
    expect(canTakePlacement(p, 'math', 'es')).toBe(false);
    // Otro juego / idioma sigue ofreciendo su propia prueba.
    expect(needsPlacement(p, 'math', 'en')).toBe(true);
    expect(needsPlacement(p, 'reading', 'es')).toBe(true);
    // Sin estrellas de bonificación por etapa salteada.
    expect(starBalance(p)).toBe(0);
    // Un resultado más bajo después nunca quita etapas.
    p = applyPlacement(p, 'math', 'es', { passedUpTo: 1, asked: 3, correct: 2 }, 2000);
    expect(p.progress['math:es'].stages[3].completed).toBe(true);
    expect(p.progress['math:es'].placement!.passedUpTo).toBe(3);
  });

  it('«empezar desde el principio» no vuelve a preguntar, pero deja hacer la prueba desde el mapa', () => {
    let p = applyPlacement(newProfile(), 'reading', 'en', 'skipped');
    expect(needsPlacement(p, 'reading', 'en')).toBe(false);
    expect(canTakePlacement(p, 'reading', 'en')).toBe(true);
    expect(currentStage(p, 'reading', 'en')).toBe(1);
    p = applyPlacement(p, 'reading', 'en', { passedUpTo: 2, asked: 5, correct: 4 });
    expect(p.progress['reading:en'].placement!.skipped).toBeUndefined();
    expect(currentStage(p, 'reading', 'en')).toBe(3);
  });

  it('no se ofrece a quien ya jugó o viene de la versión anterior', () => {
    const item = getStageItems('picture', 'es', 1)[0];
    const played = recordAttempt(newProfile(), { item, verdict: 'incorrect', reason: 'x', helped: false, engine: 'e', source: 'typed', attemptKey: 'k1' }).profile;
    expect(needsPlacement(played, 'picture', 'es')).toBe(false);
    const m = migrateLegacy({ player: JSON.stringify({ progress: { math: { es: 10 } } }) });
    expect(needsPlacement(Object.values(m.save.profiles)[0], 'math', 'es')).toBe(false);
  });

  it('el resultado sobrevive a guardar e importar', () => {
    const s = newSave();
    const id = s.activeProfile;
    s.profiles[id] = applyPlacement(s.profiles[id], 'picture', 'es', { passedUpTo: 2, asked: 5, correct: 4 }, 5);
    const back = normalizeSave(JSON.parse(JSON.stringify(s)))!;
    expect(back.profiles[id].progress['picture:es'].placement).toEqual({ at: 5, passedUpTo: 2, asked: 5, correct: 4 });
    expect(back.profiles[id].progress['picture:es'].stages[2].placedByTest).toBe(true);
  });

  it('una estrella por respuesta correcta, una sola vez por tarjeta', () => {
    const item = planPlacement('math', 'en', 3)[0];
    const a = awardPlacementStar(newProfile(), item);
    expect(a.stars).toBe(1);
    expect(awardPlacementStar(a.profile, item).stars).toBe(0);
    expect(starBalance(a.profile)).toBe(1);
  });
});

async function placementSetup(items: Item[]) {
  const store = new GameStore(new MemoryBackend(), null);
  await store.load();
  const input = new FakeInput();
  const engine = new FakeTranscriber();
  engine.prepareDeferred.resolve();
  const narrator = new FakeNarrator();
  narrator.autoFinish = true;
  const controller = new SessionController({ input, vad: new FakeVAD(), engine, narrator, micProfile: 'procesada' }, { ...SEGMENTER_PROFILES.math, rearmGuardMs: 0 }, 'P1');
  const run = new PlacementRun();
  let persisted = 0;
  let finished = 0;
  const session = new GameSession('math', 'es', items, {
    controller,
    narrationOn: () => true,
    feedbackMinMs: 0,
    persist: async () => { persisted++; throw new Error('no debe usarse en la prueba'); },
    onFinish: () => { finished++; },
    placement: {
      tries: PLACEMENT_TRIES,
      answer: async (item, correct) => {
        const next = run.answer(item, correct);
        let stars = 0;
        if (correct) await store.updateProfile((p) => { const r = awardPlacementStar(p, item); stars = r.stars; return r.profile; });
        return { next, stars };
      },
    },
  });
  session.start();
  await flush();
  input.push('silence', 20);
  await flush(10);
  let n = 0;
  const say = async (text: string) => { input.push('voice', 30); input.push('silence', 130); await flush(10); engine.answer(n++, text); await flush(20); };
  return { store, session, run, say, controller, counts: () => ({ persisted, finished }) };
}

describe('prueba de nivel: sesión', () => {
  it('bien → siguiente; mal dos veces → termina; sin pistas; estrellas por aciertos', async () => {
    const items = planPlacement('math', 'es', 11);
    const s = await placementSetup(items);
    await s.say(items[0].answerLabel);
    expect(s.session.view.index).toBe(1);
    await s.say('cero');
    // Primer intento fallido: se puede volver a intentar la misma pregunta.
    expect(s.session.view.index).toBe(1);
    expect(s.session.view.finished).toBe(false);
    expect(s.session.hint()).toBeNull();
    await s.say('cero');
    expect(s.session.view.finished).toBe(true);
    expect(s.run.passedUpTo()).toBe(0);
    expect(s.run.asked).toBe(2);
    expect(s.counts()).toEqual({ persisted: 0, finished: 1 });
    expect(starBalance(s.store.profile)).toBe(1);
  });

  it('«No sé» cuenta como no resuelta y termina la prueba', async () => {
    const items = planPlacement('math', 'es', 12);
    const s = await placementSetup(items);
    await s.say(items[0].answerLabel);
    await s.say(items[1].answerLabel);
    expect(s.session.view.index).toBe(2);
    s.session.skip();
    await flush(10);
    expect(s.session.view.finished).toBe(true);
    expect(s.run.passedUpTo()).toBe(1);
  });

  it('todo bien: 10 preguntas y saltea 5 etapas', async () => {
    const items = planPlacement('math', 'es', 13);
    const s = await placementSetup(items);
    for (const it of items) await s.say(it.answerLabel);
    expect(s.session.view.finished).toBe(true);
    expect(s.run.asked).toBe(10);
    expect(s.run.passedUpTo()).toBe(5);
    const p = applyPlacement(s.store.profile, 'math', 'es', { passedUpTo: s.run.passedUpTo(), asked: s.run.asked, correct: s.run.correct });
    expect(currentStage(p, 'math', 'es')).toBe(6);
  });
});
