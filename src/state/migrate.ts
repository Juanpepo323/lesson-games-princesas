/**
 * Migración desde la base (loro-club, mismo origen web):
 *   loro-club/jugador/v2      → perfil V2 (progreso, personaje, compras, conjuntos)
 *   loro-club/progreso/v1     → solo si no hay v2 (formato antiguo de progreso)
 *   loro-club/narration/v1    → settings.narration
 *   loro-club/reconocedor/v1  → settings.engine (browser → browser, device → local)
 *
 * Reglas:
 *  - Nunca se borran las claves viejas; se guarda una copia literal en reino-estrellas/respaldo/*.
 *  - Los IDs del vestidor se conservan (lilac, bow, none...). IDs desconocidos se guardan como
 *    `legacy:<id>` y se informan en las notas; no se pierden.
 *  - Estrellas: lo ganado en la base (progreso, hasta 24 por juego/idioma) pasa como legacyStars;
 *    las compras conservan su precio, así el saldo es el mismo que tenía.
 *  - Niveles: 6 niveles de 4 aciertos → se desbloquean etapas V2 proporcionalmente (no se marcan dominadas).
 */
import { DEFAULT_SETTINGS, newProfile, newSave, type EngineChoice, type Profile, type SaveFile } from './schema';
import { catalogItem, DOLLS, type DollId, type Slot } from './wardrobe';

export const LEGACY_KEYS = {
  player: 'loro-club/jugador/v2',
  progressV1: 'loro-club/progreso/v1',
  narration: 'loro-club/narration/v1',
  recognizer: 'loro-club/reconocedor/v1',
} as const;
export const BACKUP_PREFIX = 'reino-estrellas/respaldo/';

/** IDs de la base → IDs V2 (identidad salvo que se indique). Ver docs/MIGRACION.md. */
export const LEGACY_ID_MAP: Record<string, string> = {
  lilac: 'lilac', pink: 'pink', rosa: 'pink', sky: 'sky', celeste: 'sky', midnight: 'midnight', medianoche: 'midnight',
  bow: 'bow', 'moño': 'bow', tiara: 'tiara', ruby: 'ruby', rubi: 'ruby', moon: 'moon', luna: 'moon',
  none: 'none', wand: 'wand', varita: 'wand', flowers: 'flowers', flores: 'flowers', bag: 'bag', bolso: 'bag',
};

const GAMES_OLD = ['picture', 'reading', 'math'] as const;
const LEVELS_OLD = 6;
const PER_LEVEL_OLD = 4;
const MAX_OLD = LEVELS_OLD * PER_LEVEL_OLD; // 24

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(raw: string | null): unknown {
  if (raw == null) return undefined;
  try { return JSON.parse(raw); } catch { return undefined; }
}

export interface LegacyRead { player?: string | null; progressV1?: string | null; narration?: string | null; recognizer?: string | null }

export interface MigrationResult { save: SaveFile; migrated: boolean; notes: string[]; backups: Record<string, string> }

function mapId(id: unknown, slot: Slot, notes: string[]): string | null {
  if (typeof id !== 'string') return null;
  const mapped = LEGACY_ID_MAP[id] ?? id;
  const item = catalogItem(mapped);
  if (item && item.slot === slot) return item.id;
  notes.push(`ID desconocido en ${slot}: «${id}» (se conserva como legacy:${id}).`);
  return null;
}

function readOldProgress(v: unknown, notes: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObj(v)) return out;
  for (const g of GAMES_OLD) {
    const gv = v[g];
    if (!isObj(gv)) continue;
    for (const lang of ['es', 'en'] as const) {
      const n = gv[lang];
      if (typeof n === 'number' && Number.isFinite(n)) {
        const c = Math.max(0, Math.min(MAX_OLD, Math.floor(n)));
        if (c !== n) notes.push(`Progreso ${g}/${lang} fuera de rango (${n}); se usó ${c}.`);
        out[`${g}:${lang}`] = c;
      }
    }
  }
  return out;
}

/** Etapas V2 desbloqueadas según niveles completos de la base (6 niveles → 8 etapas). */
export function stagesUnlockedFromLegacy(oldCount: number): number {
  const levels = Math.floor(oldCount / PER_LEVEL_OLD);
  return Math.min(8, 1 + Math.floor((levels * 8) / LEVELS_OLD));
}

