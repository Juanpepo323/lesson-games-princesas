/**
 * Modelo de guardado V2 (versión 3 del formato). Sin audio: solo resúmenes de intentos.
 */
import type { Lang } from '../core/normalize';
import type { GameId, Verdict } from '../core/types';
import { DEFAULT_OUTFITS, DOLLS, WORLDS, catalogItem, fitsWorld, worldOf, type DollId, type Slot } from './wardrobe';

export const SAVE_KEY = 'reino-estrellas/v3';
export const SAVE_SCHEMA = 'reino-estrellas';
export const SAVE_VERSION = 3;

export type EngineChoice = 'auto' | 'local' | 'browser' | 'server';
export type ModelChoice = 'whisper-base' | 'whisper-small';
export type MicProfile = 'procesada' | 'cruda' | 'solo-ganancia';

export interface ItemStat {
  seen: number;
  correct: number;
  /** Correctas sin pista ni ejemplo. */
  unaided: number;
  incorrect: number;
  /** No entendido / sin voz / fallo técnico: no cuentan como error de aprendizaje. */
  unclear: number;
  hinted: number;
  /** Caja de repaso espaciado (0 = cuesta, 4 = dominada). */
  box: number;
  /** Número de sesión a partir del cual conviene repasarla. */
  dueSession: number;
  lastAt: number;
}

export interface StageProgress {
  items: Record<string, ItemStat>;
  /** Últimos resultados de aprendizaje (true = correcta sin ayuda), máx. 12. */
  recent: boolean[];
  completed: boolean;
  completedAt?: number;
  /** Desbloqueada por migración desde la base. */
  unlockedByMigration?: boolean;
  /** Dominada porque la prueba de nivel mostró que ya se sabía. */
  placedByTest?: boolean;
}

/** Resultado de la prueba de nivel (nivelador) de un juego en un idioma. */
export interface PlacementRecord { at: number; passedUpTo: number; asked: number; correct: number; skipped?: boolean }

export interface GameLangProgress { stages: Record<number, StageProgress>; sessions: number; placement?: PlacementRecord }

export interface AttemptSummary {
  /** Clave idempotente del intento (sesión:pregunta:intento). */
  key?: string;
  at: number;
  game: GameId;
  lang: Lang;
  itemId: string;
  verdict: Verdict;
  reason: string;
  engine: string;
  source: 'voice' | 'typed';
  helped: boolean;
  captureMs?: number;
  transcriptionMs?: number;
  /** Similitud de caracteres de la respuesta (no es confianza del ASR). */
  similarity?: number;
}

export interface Purchase { price: number; at: number }

export interface Profile {
  id: string;
  /** Nombre de fantasía, nunca el nombre real requerido. */
  name: string;
  createdAt: number;
  doll: DollId;
  /** Ya eligió mundo (princesas o superhéroes) en la pantalla de inicio. */
  worldChosen?: boolean;
  owned: Record<string, Purchase>;
  outfits: Record<DollId, Record<Slot, string>>;
  /** Estrellas otorgadas, por clave idempotente. */
  awards: Record<string, number>;
  /** Estrellas ganadas en la base (loro-club) al migrar. */
  legacyStars: number;
  /** Gastos heredados de compras cuyo precio original se conoce. */
  legacySpent: number;
  progress: Record<string, GameLangProgress>;
  history: AttemptSummary[];
}

export interface Settings {
  narration: boolean;
  engine: EngineChoice;
  model: ModelChoice;
  micProfile: MicProfile;
  sessionLength: number;
  showMeter: boolean;
}

export interface SaveFile {
  schema: typeof SAVE_SCHEMA;
  version: typeof SAVE_VERSION;
  activeProfile: string;
  profiles: Record<string, Profile>;
  settings: Settings;
  migratedFrom?: { source: string; at: number; notes: string[] };
}

export const DEFAULT_SETTINGS: Settings = {
  narration: true, engine: 'auto', model: 'whisper-base', micProfile: 'procesada', sessionLength: 6, showMeter: true,
};

