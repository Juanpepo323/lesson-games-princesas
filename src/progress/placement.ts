/**
 * Prueba de nivel («nivelador»): la primera vez que se entra a un juego en un idioma se
 * ofrecen hasta 10 preguntas (2 por cada una de las etapas 1–5) para no hacer contar
 * a quien ya suma. Reglas (docs/PROGRESION.md):
 *  - Se pregunta etapa por etapa, de la más fácil a la más difícil.
 *  - Cada pregunta tiene 2 intentos (por si el reconocedor oyó mal); «no se entendió» no gasta intento.
 *  - Una etapa se saltea solo si se responden bien sus 2 preguntas.
 *  - La prueba termina en la primera pregunta que no sale (no se sigue con cosas más difíciles).
 *  - Las etapas salteadas quedan dominadas (marcadas «por la prueba») y se pueden repasar.
 *  - Nunca baja el progreso: solo agrega etapas dominadas.
 */
import type { Lang } from '../core/normalize';
import type { GameId } from '../core/types';
import { STAGES, getStageItems, type Item } from '../content';
import type { Profile } from '../state/schema';
import { emptyStage, getGL, glKey } from './engine';

export const PLACEMENT_STAGES = 5;
export const PLACEMENT_PER_STAGE = 2;
export const PLACEMENT_TRIES = 2;
export const placementAwardKey = (game: GameId, lang: Lang, itemId: string) => `placement:${glKey(game, lang)}:${itemId}`;

/** ¿Hay que ofrecer la prueba? Solo si nunca se hizo ni se descartó y no hay nada jugado. */
export function needsPlacement(p: Profile, game: GameId, lang: Lang): boolean {
  const gl = getGL(p, game, lang);
  if (gl.placement) return false;
  return !Object.values(gl.stages).some((s) => s.completed || s.unlockedByMigration || Object.values(s.items).some((i) => i.seen > 0));
}

/** ¿Se puede (re)hacer la prueba desde el mapa? Mientras no haya ninguna etapa dominada. */
export function canTakePlacement(p: Profile, game: GameId, lang: Lang): boolean {
  const gl = getGL(p, game, lang);
  if (gl.placement && !gl.placement.skipped) return false;
  return !Object.values(gl.stages).some((s) => s.completed);
}

/** 10 preguntas: 2 por etapa (1–5), de dificultad media-alta dentro de cada etapa. Determinista según `seed`. */
export function planPlacement(game: GameId, lang: Lang, seed = Date.now()): Item[] {
  let rnd = seed >>> 0;
  const rand = () => { rnd = (rnd * 1664525 + 1013904223) >>> 0; return rnd / 4294967296; };
  const out: Item[] = [];
  for (const def of STAGES[game].slice(0, PLACEMENT_STAGES)) {
    const pool = getStageItems(game, lang, def.stage).map((it) => ({ it, k: Math.abs(it.difficulty - 2.5) + rand() * 0.9 }));
    pool.sort((a, b) => a.k - b.k);
    out.push(...pool.slice(0, PLACEMENT_PER_STAGE).map((x) => x.it));
  }
  return out;
}

/** Lleva la cuenta de la prueba en curso y decide si seguir. */
export class PlacementRun {
  readonly results: Record<number, boolean[]> = {};
  stopped = false;

  /** Registra la respuesta final de una pregunta. Devuelve si conviene seguir preguntando. */
  answer(item: Item, correct: boolean): 'continue' | 'stop' {
    (this.results[item.stage] ??= []).push(correct);
    if (!correct) this.stopped = true;
    return correct ? 'continue' : 'stop';
  }

  /** Última etapa salteable (0 = empezar por la 1). */
  passedUpTo(): number {
    let k = 0;
    for (let s = 1; s <= PLACEMENT_STAGES; s++) {
      const r = this.results[s] ?? [];
      if (r.length >= PLACEMENT_PER_STAGE && r.every(Boolean)) k = s;
      else break;
    }
    return k;
  }

  get asked(): number { return Object.values(this.results).reduce((a, r) => a + r.length, 0); }
  get correct(): number { return Object.values(this.results).reduce((a, r) => a + r.filter(Boolean).length, 0); }
}

/**
 * Aplica el resultado: marca dominadas las etapas 1..passedUpTo y guarda la prueba
 * para no volver a ofrecerla. Idempotente; nunca quita etapas ya dominadas.
 */
export function applyPlacement(profile: Profile, game: GameId, lang: Lang, result: { passedUpTo: number; asked: number; correct: number } | 'skipped', at = Date.now()): Profile {
  const p: Profile = structuredClone(profile);
  const key = glKey(game, lang);
  const gl = p.progress[key] ?? (p.progress[key] = { stages: {}, sessions: 0 });
  if (result === 'skipped') {
    gl.placement = gl.placement ?? { at, passedUpTo: 0, asked: 0, correct: 0, skipped: true };
    return p;
  }
  const upTo = Math.max(0, Math.min(PLACEMENT_STAGES, Math.floor(result.passedUpTo)));
  for (let s = 1; s <= upTo; s++) {
    const sp = gl.stages[s] ?? (gl.stages[s] = emptyStage());
    if (!sp.completed) { sp.completed = true; sp.completedAt = at; sp.placedByTest = true; }
  }
  gl.placement = { at, passedUpTo: Math.max(upTo, gl.placement?.passedUpTo ?? 0), asked: result.asked, correct: result.correct };
  return p;
}

/** Una estrella por respuesta correcta en la prueba (una sola vez por tarjeta). */
export function awardPlacementStar(profile: Profile, item: Item): { profile: Profile; stars: number } {
  const k = placementAwardKey(item.game, item.lang, item.id);
  if (profile.awards[k]) return { profile, stars: 0 };
  const p: Profile = structuredClone(profile);
  p.awards[k] = 1;
  return { profile: p, stars: 1 };
}
