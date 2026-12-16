/**
 * Progresión: dominio por etapa, selección adaptativa, repaso espaciado y estrellas idempotentes.
 * Funciones puras sobre Profile (el store se encarga de persistir).
 *
 * Reglas (docs/PROGRESION.md):
 *  - Etapa dominada: ≥ 12 ítems DISTINTOS resueltos sin ayuda y ≥ 70 % de aciertos sin ayuda
 *    en los últimos 10 intentos de aprendizaje. Repetir una tarjeta no alcanza.
 *  - Solo «correct» e «incorrect» son intentos de aprendizaje; «unclear», «no-speech» y
 *    «technical» se registran aparte y NO bajan el dominio.
 *  - Estrella: 1 por ítem la primera vez que se resuelve (clave idempotente), +5 al dominar la etapa.
 */
import type { Lang } from '../core/normalize';
import type { GameId, Verdict } from '../core/types';
import { STAGES, getStageItems, type Item } from '../content';
import { HISTORY_LIMIT, type AttemptSummary, type GameLangProgress, type ItemStat, type Profile, type StageProgress } from '../state/schema';

export const MASTERY_DISTINCT = 12;
export const MASTERY_WINDOW = 10;
export const MASTERY_ACCURACY = 0.7;
export const STAGE_BONUS = 5;
const REVIEW_INTERVALS = [1, 1, 2, 4, 8]; // sesiones hasta el próximo repaso según la caja

export const glKey = (game: GameId, lang: Lang) => `${game}:${lang}`;
export const itemAwardKey = (game: GameId, lang: Lang, itemId: string) => `item:${glKey(game, lang)}:${itemId}`;
export const stageAwardKey = (game: GameId, lang: Lang, stage: number) => `stage:${glKey(game, lang)}:${stage}`;

export function emptyStage(): StageProgress { return { items: {}, recent: [], completed: false }; }
function emptyStat(): ItemStat { return { seen: 0, correct: 0, unaided: 0, incorrect: 0, unclear: 0, hinted: 0, box: 0, dueSession: 0, lastAt: 0 }; }

export function getGL(p: Profile, game: GameId, lang: Lang): GameLangProgress {
  return p.progress[glKey(game, lang)] ?? { stages: {}, sessions: 0 };
}
export function getStage(p: Profile, game: GameId, lang: Lang, stage: number): StageProgress {
  return getGL(p, game, lang).stages[stage] ?? emptyStage();
}

export function isUnlocked(p: Profile, game: GameId, lang: Lang, stage: number): boolean {
  const def = STAGES[game].find((s) => s.stage === stage);
  if (!def) return false;
  const sp = getStage(p, game, lang, stage);
  if (sp.unlockedByMigration || sp.completed) return true;
  return def.prerequisites.every((pre) => getStage(p, game, lang, pre).completed);
}

export interface StageStatus { distinctUnaided: number; recentAccuracy: number; recentCount: number; completed: boolean; unlocked: boolean }

export function stageStatus(p: Profile, game: GameId, lang: Lang, stage: number): StageStatus {
  const sp = getStage(p, game, lang, stage);
  const distinctUnaided = Object.values(sp.items).filter((s) => s.unaided > 0).length;
  const window = sp.recent.slice(-MASTERY_WINDOW);
  const recentAccuracy = window.length ? window.filter(Boolean).length / window.length : 0;
  return { distinctUnaided, recentAccuracy, recentCount: window.length, completed: sp.completed, unlocked: isUnlocked(p, game, lang, stage) };
}

export function meetsMastery(sp: StageProgress): boolean {
  const distinct = Object.values(sp.items).filter((s) => s.unaided > 0).length;
  const window = sp.recent.slice(-MASTERY_WINDOW);
  if (window.length < MASTERY_WINDOW) return false;
  return distinct >= MASTERY_DISTINCT && window.filter(Boolean).length / window.length >= MASTERY_ACCURACY;
}