export const HISTORY_LIMIT = 400;

export function newId(): string {
  const r = Math.random().toString(36).slice(2, 8);
  return `p-${Date.now().toString(36)}-${r}`;
}

export function defaultOutfits(): Record<DollId, Record<Slot, string>> {
  const out = {} as Record<DollId, Record<Slot, string>>;
  for (const d of DOLLS) out[d.id] = { ...DEFAULT_OUTFITS[d.world] };
  return out;
}

export function newProfile(name?: string, doll: DollId = 'luna', worldChosen = false): Profile {
  return {
    id: newId(), name: name ?? WORLDS[worldOf(doll)].defaultName, createdAt: Date.now(), doll, worldChosen: worldChosen || undefined, owned: {}, outfits: defaultOutfits(),
    awards: {}, legacyStars: 0, legacySpent: 0, progress: {}, history: [],
  };
}

export function newSave(): SaveFile {
  const p = newProfile();
  return { schema: SAVE_SCHEMA, version: SAVE_VERSION, activeProfile: p.id, profiles: { [p.id]: p }, settings: { ...DEFAULT_SETTINGS } };
}

// ───────────── Validación / normalización (también para importar) ─────────────

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const DOLL_IDS = DOLLS.map((d) => d.id);

function normItemStat(v: unknown): ItemStat {
  const o = isObj(v) ? v : {};
  return {
    seen: num(o.seen, 0, 1e6, 0), correct: num(o.correct, 0, 1e6, 0), unaided: num(o.unaided, 0, 1e6, 0),
    incorrect: num(o.incorrect, 0, 1e6, 0), unclear: num(o.unclear, 0, 1e6, 0), hinted: num(o.hinted, 0, 1e6, 0),
    box: num(o.box, 0, 4, 0), dueSession: num(o.dueSession, 0, 1e9, 0), lastAt: num(o.lastAt, 0, 1e15, 0),
  };
}

function normProgress(v: unknown): Record<string, GameLangProgress> {
  const out: Record<string, GameLangProgress> = {};
  if (!isObj(v)) return out;
  for (const [k, gl] of Object.entries(v)) {
    if (!/^(picture|reading|math):(es|en)$/.test(k) || !isObj(gl)) continue;
    const stages: Record<number, StageProgress> = {};
    if (isObj(gl.stages)) {
      for (const [s, sp] of Object.entries(gl.stages)) {
        const n = Number(s);
        if (!Number.isInteger(n) || n < 1 || n > 8 || !isObj(sp)) continue;
        const items: Record<string, ItemStat> = {};
        if (isObj(sp.items)) for (const [id, st] of Object.entries(sp.items)) if (/^[a-z]+-(es|en)-\d+-\d+$/.test(id)) items[id] = normItemStat(st);
        stages[n] = {
          items,
          recent: Array.isArray(sp.recent) ? sp.recent.filter((x) => typeof x === 'boolean').slice(-12) : [],
          completed: sp.completed === true,
          completedAt: typeof sp.completedAt === 'number' ? sp.completedAt : undefined,
          unlockedByMigration: sp.unlockedByMigration === true ? true : undefined,
          placedByTest: sp.placedByTest === true ? true : undefined,
        };
      }
    }
    out[k] = { stages, sessions: num(gl.sessions, 0, 1e6, 0) };
    const pl = gl.placement;
    if (isObj(pl)) {
      out[k].placement = {
        at: num(pl.at, 0, 1e15, 0), passedUpTo: num(pl.passedUpTo, 0, 8, 0), asked: num(pl.asked, 0, 50, 0), correct: num(pl.correct, 0, 50, 0),
        ...(pl.skipped === true ? { skipped: true } : {}),
      };
    }
  }
  return out;
}

