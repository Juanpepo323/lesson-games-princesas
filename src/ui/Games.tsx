import { useState } from 'react';
import type { GameId } from '../core/types';
import type { Lang } from '../core/normalize';
import { GAME_TITLES, STAGES } from '../content';
import { currentStage, isUnlocked, MASTERY_DISTINCT, stageStatus } from '../progress/engine';
import { useApp } from './AppContext';
import { Modal, StorageWarning, TopBar } from './common';

const LANG_LABEL: Record<Lang, { name: string; flag: string; hint: string }> = {
  es: { name: 'Castellano', flag: '🧉', hint: 'es-AR' },
  en: { name: 'English', flag: '🗽', hint: 'en-US' },
};

export function Games({ go }: { go: (p: string) => void }) {
  const [picking, setPicking] = useState<GameId | null>(null);
  const { profile } = useApp();
  return (
    <main className="screen">
      <TopBar title="Elegí un juego" back={() => go('inicio')} />
      <StorageWarning />
      <div className="game-grid">
        {(Object.keys(GAME_TITLES) as GameId[]).map((g) => {
          const t = GAME_TITLES[g];
          const done = (['es', 'en'] as Lang[]).map((l) => STAGES[g].filter((s) => stageStatus(profile, g, l, s.stage).completed).length);
          return (
            <button key={g} className={`game-card game-${g}`} onClick={() => setPicking(g)}>
              <span className="game-icon" aria-hidden="true">{t.icon}</span>
              <span className="game-title">{t.title}</span>
              <span className="game-sub">{t.subtitle}</span>
              <span className="game-progress">ES {done[0]}/8 · EN {done[1]}/8 etapas</span>
            </button>
          );
        })}
      </div>
      {picking && (
        <Modal label="Elegí el idioma" onClose={() => setPicking(null)}>
          <h2>¿En qué idioma jugamos?</h2>
          <p className="muted">{GAME_TITLES[picking].title}: la consigna, la voz y las respuestas usan el idioma elegido.</p>
          <div className="lang-pick">
            {(['es', 'en'] as Lang[]).map((l) => (
              <button key={l} className="btn lang" onClick={() => go(`juego/${picking}/${l}`)}>
                <span className="flag" aria-hidden="true">{LANG_LABEL[l].flag}</span>
                <span>{LANG_LABEL[l].name}</span>
                <small>{LANG_LABEL[l].hint}</small>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </main>
  );
}

export function StageMap({ game, lang, go }: { game: GameId; lang: Lang; go: (p: string) => void }) {
  const { profile } = useApp();
  const cur = currentStage(profile, game, lang);
  return (
    <main className="screen">
      <TopBar title={`${GAME_TITLES[game].title} · ${lang === 'es' ? 'Castellano' : 'English'}`} back={() => go('juegos')} />
      <p className="map-intro">Cada etapa se domina resolviendo sin ayuda al menos {MASTERY_DISTINCT} tarjetas distintas. Podés volver a cualquier etapa abierta para repasar.</p>
      <ol className="stage-path">
        {STAGES[game].map((s) => {
          const st = stageStatus(profile, game, lang, s.stage);
          const open = isUnlocked(profile, game, lang, s.stage);
          const pct = Math.min(1, st.distinctUnaided / MASTERY_DISTINCT);
          return (
            <li key={s.stage} className={`stage ${st.completed ? 'done' : ''} ${open ? 'open' : 'locked'} ${s.stage === cur ? 'current' : ''}`}>
              <button disabled={!open} onClick={() => go(`jugar/${game}/${lang}/${s.stage}/${Date.now().toString(36)}`)} aria-label={`Etapa ${s.stage}: ${s.title[lang]}${open ? '' : ' (bloqueada)'}`}>
                <span className="stage-num">{st.completed ? '★' : open ? s.stage : '🔒'}</span>
                <span className="stage-body">
                  <span className="stage-title">{s.title[lang]}</span>
                  <span className="stage-desc">{s.description}</span>
                  {open && (
                    <span className="stage-bar" aria-hidden="true"><span style={{ width: `${pct * 100}%` }} /></span>
                  )}
                  {open && <span className="stage-meta">{st.distinctUnaided}/{MASTERY_DISTINCT} tarjetas · {st.recentCount ? `${Math.round(st.recentAccuracy * 100)} % reciente` : 'sin intentos'}{st.completed ? ' · dominada (repaso)' : ''}</span>}
                  {!open && <span className="stage-meta">Se abre al dominar: {s.prerequisites.map((p) => STAGES[game][p - 1].title[lang]).join(' y ')}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