/** Etapa sugerida: la primera desbloqueada y no dominada. */
export function currentStage(p: Profile, game: GameId, lang: Lang): number {
  for (const s of STAGES[game]) if (isUnlocked(p, game, lang, s.stage) && !getStage(p, game, lang, s.stage).completed) return s.stage;
  return STAGES[game].length;
}

// ───────────── Selección adaptativa ─────────────

/** Dificultad preferida según los últimos intentos sin ayuda de la etapa. */
export function preferredDifficulty(sp: StageProgress): 1 | 2 | 3 {
  const last = sp.recent.slice(-4);
  if (last.length < 2) return 1;
  const acc = last.filter(Boolean).length / last.length;
  if (acc >= 0.75) return last.length >= 4 ? 3 : 2;
  if (acc <= 0.25) return 1;
  return 2;
}

export interface SessionPlan { items: Item[]; reviewIds: string[] }

/**
 * Arma una sesión breve: ítems no vistos o que cuestan de la etapa, cerca de la dificultad
 * preferida, más hasta 1 repaso de una etapa anterior (2 si la sesión es larga).
 * Determinista dado `seed` (para pruebas).
 */
export function planSession(p: Profile, game: GameId, lang: Lang, stage: number, length: number, seed = Date.now()): SessionPlan {
  const gl = getGL(p, game, lang);
  const sessionNo = gl.sessions + 1;
  const sp = getStage(p, game, lang, stage);
  const pref = preferredDifficulty(sp);
  let rnd = seed >>> 0;
  const rand = () => { rnd = (rnd * 1664525 + 1013904223) >>> 0; return rnd / 4294967296; };
  const score = (it: Item) => {
    const st = sp.items[it.id];
    let s = 0;
    if (!st || st.seen === 0) s += 3; // nuevo
    else if (st.unaided === 0) s += 4; // todavía no salió sin ayuda
    else if (st.dueSession <= sessionNo) s += 2; // toca repasar
    if (st && st.incorrect > st.correct) s += 2; // cuesta
    s -= Math.abs(it.difficulty - pref) * 1.5;
    if (st && st.box >= 4) s -= 3;
    return s + rand();
  };
  const reviewCount = sp.completed ? 0 : length >= 8 ? 2 : 1;
  const reviews = reviewCandidates(p, game, lang, stage, sessionNo).slice(0, reviewCount);
  const main = [...getStageItems(game, lang, stage)].sort((a, b) => score(b) - score(a)).slice(0, length - reviews.length);
  const items = [...main];
  // Repasos intercalados, no al final.
  reviews.forEach((r, i) => items.splice(Math.min(items.length, 2 + i * 3), 0, r));
  return { items, reviewIds: reviews.map((r) => r.id) };
}

/** Ítems de etapas ya trabajadas que cuestan o están vencidos (repaso espaciado). */
export function reviewCandidates(p: Profile, game: GameId, lang: Lang, beforeStage: number, sessionNo: number): Item[] {
  const out: Array<{ item: Item; w: number }> = [];
  for (const def of STAGES[game]) {
    if (def.stage >= beforeStage) continue;
    const sp = getStage(p, game, lang, def.stage);
    for (const item of getStageItems(game, lang, def.stage)) {
      const st = sp.items[item.id];
      if (!st || st.seen === 0) continue;
      if (st.dueSession > sessionNo) continue;
      out.push({ item, w: (4 - st.box) * 2 + st.incorrect - st.correct * 0.5 });
    }
  }
  return out.sort((a, b) => b.w - a.w).map((x) => x.item);
}

// ───────────── Registro de intentos ─────────────

export interface AttemptRecord {
  item: Item;
  verdict: Verdict;
  reason: string;
  helped: boolean;
  engine: string;
  source: 'voice' | 'typed';
  /** Clave única del intento (sesión:pregunta:intento) para que un evento repetido no cuente dos veces. */
  attemptKey: string;
  captureMs?: number;
  transcriptionMs?: number;
  similarity?: number;
  at?: number;
}

export interface AttemptOutcome { profile: Profile; starsAwarded: number; stageCompleted: boolean; duplicate: boolean }