export function normalizeProfile(v: unknown): Profile | null {
  if (!isObj(v) || typeof v.id !== 'string') return null;
  const outfits = defaultOutfits();
  const owned: Record<string, Purchase> = {};
  if (isObj(v.owned)) {
    for (const [id, p] of Object.entries(v.owned)) {
      if (!catalogItem(id) && !id.startsWith('legacy:')) continue;
      owned[id] = isObj(p) ? { price: num(p.price, 0, 1000, catalogItem(id)?.price ?? 0), at: num(p.at, 0, 1e15, 0) } : { price: catalogItem(id)?.price ?? 0, at: 0 };
    }
  }
  if (isObj(v.outfits)) {
    for (const d of DOLL_IDS) {
      const o = v.outfits[d];
      if (!isObj(o)) continue;
      for (const slot of ['dress', 'crown', 'extra'] as Slot[]) {
        const id = o[slot];
        const item = typeof id === 'string' ? catalogItem(id) : undefined;
        if (item && item.slot === slot && fitsWorld(item, worldOf(d)) && (item.price === 0 || owned[item.id])) outfits[d][slot] = item.id;
      }
    }
  }
  const awards: Record<string, number> = {};
  if (isObj(v.awards)) for (const [k, n] of Object.entries(v.awards)) if (typeof n === 'number' && n > 0 && n <= 10) awards[k] = n;
  const history: AttemptSummary[] = Array.isArray(v.history) ? (v.history.filter(isObj) as unknown as AttemptSummary[]).slice(-HISTORY_LIMIT) : [];
  return {
    id: v.id.slice(0, 64),
    name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 24) : 'Aventurera',
    createdAt: num(v.createdAt, 0, 1e15, Date.now()),
    doll: DOLL_IDS.includes(v.doll as DollId) ? (v.doll as DollId) : 'luna',
    ...(v.worldChosen === true ? { worldChosen: true } : {}),
    owned, outfits, awards,
    legacyStars: num(v.legacyStars, 0, 10000, 0),
    legacySpent: num(v.legacySpent, 0, 10000, 0),
    progress: normProgress(v.progress),
    history,
  };
}

export function normalizeSave(v: unknown): SaveFile | null {
  if (!isObj(v) || v.schema !== SAVE_SCHEMA || v.version !== SAVE_VERSION || !isObj(v.profiles)) return null;
  const profiles: Record<string, Profile> = {};
  for (const p of Object.values(v.profiles)) {
    const np = normalizeProfile(p);
    if (np) profiles[np.id] = np;
  }
  const ids = Object.keys(profiles);
  if (ids.length === 0) return null;
  const s = isObj(v.settings) ? v.settings : {};
  const settings: Settings = {
    narration: s.narration !== false,
    engine: ['auto', 'local', 'browser', 'server'].includes(s.engine as string) ? (s.engine as EngineChoice) : 'auto',
    model: ['whisper-base', 'whisper-small'].includes(s.model as string) ? (s.model as ModelChoice) : 'whisper-base',
    micProfile: ['procesada', 'cruda', 'solo-ganancia'].includes(s.micProfile as string) ? (s.micProfile as MicProfile) : 'procesada',
    sessionLength: num(s.sessionLength, 4, 12, 6),
    showMeter: s.showMeter !== false,
  };
  return {
    schema: SAVE_SCHEMA, version: SAVE_VERSION,
    activeProfile: typeof v.activeProfile === 'string' && profiles[v.activeProfile] ? v.activeProfile : ids[0],
    profiles, settings,
    migratedFrom: isObj(v.migratedFrom) ? (v.migratedFrom as SaveFile['migratedFrom']) : undefined,
  };
}

// ───────────── Estrellas ─────────────

export function starsEarned(p: Profile): number {
  return p.legacyStars + Object.values(p.awards).reduce((a, b) => a + b, 0);
}
export function starsSpent(p: Profile): number {
  return p.legacySpent + Object.values(p.owned).reduce((a, b) => a + b.price, 0);
}
export function starBalance(p: Profile): number {
  return Math.max(0, starsEarned(p) - starsSpent(p));
}
