import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { GameStore, LocalStorageBackend } from '../state/store';
import type { Profile, SaveFile, Settings } from '../state/schema';

interface AppCtx {
  store: GameStore;
  save: SaveFile;
  profile: Profile;
  settings: Settings;
  persistent: boolean;
  setSettings: (patch: Partial<Settings>) => Promise<void>;
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => new GameStore(new LocalStorageBackend()), []);
  const [save, setSave] = useState<SaveFile | null>(null);
  useEffect(() => {
    const off = store.subscribe(setSave);
    store.load().catch((e) => console.error('No se pudo cargar el guardado', e));
    return () => { off(); };
  }, [store]);
  if (!save) return <div className="loading">Cargando el reino…</div>;
  const value: AppCtx = {
    store, save, profile: save.profiles[save.activeProfile], settings: save.settings, persistent: store.backend.persistent,
    setSettings: async (patch) => { await store.update((s) => { s.settings = { ...s.settings, ...patch }; }); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp fuera de AppProvider');
  return c;
}

export function useHashRoute(): [string[], (path: string) => void] {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'inicio').split('/');
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => setParts(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [parts, (path: string) => { location.hash = `#/${path}`; }];
}
