/**
 * Almacenamiento con adaptador intercambiable (localStorage hoy; IndexedDB o sincronización mañana).
 * Las escrituras se serializan (cola + navigator.locks si existe) y se releen dentro del candado,
 * así dos pestañas no se pisan las compras.
 */
import { BACKUP_PREFIX, LEGACY_KEYS, migrateLegacy } from './migrate';
import { newProfile, normalizeSave, SAVE_KEY, SAVE_SCHEMA, SAVE_VERSION, starBalance, type Profile, type SaveFile } from './schema';
import { catalogItem, fitsWorld, worldOf, type DollId } from './wardrobe';

export interface StorageBackend {
  readonly kind: string;
  /** false si los datos se pierden al cerrar (respaldo en memoria). */
  readonly persistent: boolean;
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export class MemoryBackend implements StorageBackend {
  readonly kind = 'memoria';
  readonly persistent = false;
  readonly data = new Map<string, string>();
  constructor(seed: Record<string, string> = {}) { for (const [k, v] of Object.entries(seed)) this.data.set(k, v); }
  async get(key: string) { return this.data.get(key) ?? null; }
  async set(key: string, value: string) { this.data.set(key, value); }
}

export class LocalStorageBackend implements StorageBackend {
  readonly kind = 'localStorage';
  private fallback: MemoryBackend | null = null;
  get persistent() { return this.fallback === null; }
  constructor(private ls: Storage | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined) {
    try { this.ls?.setItem('reino-estrellas/prueba', '1'); this.ls?.removeItem('reino-estrellas/prueba'); if (!this.ls) throw new Error('sin localStorage'); }
    catch { this.fallback = new MemoryBackend(); }
  }
  async get(key: string) {
    if (this.fallback) return this.fallback.get(key);
    try { return this.ls!.getItem(key); } catch { return null; }
  }
  async set(key: string, value: string) {
    if (this.fallback) return this.fallback.set(key, value);
    try { this.ls!.setItem(key, value); }
    catch {
      // Cuota llena o modo privado: se sigue en memoria y se avisa en la UI.
      this.fallback = new MemoryBackend();
      await this.fallback.set(key, value);
    }
  }
}

export type LockFn = <T>(fn: () => Promise<T>) => Promise<T>;

/** Candado en memoria (pruebas y navegadores sin navigator.locks). */
export function createMutex(): LockFn {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>) => {
    const run = tail.then(fn);
    tail = run.catch(() => undefined);
    return run;
  };
}

const navLock: LockFn | null = typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks
  ? (fn) => navigator.locks.request('reino-estrellas/guardado', fn) as Promise<never>
  : null;

export class GameStore {
  private save: SaveFile | null = null;
  private listeners = new Set<(s: SaveFile) => void>();
  private queue: Promise<unknown> = Promise.resolve();
  migrationNotes: string[] = [];

  constructor(readonly backend: StorageBackend, private lock: LockFn | null = navLock) {}

  get state(): SaveFile {
    if (!this.save) throw new Error('GameStore sin cargar');
    return this.save;
  }

  get profile(): Profile { return this.state.profiles[this.state.activeProfile]; }

