/**
 * Máquina de estados explícita de una partida hablada (pura: estado + evento → estado + efectos).
 * El controlador (controller.ts) ejecuta los efectos con APIs reales o dobles de prueba.
 *
 * Garantías:
 *  - Solo se escucha en `ready`/`capturing`. Narración, procesamiento, pausa y error desarman la captura.
 *  - `ready` exige micrófono abierto + audio recibido + motor listo; antes se muestra «Preparando…».
 *  - Cada intento lleva sessionId:questionId:attemptId; un resultado con IDs viejos se descarta.
 *  - Lo que se dice mientras se procesa no se pierde: queda UN segmento en espera y se procesa si
 *    el resultado anterior no fue correcto.
 */
export type Phase =
  | 'idle' | 'requesting-permission' | 'loading-model' | 'warming-up' | 'narrating' | 'ready' | 'capturing'
  | 'processing' | 'feedback' | 'paused' | 'error' | 'completed';

export interface SessionCtx {
  phase: Phase;
  sessionId: string;
  questionId: string | null;
  attemptSeq: number;
  attemptId: string | null;
  micOpen: boolean;
  audioFlowing: boolean;
  engineReady: boolean;
  /** Hay un segmento capturado durante el procesamiento esperando turno. */
  queued: boolean;
  /** La tarjeta se muestra cuando ya se escucha (protección del primer turno). */
  revealed: boolean;
  /** Modo escrito: no se abre el micrófono. */
  typedOnly: boolean;
  /** Consigna de la pregunta actual y si ya se dijo. */
  narration: string | null;
  narrated: boolean;
  error?: { code: string; recoverable: boolean };
  pausedFrom?: Phase;
}

export type SessionEvent =
  | { type: 'START'; typedOnly?: boolean }
  | { type: 'MIC_GRANTED' }
  | { type: 'MIC_DENIED'; code: string }
  | { type: 'ENGINE_READY' }
  | { type: 'ENGINE_FAILED'; code: string }
  | { type: 'AUDIO_FLOWING' }
  | { type: 'QUESTION'; questionId: string; narration: string | null }
  | { type: 'NARRATION_DONE' }
  | { type: 'SPEECH_START' }
  | { type: 'SEGMENT' }
  | { type: 'SEGMENT_DISCARDED' }
  | { type: 'RESULT'; sessionId: string; questionId: string; attemptId: string }
  | { type: 'TYPED' }
  | { type: 'FEEDBACK_DONE'; next: 'retry' | 'wait-question' | 'finish'; retryNarration?: string | null }
  | { type: 'TECH_ERROR'; code: string; recoverable?: boolean }
  | { type: 'RETRY' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'STOP' };

export type Effect =
  | { type: 'open-mic' }
  | { type: 'prepare-engine' }
  | { type: 'speak'; text: string }
  | { type: 'cancel-speech' }
  | { type: 'arm' }
  | { type: 'disarm' }
  | { type: 'transcribe'; attemptId: string; queued: boolean }
  | { type: 'drop-queued' }
  | { type: 'abort-transcription' }
  | { type: 'release-mic' }
  | { type: 'release-all' };

export function initialCtx(sessionId: string): SessionCtx {
  return {
    phase: 'idle', sessionId, questionId: null, attemptSeq: 0, attemptId: null, micOpen: false, audioFlowing: false,
    engineReady: false, queued: false, revealed: false, typedOnly: false, narration: null, narrated: false,
  };
}

const LISTENING: Phase[] = ['ready', 'capturing'];

function canListen(c: SessionCtx): boolean {
  return c.typedOnly || (c.micOpen && c.audioFlowing && c.engineReady);
}

/** Después de la narración (o sin ella): escuchar si todo está listo; si no, esperar. */
function toListenOrWait(c: SessionCtx, fx: Effect[]): SessionCtx {
  if (!c.questionId) return { ...c, phase: canListen(c) ? 'ready' : 'warming-up' };
  if (canListen(c)) {
    if (!c.typedOnly) fx.push({ type: 'arm' });
    return { ...c, phase: 'ready', revealed: true };
  }
  return { ...c, phase: c.micOpen ? (c.engineReady ? 'warming-up' : 'loading-model') : 'requesting-permission' };
}

