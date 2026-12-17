import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameId } from '../core/types';
import type { Lang } from '../core/normalize';
import { GAME_TITLES, STAGES } from '../content';
import { reasonHint, UI_TEXT } from '../content/spoken';
import { GameSession, segmenterFor, type GameView } from '../game/session';
import { finishSession, planSession, recordAttempt, type AttemptOutcome } from '../progress/engine';
import { BrowserAudioInput } from '../voice/capture-browser';
import { SessionController, type ControllerSnapshot } from '../voice/controller';
import { BrowserNarrator } from '../voice/narrator';
import { engineLabel, fallbackEngine, resolveEngine } from '../voice/registry';
import { PHASE_LABEL } from '../voice/session-machine';
import { EnergyVAD } from '../voice/vad';
import { WHISPER_MODELS } from '../voice/whisper-models';
import { useApp } from './AppContext';
import { CardFace } from './Visuals';
import { TopBar } from './common';

const VERDICT_WORD: Record<string, string> = {
  correct: 'correcta', incorrect: 'no coincide', unclear: 'no se entendió', 'no-speech': 'no hubo voz', technical: 'fallo técnico',
};

const ERROR_TEXT: Record<string, string> = {
  'permission-denied': 'El navegador no dio permiso para usar el micrófono. Un adulto puede habilitarlo en la configuración del sitio (ícono del candado) y volver a intentar.',
  'no-microphone': 'No se encontró un micrófono.',
  'insecure-context': 'El micrófono solo funciona en una dirección segura (https) o en localhost.',
  'model-load-failed': 'No se pudo descargar o abrir el modelo de reconocimiento.',
  'model-timeout': 'El modelo de reconocimiento tardó demasiado en prepararse.',
  'not-configured': 'El servidor de reconocimiento no tiene un proveedor configurado.',
  network: 'No hay conexión con el servicio de reconocimiento.',
  unsupported: 'Este navegador no tiene reconocimiento de voz.',
  'audio-capture': 'No se pudo abrir el micrófono (puede estar en uso por otra aplicación).',
  'transcription-timeout': 'El reconocimiento tardó demasiado.',
  'transcription-failed': 'El reconocimiento falló.',
  'rate-limited': 'Demasiados pedidos seguidos al servicio de reconocimiento. Esperá un momento.',
};