  subscribe(fn: (s: SaveFile) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() { for (const l of this.listeners) l(this.state); }

  private async readFromBackend(): Promise<SaveFile | null> {
    const raw = await this.backend.get(SAVE_KEY);
    if (!raw) return null;
    try { return normalizeSave(JSON.parse(raw)); } catch { return null; }
  }

  async load(): Promise<SaveFile> {
    const existing = await this.readFromBackend();
    if (existing) { this.save = existing; this.emit(); return existing; }
    const raw = await this.backend.get(SAVE_KEY);
    if (raw) await this.backend.set(`${BACKUP_PREFIX}${SAVE_KEY}-ilegible-${Date.now()}`, raw);
    const legacy = {
      player: await this.backend.get(LEGACY_KEYS.player),
      progressV1: await this.backend.get(LEGACY_KEYS.progressV1),
      narration: await this.backend.get(LEGACY_KEYS.narration),
      recognizer: await this.backend.get(LEGACY_KEYS.recognizer),
    };
    const m = migrateLegacy(legacy);
    for (const [k, v] of Object.entries(m.backups)) await this.backend.set(k, v);
    this.migrationNotes = m.notes;
    this.save = m.save;
    await this.backend.set(SAVE_KEY, JSON.stringify(this.save));
    this.emit();
    return this.save;
  }

  /** Cambio atómico: relee lo guardado, aplica `fn` y escribe. */
  update(fn: (s: SaveFile) => SaveFile | void): Promise<SaveFile> {
    const run = async () => {
      const latest = (await this.readFromBackend()) ?? this.state;
      const draft = structuredClone(latest);
      const next = fn(draft) ?? draft;
      const valid = normalizeSave(next);
      if (!valid) throw new Error('El guardado resultante no es válido');
      await this.backend.set(SAVE_KEY, JSON.stringify(valid));
      this.save = valid;
      this.emit();
      return valid;
    };
    const job = this.queue.then(() => (this.lock ? this.lock(run) : run()));
    this.queue = job.catch(() => undefined);
    return job;
  }

  updateProfile(fn: (p: Profile) => Profile | void): Promise<SaveFile> {
    return this.update((s) => {
      const p = s.profiles[s.activeProfile];
      const next = fn(p) ?? p;
      s.profiles[s.activeProfile] = next;
    });
  }

  // ───────── Perfiles ─────────

  addProfile(name: string, doll: DollId): Promise<SaveFile> {
    return this.update((s) => {
      const p = newProfile(name.trim().slice(0, 24) || undefined, doll, true);
      s.profiles[p.id] = p;
      s.activeProfile = p.id;
    });
  }
  switchProfile(id: string): Promise<SaveFile> {
    return this.update((s) => { if (s.profiles[id]) s.activeProfile = id; });
  }
  removeProfile(id: string): Promise<SaveFile> {
    return this.update((s) => {
      if (Object.keys(s.profiles).length <= 1) return;
      delete s.profiles[id];
      if (s.activeProfile === id) s.activeProfile = Object.keys(s.profiles)[0];
    });
  }

  // ───────── Exportar / importar ─────────

  exportText(): string {
    const body = JSON.stringify(this.state);
    return JSON.stringify({ format: 'reino-estrellas-export', version: SAVE_VERSION, exportedAt: new Date().toISOString(), checksum: checksum(body), data: JSON.parse(body) }, null, 2);
  }

  /**
   * Trae el guardado de la versión anterior (clave loro-club/jugador/v2) copiado desde OTRA dirección web.
   * Se agrega como un perfil nuevo (no pisa nada) y se guarda una copia literal de lo pegado.
   */
  async importLegacyText(text: string): Promise<{ ok: true; notes: string[] } | { ok: false; error: string }> {
    let raw = text.trim();
    // Se acepta tanto el valor solo como un JSON entre comillas (lo que copia la consola del navegador).
    try { const v = JSON.parse(raw); if (typeof v === 'string') raw = v; } catch { return { ok: false, error: 'Lo pegado no es JSON.' }; }
    let obj: unknown;
    try { obj = JSON.parse(raw); } catch { return { ok: false, error: 'Lo pegado no es JSON.' }; }
    const o = obj as Record<string, unknown> | null;
    if (!o || typeof o !== 'object' || Array.isArray(o) || !('progress' in o || 'owned' in o || 'outfits' in o)) {
      return { ok: false, error: 'No parece el guardado de la versión anterior (falta progress/owned/outfits).' };
    }
    const m = migrateLegacy({ player: raw });
    const migrated = Object.values(m.save.profiles)[0];
    if (!m.migrated || !migrated) return { ok: false, error: 'No se pudo leer el guardado anterior.' };
    await this.backend.set(`${BACKUP_PREFIX}pegado-${Date.now()}`, raw);
    await this.update((s) => {
      const p = { ...migrated, id: newProfile().id, name: 'Versión anterior', createdAt: Date.now() };
      s.profiles[p.id] = p;
      s.activeProfile = p.id;
      s.migratedFrom = { source: 'loro-club/jugador/v2 (pegado)', at: Date.now(), notes: m.notes };
    });
    return { ok: true, notes: m.notes };
  }

  async importText(text: string): Promise<{ ok: true } | { ok: false; error: string }> {
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { return { ok: false, error: 'El archivo no es JSON.' }; }
    const env = parsed as { format?: string; checksum?: string; data?: unknown };
    if (env?.format !== 'reino-estrellas-export' || !env.data) return { ok: false, error: 'No es una exportación de Reino de Estrellas.' };
    if (env.checksum && env.checksum !== checksum(JSON.stringify(env.data))) return { ok: false, error: 'El archivo está dañado o fue modificado (no coincide la suma de control).' };
    const valid = normalizeSave(env.data);
    if (!valid || valid.schema !== SAVE_SCHEMA) return { ok: false, error: 'El contenido no tiene un formato válido.' };
    await this.backend.set(`${BACKUP_PREFIX}antes-de-importar-${Date.now()}`, JSON.stringify(this.state));
    await this.update(() => valid);
    return { ok: true };
  }
}

/** FNV-1a de 32 bits: detecta archivos dañados (no es seguridad). */
export function checksum(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// ───────── Tienda (funciones puras, idempotentes) ─────────

export type BuyResult = { ok: true; profile: Profile; alreadyOwned: boolean } | { ok: false; reason: 'desconocido' | 'sin-estrellas'; profile: Profile };

export function buyItem(profile: Profile, itemId: string, at = Date.now()): BuyResult {
  const item = catalogItem(itemId);
  if (!item) return { ok: false, reason: 'desconocido', profile };
  if (item.price === 0 || profile.owned[itemId]) return { ok: true, profile, alreadyOwned: true };
  if (starBalance(profile) < item.price) return { ok: false, reason: 'sin-estrellas', profile };
  const p = structuredClone(profile);
  p.owned[itemId] = { price: item.price, at };
  return { ok: true, profile: p, alreadyOwned: false };
}

export function equipItem(profile: Profile, doll: DollId, itemId: string): Profile {
  const item = catalogItem(itemId);
  if (!item || (item.price > 0 && !profile.owned[itemId])) return profile;
  if (!fitsWorld(item, worldOf(doll))) return profile;
  const p = structuredClone(profile);
  p.outfits[doll][item.slot] = itemId;
  return p;
}