export function transition(c: SessionCtx, e: SessionEvent): { ctx: SessionCtx; effects: Effect[] } {
  const fx: Effect[] = [];
  if (c.phase === 'completed') return { ctx: c, effects: [] };

  switch (e.type) {
    case 'START': {
      if (c.phase !== 'idle' && c.phase !== 'error') break;
      if (e.typedOnly) return { ctx: maybeReady({ ...c, typedOnly: true, error: undefined }, fx), effects: fx };
      fx.push({ type: 'open-mic' }, { type: 'prepare-engine' });
      return { ctx: { ...c, typedOnly: false, error: undefined, phase: 'requesting-permission' }, effects: fx };
    }
    case 'MIC_GRANTED': {
      const n = { ...c, micOpen: true };
      if (c.phase === 'requesting-permission') return { ctx: { ...n, phase: n.engineReady ? 'warming-up' : 'loading-model' }, effects: fx };
      return { ctx: n, effects: fx };
    }
    case 'MIC_DENIED':
      fx.push({ type: 'release-all' });
      return { ctx: { ...c, micOpen: false, phase: 'error', error: { code: e.code, recoverable: true } }, effects: fx };
    case 'ENGINE_READY': {
      const n = { ...c, engineReady: true };
      if (c.phase === 'loading-model' || c.phase === 'warming-up') return { ctx: maybeReady(n, fx), effects: fx };
      return { ctx: n, effects: fx };
    }
    case 'ENGINE_FAILED':
      // Sin motor no se escucha: se suelta el micrófono (se apaga el indicador) y «Reintentar» lo vuelve a abrir.
      fx.push({ type: 'disarm' }, { type: 'release-mic' });
      return { ctx: { ...c, engineReady: false, micOpen: false, audioFlowing: false, phase: 'error', error: { code: e.code, recoverable: true } }, effects: fx };
    case 'AUDIO_FLOWING': {
      const n = { ...c, audioFlowing: true };
      if (c.phase === 'warming-up' || c.phase === 'loading-model') return { ctx: maybeReady(n, fx), effects: fx };
      return { ctx: n, effects: fx };
    }
    case 'QUESTION': {
      const n: SessionCtx = { ...c, questionId: e.questionId, attemptSeq: 0, attemptId: null, revealed: false, queued: false, narration: e.narration, narrated: false };
      if (c.phase === 'paused' || c.phase === 'error') return { ctx: n, effects: [{ type: 'drop-queued' }] };
      fx.push({ type: 'disarm' }, { type: 'drop-queued' });
      // Antes de estar listos (permiso, modelo, primer audio) la consigna espera: se dice cuando se pueda escuchar después.
      if (['idle', 'requesting-permission', 'loading-model'].includes(c.phase)) return { ctx: n, effects: fx };
      if (c.phase === 'warming-up' && !canListen(n)) return { ctx: n, effects: fx };
      return { ctx: maybeReady(n, fx), effects: fx };
    }
    case 'NARRATION_DONE':
      if (c.phase !== 'narrating') break;
      return { ctx: toListenOrWait(c, fx), effects: fx };
    case 'SPEECH_START':
      if (c.phase !== 'ready') break;
      return { ctx: { ...c, phase: 'capturing' }, effects: fx };
    case 'SEGMENT': {
      if (LISTENING.includes(c.phase)) {
        const seq = c.attemptSeq + 1;
        const attemptId = `${c.sessionId}:${c.questionId}:${seq}`;
        fx.push({ type: 'transcribe', attemptId, queued: false });
        // La captura sigue armada para guardar una respuesta en espera, pero la UI muestra «Pensando…».
        return { ctx: { ...c, phase: 'processing', attemptSeq: seq, attemptId }, effects: fx };
      }
      if (c.phase === 'processing') return { ctx: { ...c, queued: true }, effects: fx };
      break;
    }
    case 'SEGMENT_DISCARDED':
      if (c.phase === 'capturing') return { ctx: { ...c, phase: 'ready' }, effects: fx };
      break;
    case 'TYPED': {
      if (!c.questionId || c.phase === 'processing' || c.phase === 'feedback') break;
      const seq = c.attemptSeq + 1;
      fx.push({ type: 'disarm' }, { type: 'cancel-speech' });
      return { ctx: { ...c, phase: 'processing', attemptSeq: seq, attemptId: `${c.sessionId}:${c.questionId}:${seq}`, revealed: true }, effects: fx };
    }
    case 'RESULT': {
      if (e.sessionId !== c.sessionId || e.questionId !== c.questionId || e.attemptId !== c.attemptId || c.phase !== 'processing') {
        return { ctx: c, effects: [] }; // resultado tardío o de otra pregunta: se descarta
      }
      fx.push({ type: 'disarm' });
      return { ctx: { ...c, phase: 'feedback' }, effects: fx };
    }
    case 'FEEDBACK_DONE': {
      if (c.phase !== 'feedback') break;
      if (e.next === 'finish') { fx.push({ type: 'release-all' }); return { ctx: { ...c, phase: 'completed' }, effects: fx }; }
      if (e.next === 'wait-question') { fx.push({ type: 'drop-queued' }); return { ctx: { ...c, phase: 'warming-up', queued: false }, effects: fx }; }
      if (c.queued) {
        const seq = c.attemptSeq + 1;
        const attemptId = `${c.sessionId}:${c.questionId}:${seq}`;
        fx.push({ type: 'transcribe', attemptId, queued: true });
        return { ctx: { ...c, phase: 'processing', queued: false, attemptSeq: seq, attemptId }, effects: fx };
      }
      if (e.retryNarration) { fx.push({ type: 'speak', text: e.retryNarration }); return { ctx: { ...c, phase: 'narrating' }, effects: fx }; }
      return { ctx: toListenOrWait(c, fx), effects: fx };
    }
    case 'TECH_ERROR':
      fx.push({ type: 'disarm' }, { type: 'abort-transcription' });
      return { ctx: { ...c, phase: 'error', error: { code: e.code, recoverable: e.recoverable ?? true }, attemptId: null }, effects: fx };
    case 'RETRY':
      if (c.phase !== 'error') break;
      if (!c.micOpen && !c.typedOnly) { fx.push({ type: 'open-mic' }); if (!c.engineReady) fx.push({ type: 'prepare-engine' }); return { ctx: { ...c, error: undefined, phase: 'requesting-permission' }, effects: fx }; }
      if (!c.engineReady && !c.typedOnly) { fx.push({ type: 'prepare-engine' }); return { ctx: { ...c, error: undefined, phase: 'loading-model' }, effects: fx }; }
      return { ctx: maybeReady({ ...c, error: undefined }, fx), effects: fx };
    case 'PAUSE':
      if (c.phase === 'paused' || c.phase === 'idle') break;
      fx.push({ type: 'cancel-speech' }, { type: 'disarm' }, { type: 'abort-transcription' }, { type: 'drop-queued' }, { type: 'release-mic' });
      return { ctx: { ...c, phase: 'paused', pausedFrom: c.phase, micOpen: false, audioFlowing: false, attemptId: null, queued: false, narrated: false, revealed: false }, effects: fx };
    case 'RESUME':
      if (c.phase !== 'paused') break;
      if (c.typedOnly) return { ctx: maybeReady({ ...c, pausedFrom: undefined }, fx), effects: fx };
      fx.push({ type: 'open-mic' });
      return { ctx: { ...c, phase: 'requesting-permission', pausedFrom: undefined, revealed: false }, effects: fx };
    case 'STOP':
      fx.push({ type: 'cancel-speech' }, { type: 'disarm' }, { type: 'abort-transcription' }, { type: 'release-all' });
      return { ctx: { ...c, phase: 'completed', micOpen: false, audioFlowing: false, attemptId: null }, effects: fx };
  }
  return { ctx: c, effects: [] };
}

/** Todo listo → primero la consigna (si falta decirla), después escuchar. */
function maybeReady(c: SessionCtx, fx: Effect[]): SessionCtx {
  if (!canListen(c)) return { ...c, phase: c.typedOnly ? 'ready' : c.micOpen ? (c.engineReady ? 'warming-up' : 'loading-model') : 'requesting-permission' };
  if (!c.questionId) return { ...c, phase: 'warming-up' };
  if (c.narration && !c.narrated) {
    fx.push({ type: 'disarm' }, { type: 'speak', text: c.narration });
    return { ...c, phase: 'narrating', narrated: true };
  }
  return toListenOrWait(c, fx);
}

export const PHASE_LABEL: Record<Phase, string> = {
  idle: 'Tocá «Empezar» para activar el micrófono',
  'requesting-permission': 'Pidiendo permiso para el micrófono…',
  'loading-model': 'Preparando el reconocimiento de voz…',
  'warming-up': 'Preparando el micrófono…',
  narrating: 'Escuchá…',
  ready: 'Te escucho',
  capturing: 'Te escucho…',
  processing: 'Pensando…',
  feedback: 'Resultado',
  paused: 'En pausa',
  error: 'Algo no funcionó',
  completed: '¡Terminamos!',
};