export function Play({ game, lang, stage, go }: { game: GameId; lang: Lang; stage: number; go: (p: string) => void }) {
  const { store, profile, settings, setSettings } = useApp();
  const narrator = useMemo(() => { const n = new BrowserNarrator(); n.muted = !settings.narration; return n; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const narrationRef = useRef(settings.narration);
  const [muted, setMuted] = useState(!settings.narration);
  const engine = useMemo(() => resolveEngine(settings.engine, settings.model), []); // eslint-disable-line react-hooks/exhaustive-deps

  const { controller, session } = useMemo(() => {
    const plan = planSession(profile, game, lang, stage, settings.sessionLength);
    const controller = new SessionController(
      { input: new BrowserAudioInput(), vad: new EnergyVAD(), engine, narrator, micProfile: settings.micProfile },
      segmenterFor(plan.items[0]),
    );
    const session = new GameSession(game, lang, plan.items, {
      controller,
      narrationOn: () => narrationRef.current,
      persist: async (rec) => {
        let out: AttemptOutcome = { profile, starsAwarded: 0, stageCompleted: false, duplicate: true };
        await store.updateProfile((p) => { out = recordAttempt(p, rec); return out.profile; });
        return out;
      },
      onFinish: async () => { await store.updateProfile((p) => finishSession(p, game, lang)); },
    });
    return { controller, session };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [snap, setSnap] = useState<ControllerSnapshot>(controller.snapshot());
  const [view, setView] = useState<GameView>(session.view);
  const [started, setStarted] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [hints, setHints] = useState<string[]>([]);
  const [showHeard, setShowHeard] = useState(false);

  useEffect(() => {
    const off1 = controller.onChange(setSnap);
    const off2 = session.subscribe((v) => setView(v));
    const onVis = () => { if (document.hidden) controller.pause(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { off1(); off2(); document.removeEventListener('visibilitychange', onVis); session.stop(); narrator.cancel(); };
  }, [controller, session, narrator]);

  useEffect(() => { setHints([]); setTyped(''); }, [view.index]);

  const phase = snap.ctx.phase;
  const listening = (phase === 'ready' || phase === 'capturing') && (engine.kind === 'segment' || snap.engineListening || snap.ctx.typedOnly);
  const stageDef = STAGES[game][stage - 1];
  const t = UI_TEXT[lang];

  const toggleMute = () => {
    const m = !muted; setMuted(m); narrator.muted = m; narrationRef.current = !m;
    if (m) narrator.cancel();
    void setSettings({ narration: !m });
  };

  const begin = (typedOnly: boolean) => { setStarted(true); if (typedOnly) setTyping(true); session.start(typedOnly); };

  if (view.finished) {
    return (
      <main className="screen">
        <TopBar title={GAME_TITLES[game].title} back={() => go(`juego/${game}/${lang}`)} />
        <section className="summary">
          <h2>{t.sessionEnd}</h2>
          <p className="big-stars">⭐ +{view.starsThisSession}</p>
          <p>{view.correctThisSession} de {view.total} tarjetas resueltas.</p>
          {view.stageCompleted && <p className="celebrate">{t.stageDone} Se abrió una etapa nueva en el mapa.</p>}
          <div className="row">
            <button className="btn primary" onClick={() => go(`jugar/${game}/${lang}/${stage}/${Date.now().toString(36)}`)}>Otra sesión</button>
            <button className="btn" onClick={() => go(`juego/${game}/${lang}`)}>Mapa</button>
            <button className="btn ghost" onClick={() => go('vestidor')}>Vestidor</button>
          </div>
        </section>
      </main>
    );
  }

  const fb = view.feedback && phase === 'feedback' ? view.feedback : null;
  const reason = view.last ? reasonHint(view.last.reason, lang) : null;
  const meterPct = Math.max(0, Math.min(100, ((snap.level.db + 70) / 60) * 100));

  return (
    <main className={`screen play play-${game}`}>
      <TopBar
        title={`${stageDef.title[lang]} · ${view.index + 1}/${view.total}`}
        back={() => go(`juego/${game}/${lang}`)}
        right={<button className="icon-btn" onClick={toggleMute} aria-pressed={muted} aria-label={muted ? 'Activar la voz del juego' : 'Silenciar la voz del juego'}>{muted ? '🔇' : '🔊'}</button>}
      />

      <div className={`status status-${phase} ${listening ? 'listening' : ''}`} role="status" aria-live="polite">
        <span className="dot" aria-hidden="true" />
        <span className="status-text">
          {phase === 'loading-model' && snap.modelProgress !== null ? `Descargando el reconocimiento de voz… ${Math.round(snap.modelProgress * 100)} %`
            : listening ? (snap.ctx.typedOnly ? 'Escribí tu respuesta' : phase === 'capturing' ? `${t.listen}…` : t.listen)
            : phase === 'ready' ? 'Preparando el micrófono…' : PHASE_LABEL[phase]}
        </span>
        {settings.showMeter && !snap.ctx.typedOnly && engine.kind === 'segment' && started && (
          <span className="meter" aria-hidden="true"><span style={{ width: `${meterPct}%` }} /></span>
        )}
      </div>
      {started && listening && snap.level.clipping && <div className="banner soft">Se escucha muy fuerte: alejá un poquito el teléfono.</div>}
      {started && listening && snap.level.tooQuiet && !snap.level.clipping && <div className="banner soft">Se escucha bajito: acercate un poco al micrófono.</div>}
      {view.unclearStreak >= 3 && <div className="banner soft">Varias veces no se entendió. Probá más cerca del micrófono, en un lugar sin ruido, o tocá «Escribir».</div>}

      <section className={`card ${snap.ctx.revealed ? 'revealed' : 'hidden'} ${fb ? `fb-${fb.verdict}` : ''}`} aria-live="polite">
        {snap.ctx.revealed ? <CardFace display={view.item.display} /> : <div className="card-back" aria-label="La tarjeta aparece cuando el juego ya te escucha">✦</div>}
        {fb && (
          <div className={`feedback v-${fb.verdict}`}>
            <span className="fb-icon" aria-hidden="true">{fb.verdict === 'correct' ? '★' : fb.verdict === 'incorrect' ? '↺' : '?'}</span>
            <span>{fb.text}</span>
          </div>
        )}
        {view.solved && <div className="answer-label">{view.item.answerLabel}</div>}
      </section>

      {!started && (
        <div className="start-overlay">
          <p>Cuando toques «Empezar», el juego te pide usar el micrófono. La tarjeta aparece cuando ya te está escuchando.</p>
          <p className="muted small">Reconocimiento: {engineLabel(engine)}{engine.id.startsWith('local:') ? ` (${WHISPER_MODELS[settings.engine === 'local' ? settings.model : 'whisper-base'].label}; la primera vez se descarga, después queda en el navegador)` : engine.where === 'servicio' ? ' (el audio puede enviarse a un servicio)' : ''}.</p>
          <button className="btn primary big" onClick={() => begin(false)}>Empezar</button>
          <button className="btn ghost" onClick={() => begin(true)}>Jugar escribiendo</button>
        </div>
      )}

      {phase === 'error' && (
        <div className="banner error" role="alert">
          <p>{ERROR_TEXT[snap.ctx.error?.code ?? ''] ?? `Algo no funcionó (${snap.ctx.error?.code}).`}</p>
          <div className="row">
            <button className="btn" onClick={() => controller.retry()}>Reintentar</button>
            {engine.kind === 'segment' && fallbackEngine() && (
              <button className="btn" onClick={() => { void setSettings({ engine: 'browser' }).then(() => go(`jugar/${game}/${lang}/${stage}/${Date.now().toString(36)}`)); }}>Usar el reconocimiento del navegador</button>
            )}
            {engine.kind === 'streaming' && (
              <button className="btn" onClick={() => { void setSettings({ engine: 'local' }).then(() => go(`jugar/${game}/${lang}/${stage}/${Date.now().toString(36)}`)); }}>Reconocer en el dispositivo</button>
            )}
            <button className="btn" onClick={() => { setTyping(true); session.start(true); }}>Responder escribiendo</button>
          </div>
        </div>
      )}
      {phase === 'paused' && (
        <div className="banner">
          <p>Juego en pausa. El micrófono está apagado.</p>
          <button className="btn primary" onClick={() => controller.resume()}>Seguir</button>
        </div>
      )}

      {started && (
        <section className="controls" aria-label="Controles">
          {phase === 'capturing' && !snap.ctx.typedOnly && (
            <>
              <button className="btn primary" onClick={() => controller.finishSpeaking()}>Ya terminé</button>
              <button className="btn" onClick={() => controller.restartCapture()}>Empezar de nuevo</button>
            </>
          )}
          <button className="btn" onClick={() => session.repeatPrompt()} disabled={phase === 'processing' || view.solved}>🔁 Repetir consigna</button>
          {game === 'reading' && <button className="btn" onClick={() => session.example()} disabled={view.solved || phase === 'processing'} title="Es una ayuda: queda registrada">🗣️ Escuchar cómo se lee</button>}
          <button className={`btn ${view.attemptsOnItem >= 2 ? 'glow' : ''}`} disabled={view.hintsShown >= view.item.hints.length || view.solved} onClick={() => { const h = session.hint(); if (h) setHints((x) => [...x, h]); }}>💡 Pista</button>
          <button className="btn" onClick={() => setTyping((x) => !x)}>✍️ Escribir</button>
          <button className={`btn ghost ${view.attemptsOnItem >= 4 ? 'glow' : ''}`} onClick={() => session.skip()} disabled={phase === 'processing'}>⏭ Saltar</button>
        </section>
      )}

      {hints.length > 0 && <ul className="hints">{hints.map((h, i) => <li key={i}>💡 {h}</li>)}</ul>}
      {view.last && reason && !view.solved && <p className="reason">{reason}</p>}

      {typing && started && (
        <form className="typed" onSubmit={(e) => { e.preventDefault(); session.typed(typed); setTyped(''); }}>
          <label htmlFor="typed-answer">Tu respuesta</label>
          <input id="typed-answer" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} inputMode={game === 'math' ? 'numeric' : 'text'} lang={lang} />
          <button className="btn primary" type="submit" disabled={!typed.trim() || phase === 'processing'}>Responder</button>
        </form>
      )}

      {view.last && (
        <details className="heard" open={showHeard} onToggle={(e) => setShowHeard((e.target as HTMLDetailsElement).open)}>
          <summary>Qué escuchó el juego</summary>
          <p>«{view.last.heard || '—'}» · {VERDICT_WORD[view.last.verdict]}</p>
          {view.last.similarity !== undefined && (
            <p className="muted small">Parecido de letras con la respuesta esperada: {Math.round(view.last.similarity * 100)} % (se acepta desde 70 %). Compara el TEXTO transcripto; no mide la pronunciación.</p>
          )}
          {view.last.phrase && (view.last.phrase.omitted.length > 0 || view.last.phrase.substituted.length > 0) && (
            <p className="muted small">
              {view.last.phrase.omitted.length > 0 && <>Faltó: {view.last.phrase.omitted.join(', ')}. </>}
              {view.last.phrase.substituted.length > 0 && <>Cambiado: {view.last.phrase.substituted.map((s) => `${s.expected}→${s.heard}`).join(', ')}.</>}
            </p>
          )}
          <p className="muted small">Motor: {view.last.engine}{view.last.transcriptionMs ? ` · ${Math.round(view.last.transcriptionMs)} ms` : ''} · {snap.where === 'dispositivo' ? 'reconocido en este dispositivo' : 'reconocido mediante un servicio'}</p>
        </details>
      )}
    </main>
  );
}