export function migrateLegacy(read: LegacyRead): MigrationResult {
  const notes: string[] = [];
  const backups: Record<string, string> = {};
  const save = newSave();
  const profile: Profile = Object.values(save.profiles)[0];
  let migrated = false;

  if (read.narration != null) {
    backups[BACKUP_PREFIX + LEGACY_KEYS.narration] = read.narration;
    const v = parse(read.narration);
    const off = v === false || v === 'off' || v === 0 || (isObj(v) && (v.enabled === false || v.on === false)) || read.narration === 'off' || read.narration === 'false';
    save.settings.narration = !off;
    migrated = true;
  }
  if (read.recognizer != null) {
    backups[BACKUP_PREFIX + LEGACY_KEYS.recognizer] = read.recognizer;
    const v = parse(read.recognizer) ?? read.recognizer;
    const s = typeof v === 'string' ? v : isObj(v) && typeof v.mode === 'string' ? v.mode : '';
    const engine: EngineChoice = s === 'device' ? 'local' : s === 'browser' ? 'browser' : DEFAULT_SETTINGS.engine;
    save.settings.engine = engine;
    migrated = true;
  }

  const rawPlayer = read.player ?? null;
  let player = parse(rawPlayer);
  if (rawPlayer != null) backups[BACKUP_PREFIX + LEGACY_KEYS.player] = rawPlayer;
  if (rawPlayer != null && !isObj(player)) notes.push('loro-club/jugador/v2 no es JSON válido; se conserva la copia de respaldo.');
  if (!isObj(player) && read.progressV1 != null) {
    backups[BACKUP_PREFIX + LEGACY_KEYS.progressV1] = read.progressV1;
    const v1 = parse(read.progressV1);
    if (isObj(v1)) {
      player = { progress: isObj(v1.progress) ? v1.progress : v1 };
      notes.push('Se usó loro-club/progreso/v1 porque no había jugador/v2.');
    }
  }

  if (isObj(player)) {
    migrated = true;
    const oldProgress = readOldProgress(player.progress, notes);
    let earned = 0;
    for (const [key, n] of Object.entries(oldProgress)) {
      earned += n;
      if (n <= 0) continue;
      const upTo = stagesUnlockedFromLegacy(n);
      const gl = profile.progress[key] ?? (profile.progress[key] = { stages: {}, sessions: 0 });
      for (let s = 1; s <= upTo; s++) gl.stages[s] = { items: {}, recent: [], completed: false, unlockedByMigration: true };
    }
    profile.legacyStars = earned;

    if (typeof player.doll === 'string' && DOLLS.some((d) => d.id === player.doll)) profile.doll = player.doll as DollId;
    // La base solo tenía princesas: quien viene de ahí ya «eligió» ese mundo.
    profile.worldChosen = true;

    // Compras: { id: true } | { id: {…} } | [id, …]
    const ownedIds: string[] = Array.isArray(player.owned)
      ? player.owned.filter((x): x is string => typeof x === 'string')
      : isObj(player.owned) ? Object.entries(player.owned).filter(([, v]) => v !== false && v != null).map(([k]) => k) : [];
    for (const oldId of ownedIds) {
      const mapped = LEGACY_ID_MAP[oldId] ?? oldId;
      const item = catalogItem(mapped);
      if (item) {
        if (item.price > 0) profile.owned[item.id] = { price: item.price, at: 0 };
      } else {
        profile.owned[`legacy:${oldId}`] = { price: 0, at: 0 };
        notes.push(`Compra con ID desconocido «${oldId}»: se conserva como legacy:${oldId} (precio desconocido, no se descuenta).`);
      }
    }

    if (isObj(player.outfits)) {
      for (const d of DOLLS) {
        const o = player.outfits[d.id];
        if (!isObj(o)) continue;
        for (const slot of ['dress', 'crown', 'extra'] as Slot[]) {
          const id = mapId(o[slot], slot, notes);
          if (id && (catalogItem(id)!.price === 0 || profile.owned[id])) profile.outfits[d.id][slot] = id;
          else if (id) notes.push(`${d.name}: «${id}» estaba puesto pero no figura comprado; se dejó el conjunto inicial en ${slot}.`);
        }
      }
    }
    const spent = Object.values(profile.owned).reduce((a, b) => a + b.price, 0);
    if (spent > earned) notes.push(`Las compras heredadas (${spent}) superan las estrellas ganadas (${earned}); el saldo queda en 0.`);
  }

  if (migrated) save.migratedFrom = { source: 'loro-club', at: Date.now(), notes };
  return { save, migrated, notes, backups };
}

export function freshSave(): SaveFile { return newSave(); }
export { newProfile };