const recordedAttempts = new WeakMap<Profile, Set<string>>();

/**
 * Aplica un intento. Idempotente: el mismo attemptKey no se aplica dos veces
 * (doble clic, evento repetido del reconocedor) y la estrella de un ítem se otorga una sola vez.
 */
export function recordAttempt(profile: Profile, rec: AttemptRecord): AttemptOutcome {
  const seen = new Set(recordedAttempts.get(profile) ?? []);
  if (seen.has(rec.attemptKey) || profile.history.some((h) => h.key === rec.attemptKey)) {
    return { profile, starsAwarded: 0, stageCompleted: false, duplicate: true };
  }
  const { game, lang, stage, id } = rec.item;
  const at = rec.at ?? Date.now();
  const p: Profile = structuredClone(profile);
  const key = glKey(game, lang);
  const gl = p.progress[key] ?? (p.progress[key] = { stages: {}, sessions: 0 });
  const sp = gl.stages[stage] ?? (gl.stages[stage] = emptyStage());
  const st = sp.items[id] ?? (sp.items[id] = emptyStat());
  const sessionNo = gl.sessions + 1;
  st.seen += 1; st.lastAt = at;
  if (rec.helped) st.hinted += 1;
  let stars = 0;
  let stageCompleted = false;
  if (rec.verdict === 'correct') {
    st.correct += 1;
    if (!rec.helped) {
      st.unaided += 1;
      st.box = Math.min(4, st.box + 1);
    }
    st.dueSession = sessionNo + REVIEW_INTERVALS[st.box];
    sp.recent = [...sp.recent, !rec.helped].slice(-12);
    const k = itemAwardKey(game, lang, id);
    if (!p.awards[k]) { p.awards[k] = 1; stars += 1; }
  } else if (rec.verdict === 'incorrect') {
    st.incorrect += 1;
    st.box = Math.max(0, st.box - 1);
    st.dueSession = sessionNo + 1;
    sp.recent = [...sp.recent, false].slice(-12);
  } else {
    st.unclear += 1; // no-speech / unclear / technical: no afecta el dominio
  }
  if (!sp.completed && meetsMastery(sp)) {
    sp.completed = true; sp.completedAt = at; stageCompleted = true;
    const sk = stageAwardKey(game, lang, stage);
    if (!p.awards[sk]) { p.awards[sk] = STAGE_BONUS; stars += STAGE_BONUS; }
  }
  const summary: AttemptSummary = {
    key: rec.attemptKey, at, game, lang, itemId: id, verdict: rec.verdict, reason: rec.reason, engine: rec.engine, source: rec.source,
    helped: rec.helped, captureMs: rec.captureMs, transcriptionMs: rec.transcriptionMs, similarity: rec.similarity,
  };
  p.history = [...p.history, summary].slice(-HISTORY_LIMIT);
  seen.add(rec.attemptKey);
  recordedAttempts.set(p, seen);
  return { profile: p, starsAwarded: stars, stageCompleted, duplicate: false };
}

export function finishSession(profile: Profile, game: GameId, lang: Lang): Profile {
  const p = structuredClone(profile);
  const key = glKey(game, lang);
  const gl = p.progress[key] ?? (p.progress[key] = { stages: {}, sessions: 0 });
  gl.sessions += 1;
  return p;
}

/** Resumen para la zona adulta: errores de aprendizaje vs. problemas de captura. */
export function errorBreakdown(p: Profile, game?: GameId, lang?: Lang) {
  const h = p.history.filter((x) => (!game || x.game === game) && (!lang || x.lang === lang));
  const count = (f: (x: AttemptSummary) => boolean) => h.filter(f).length;
  return {
    total: h.length,
    correct: count((x) => x.verdict === 'correct'),
    learningErrors: count((x) => x.verdict === 'incorrect'),
    captureIssues: count((x) => x.verdict === 'unclear' || x.verdict === 'no-speech'),
    technical: count((x) => x.verdict === 'technical'),
    helped: count((x) => x.helped),
  };
}
