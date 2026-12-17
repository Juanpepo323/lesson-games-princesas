/**
 * SessionController: ejecuta la máquina de estados con dependencias inyectadas
 * (captura, VAD, motor, narración). En el navegador usa las implementaciones reales;
 * en las pruebas, dobles deterministas.
 */
import { LOCALE, type Lang } from '../core/normalize';
import type { MicProfile } from '../state/schema';
import { normalizeGain, peak, toDb } from './dsp';
import { FRAME, FRAME_MS, Segmenter, type FrameVAD, type SegmenterConfig } from './vad';
import { initialCtx, transition, type Effect, type SessionCtx, type SessionEvent } from './session-machine';
import type { AttemptResult, AudioSegment, TechnicalCode, VoiceEngine, VoiceOutcome } from './types';

/** Tramas (20 ms) de audio real antes de poder escuchar: 300 ms para estimar el ruido del ambiente. */
export const WARMUP_FRAMES = 15;
/** Espera máxima a que el navegador entregue el resultado tras «Ya terminé». */
export const FINISH_TIMEOUT_MS = 2500;

export interface AudioInput {
  /** Abre el micrófono. Lanza un error con `code` TechnicalCode. Devuelve los ajustes efectivos. */
  open(profile: MicProfile, onFrame: (frame16k: Float32Array) => void): Promise<{ settings: Record<string, unknown> }>;
  close(): void;
}

export interface NarratorLike {
  speak(text: string, lang: Lang): Promise<void>;
  cancel(): void;
}

export interface ControllerDeps {
  input: AudioInput;
  vad: FrameVAD;
  engine: VoiceEngine;
  narrator: NarratorLike;
  micProfile: MicProfile;
  now?: () => number;
  /** Tiempo máximo de transcripción (ms). */
  transcribeTimeoutMs?: number;
  /** Tiempo máximo de preparación del motor (ms). */
  prepareTimeoutMs?: number;
}

export interface LevelInfo { db: number; floorDb: number; clipping: boolean; tooQuiet: boolean }

export interface ControllerSnapshot {
  ctx: SessionCtx;
  level: LevelInfo;
  /** El motor de navegador ya está escuchando de verdad (solo motor streaming). */
  engineListening: boolean;
  modelProgress: number | null;
  settings: Record<string, unknown> | null;
  where: 'dispositivo' | 'servicio';
  engineId: string;
}

export type ControllerListener = (snap: ControllerSnapshot) => void;
export type ResultListener = (r: AttemptResult) => void;

const errCode = (e: unknown): TechnicalCode => {
  const c = (e as { code?: string })?.code;
  return (c as TechnicalCode) ?? 'audio-capture';
};

export class SessionController {
  private ctx: SessionCtx;
  private lang: Lang = 'es';
  private segmenter: Segmenter;
  private current: AudioSegment | null = null;
  private queuedSeg: AudioSegment | null = null;
  private streamingOutcome: VoiceOutcome | null = null;
  private abort: AbortController | null = null;
  private frameChain: Promise<void> = Promise.resolve();
  private framesSeen = 0;
  private nonZeroFrames = 0;
  private level: LevelInfo = { db: -100, floorDb: -100, clipping: false, tooQuiet: false };
  private clipFrames = 0;
  private loudFramesInSeg = 0;
  private speechStartAt = 0;
  private engineListening = false;
  private modelProgress: number | null = null;
  private settings: Record<string, unknown> | null = null;
  private transcribedOnce = false;
  private streamingRestarts = 0;
  private finishRequested = false;
  private finishTimer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<ControllerListener>();
  private resultListeners = new Set<ResultListener>();
  private narrationToken = 0;
  private lastNarrationEnd = -Infinity;
  private readonly now: () => number;
  /** Registro de eventos para diagnóstico y pruebas (sin audio). */
  readonly log: string[] = [];

  constructor(private deps: ControllerDeps, segmenterCfg: SegmenterConfig, sessionId = `s${Date.now().toString(36)}`) {
    this.ctx = initialCtx(sessionId);
    this.segmenter = new Segmenter(segmenterCfg);
    this.segmenter.disarm();
    this.now = deps.now ?? (() => performance.now());
  }

  get state(): SessionCtx { return this.ctx; }
  get engine(): VoiceEngine { return this.deps.engine; }

  snapshot(): ControllerSnapshot {
    return {
      ctx: this.ctx, level: this.level, engineListening: this.engineListening, modelProgress: this.modelProgress,
      settings: this.settings, where: this.deps.engine.where, engineId: this.deps.engine.id,
    };
  }

  onChange(fn: ControllerListener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onResult(fn: ResultListener) { this.resultListeners.add(fn); return () => this.resultListeners.delete(fn); }

  private emit() { const s = this.snapshot(); for (const l of this.listeners) l(s); }

  dispatch(e: SessionEvent) {
    const { ctx, effects } = transition(this.ctx, e);
    if (ctx !== this.ctx) this.log.push(`${e.type}: ${this.ctx.phase} → ${ctx.phase}`);
    this.ctx = ctx;
    for (const f of effects) this.run(f);
    this.emit();
  }

  // ───────── API para la UI ─────────

  /** Debe llamarse desde un gesto del usuario (tocar «Empezar»): desbloquea audio y micrófono. */
  start(lang: Lang, typedOnly = false) { this.lang = lang; this.dispatch({ type: 'START', typedOnly }); }
  setSegmenter(cfg: SegmenterConfig) {
    const armed = this.segmenter.armed;
    this.segmenter = new Segmenter(cfg);
    if (armed) this.segmenter.arm(false); else this.segmenter.disarm();
  }
  ask(questionId: string, narration: string | null) { this.dispatch({ type: 'QUESTION', questionId, narration }); }
  typed(): string | null {
    this.dispatch({ type: 'TYPED' });
    return this.ctx.phase === 'processing' ? this.ctx.attemptId : null;
  }
  /** La UI terminó de evaluar: habla la devolución y continúa. */
  async feedback(text: string | null, next: 'retry' | 'wait-question' | 'finish', retryNarration?: string | null, minVisibleMs = 0) {
    if (this.ctx.phase !== 'feedback') return;
    const token = ++this.narrationToken;
    const t0 = this.now();
    if (text) { await this.deps.narrator.speak(text, this.lang).catch(() => undefined); this.lastNarrationEnd = this.now(); }
    // Sin voz (silenciado) la devolución igual queda visible un momento: si no, parpadea y no se ve.
    const left = minVisibleMs - (this.now() - t0);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
    if (token !== this.narrationToken || this.ctx.phase !== 'feedback') return;
    this.dispatch({ type: 'FEEDBACK_DONE', next, retryNarration });
  }
  /** «Ya terminé»: cierra la captura en curso sin esperar el silencio final. */
  finishSpeaking() {
    const engine = this.deps.engine;
    if (engine.kind === 'streaming') {
      // Motor del navegador: se le pide que cierre y entregue lo que escuchó; se evalúa sin esperar el silencio.
      if (this.ctx.phase !== 'capturing' && this.ctx.phase !== 'ready') return;
      this.finishRequested = true;
      engine.stop();
      clearTimeout(this.finishTimer);
      // Si el navegador no responde, se cierra igual: «no te escuché» y se vuelve a escuchar.
      this.finishTimer = setTimeout(() => this.closeStreamingTurn(), FINISH_TIMEOUT_MS);
      return;
    }
    for (const ev of this.segmenter.flush()) this.handleSegEvent(ev);
  }
  /** Cierra el turno del motor del navegador sin resultado (tras «Ya terminé»). */
  private closeStreamingTurn() {
    if (!this.finishRequested) return;
    this.finishRequested = false;
    clearTimeout(this.finishTimer);
    if (this.ctx.phase !== 'capturing' && this.ctx.phase !== 'ready') return;
    if (this.deps.engine.kind === 'streaming') this.deps.engine.abort();
    this.engineListening = false;
    this.streamingOutcome = { kind: 'no-speech' };
    this.dispatch({ type: 'SEGMENT' });
  }
  /** Repetir la captura: descarta lo que se estaba escuchando y vuelve a «Te escucho». */
  restartCapture() {
    if (this.ctx.phase !== 'capturing') return;
    if (this.deps.engine.kind === 'streaming') {
      this.finishRequested = false;
      this.dispatch({ type: 'SEGMENT_DISCARDED' });
      this.startStreaming(); // reinicia el reconocedor: lo dicho antes no cuenta
      return;
    }
    this.segmenter.arm(false); this.dispatch({ type: 'SEGMENT_DISCARDED' });
  }
  pause() { this.dispatch({ type: 'PAUSE' }); }
  resume() { this.dispatch({ type: 'RESUME' }); }
  retry() { this.dispatch({ type: 'RETRY' }); }
  stop() { this.dispatch({ type: 'STOP' }); }

  // ───────── Efectos ─────────

  private run(f: Effect) {
    switch (f.type) {
      case 'open-mic': void this.openMic(); break;
      case 'prepare-engine': void this.prepareEngine(); break;
      case 'speak': void this.speak(f.text); break;
      case 'cancel-speech': this.narrationToken++; this.deps.narrator.cancel(); break;
      case 'arm': this.arm(); break;
      case 'disarm': this.disarm(); break;
      case 'transcribe': void this.transcribe(f.attemptId, f.queued); break;
      case 'drop-queued': this.queuedSeg = null; break;
      case 'abort-transcription': this.abort?.abort(); this.abort = null; break;
      case 'release-mic': this.closeMic(); break;
      case 'release-all': this.closeMic(); this.abort?.abort(); this.abort = null; if (this.ctx.phase === 'completed') this.deps.engine.kind === 'segment' ? undefined : this.deps.engine.abort(); break;
    }
  }

  private async openMic() {
    const sessionAtOpen = this.ctx.sessionId;
    this.framesSeen = 0; this.nonZeroFrames = 0;
    try {
      const { settings } = await this.deps.input.open(this.deps.micProfile, (frame) => this.onFrame(frame));
      // Si mientras se abría el micrófono el motor falló (error en pantalla), o la sesión terminó, se suelta.
      if (this.ctx.phase === 'completed' || this.ctx.phase === 'error' || this.ctx.sessionId !== sessionAtOpen) { this.deps.input.close(); return; }
      this.settings = settings;
      if (this.deps.engine.kind === 'streaming') {
        // Motor del navegador: el permiso ya se pidió dentro del toque en «Empezar»; se suelta el micrófono
        // para que lo use solo el reconocedor (en Android, dos capturas a la vez pueden dejarlo sin sonido).
        // «Te escucho» espera a que el reconocedor avise que recibe audio (onaudiostart).
        this.deps.input.close();
        this.dispatch({ type: 'MIC_GRANTED' });
        this.dispatch({ type: 'AUDIO_FLOWING' });
        return;
      }
      this.dispatch({ type: 'MIC_GRANTED' });
    } catch (e) {
      const code = errCode(e);
      // Apertura cancelada a propósito (salida o error del motor ya mostrado): no tapar el error real.
      if (code === 'aborted' || (this.ctx.phase === 'error' && this.ctx.error)) return;
      this.dispatch({ type: 'MIC_DENIED', code });
    }
  }

  private closeMic() {
    this.deps.input.close();
    this.segmenter.disarm();
    if (this.deps.engine.kind === 'streaming') { this.deps.engine.abort(); this.engineListening = false; }
  }

  private async prepareEngine() {
    const engine = this.deps.engine;
    if (engine.kind === 'streaming') { this.dispatch({ type: 'ENGINE_READY' }); return; }
    if (engine.ready) { this.dispatch({ type: 'ENGINE_READY' }); return; }
    const ac = new AbortController();
    const timeout = setTimeout(() => ac.abort(), this.deps.prepareTimeoutMs ?? 180_000);
    try {
      await engine.prepare(LOCALE[this.lang], ac.signal, (p) => { this.modelProgress = p.total ? p.loaded / p.total : null; this.emit(); });
      if (this.ctx.phase === 'completed') return;
      this.modelProgress = null;
      this.dispatch({ type: 'ENGINE_READY' });
    } catch (e) {
      if (this.ctx.phase === 'completed') return;
      this.dispatch({ type: 'ENGINE_FAILED', code: ac.signal.aborted ? 'model-timeout' : errCode(e) === 'audio-capture' ? 'model-load-failed' : errCode(e) });
    } finally { clearTimeout(timeout); }
  }

  private async speak(text: string) {
    const token = ++this.narrationToken;
    this.disarm();
    await this.deps.narrator.speak(text, this.lang).catch(() => undefined);
    this.lastNarrationEnd = this.now();
    if (token !== this.narrationToken) return; // cancelada o reemplazada
    this.dispatch({ type: 'NARRATION_DONE' });
  }

  private arm() {
    if (this.deps.engine.kind === 'streaming') { this.startStreaming(); return; }
    this.segmenter.arm(this.now() - this.lastNarrationEnd < 600);
  }

  private disarm() {
    this.finishRequested = false;
    clearTimeout(this.finishTimer);
    this.segmenter.disarm();
    if (this.deps.engine.kind === 'streaming') { this.deps.engine.abort(); this.engineListening = false; }
  }

  // ───────── Audio propio ─────────

  private onFrame(frame: Float32Array) {
    // Procesamiento en orden (el VAD puede ser asíncrono).
    this.frameChain = this.frameChain.then(() => this.processFrame(frame)).catch(() => undefined);
  }

  private async processFrame(frame: Float32Array) {
    if (this.ctx.phase === 'completed' || this.ctx.phase === 'paused') return;
    this.framesSeen++;
    const p = peak(frame);
    if (p > 0) this.nonZeroFrames++;
    // «Te escucho» solo cuando llegó audio real (algunos navegadores entregan ceros al principio).
    // Además se espera un mínimo de audio (WARMUP_FRAMES) para estimar el ruido del ambiente ANTES de escuchar:
    // si el chico arranca a hablar en el instante en que se abre la escucha, su voz no se toma como «ruido».
    if (!this.ctx.audioFlowing && this.nonZeroFrames >= WARMUP_FRAMES) this.dispatch({ type: 'AUDIO_FLOWING' });
    const listening = this.segmenter.armed;
    // El piso de ruido se aprende mientras se escucha y durante la preparación; se congela mientras habla el juego.
    const phase = this.ctx.phase;
    const learn = listening || phase === 'requesting-permission' || phase === 'loading-model' || phase === 'warming-up';
    const prob = await this.deps.vad.process(frame, learn);
    this.updateLevel(frame, p, prob);
    if (!listening) return;
    for (const ev of this.segmenter.push(frame, prob)) this.handleSegEvent(ev);
  }

  private updateLevel(frame: Float32Array, p: number, prob: number) {
    let s = 0; for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i];
    const db = toDb(Math.sqrt(s / frame.length));
    this.clipFrames = p >= 0.985 ? Math.min(50, this.clipFrames + 1) : Math.max(0, this.clipFrames - 0.2);
    if (prob > 0.5) this.loudFramesInSeg++;
    const floorDb = this.deps.vad.noiseFloorDb;
    this.level = { db, floorDb, clipping: this.clipFrames >= 3, tooQuiet: this.level.tooQuiet };
    if (this.framesSeen % 5 === 0) this.emit();
  }

  private handleSegEvent(ev: ReturnType<Segmenter['push']>[number]) {
    if (ev.type === 'speech-start') {
      this.speechStartAt = this.now();
      this.dispatch({ type: 'SPEECH_START' });
      return;
    }
    if (ev.type === 'discard') { this.dispatch({ type: 'SEGMENT_DISCARDED' }); return; }
    const g = normalizeGain(ev.samples, ev.voicedRms);
    // Voz muy baja: se intenta igual, pero la UI sugiere acercarse.
    this.level = { ...this.level, tooQuiet: toDb(ev.voicedRms) < -50 };
    const seg: AudioSegment = {
      samples: g.samples, sampleRate: 16000, captureMs: Math.max(0, this.now() - this.speechStartAt),
      quality: {
        rms: ev.voicedRms, peak: peak(ev.samples), clipped: g.clipped, gain: g.gain, voicedMs: ev.voicedMs,
        hitMaxDuration: ev.hitMax, speechAtPrerollStart: ev.speechAtPrerollStart,
      },
    };
    if (this.ctx.phase === 'processing') { this.queuedSeg = seg; this.dispatch({ type: 'SEGMENT' }); return; }
    this.current = seg;
    this.dispatch({ type: 'SEGMENT' });
  }

  private async transcribe(attemptId: string, queued: boolean) {
    const engine = this.deps.engine;
    const { sessionId, questionId } = this.ctx;
    const locale = LOCALE[this.lang];
    if (engine.kind === 'streaming') {
      const outcome = this.streamingOutcome ?? { kind: 'no-speech' as const };
      this.streamingOutcome = null;
      this.deliver({ sessionId, questionId: questionId!, attemptId, language: locale, engine: engine.id, timings: { captureMs: 0, transcriptionMs: 0, coldStart: false }, outcome });
      return;
    }
    const seg = queued ? this.queuedSeg : this.current;
    if (queued) this.queuedSeg = null;
    if (!seg) { this.dispatch({ type: 'TECH_ERROR', code: 'audio-capture' }); return; }
    this.abort?.abort();
    const ac = new AbortController();
    this.abort = ac;
    const t0 = this.now();
    const coldStart = !this.transcribedOnce;
    let outcome: VoiceOutcome;
    const timeout = setTimeout(() => ac.abort(), this.deps.transcribeTimeoutMs ?? 30_000);
    try {
      outcome = await engine.transcribe({ segment: seg, locale, signal: ac.signal });
    } catch (e) {
      outcome = { kind: 'technical-error', code: ac.signal.aborted ? 'transcription-timeout' : errCode(e) === 'audio-capture' ? 'transcription-failed' : errCode(e) };
    } finally { clearTimeout(timeout); }
    this.transcribedOnce = true;
    if (ac.signal.aborted && this.abort !== ac && outcome.kind === 'technical-error') return; // cancelada por navegación/pausa
    this.deliver({
      sessionId: sessionId, questionId: questionId!, attemptId, language: locale, engine: engine.id,
      timings: { captureMs: seg.captureMs, transcriptionMs: this.now() - t0, coldStart }, quality: seg.quality, outcome,
    });
  }

  private deliver(r: AttemptResult) {
    // Descartar resultados tardíos ANTES de avisar a la UI (no otorgan estrellas ni reabren nada).
    if (r.sessionId !== this.ctx.sessionId || r.questionId !== this.ctx.questionId || r.attemptId !== this.ctx.attemptId || this.ctx.phase !== 'processing') {
      this.log.push(`resultado descartado ${r.attemptId} (actual ${this.ctx.attemptId}, ${this.ctx.phase})`);
      return;
    }
    this.dispatch({ type: 'RESULT', sessionId: r.sessionId, questionId: r.questionId, attemptId: r.attemptId });
    for (const l of this.resultListeners) l(r);
  }

  /** Resultado de una respuesta escrita (misma ruta de IDs que la voz). */
  deliverTyped(attemptId: string, text: string) {
    const { sessionId, questionId } = this.ctx;
    this.deliver({ sessionId, questionId: questionId!, attemptId, language: LOCALE[this.lang], engine: 'escrito', timings: { captureMs: 0, transcriptionMs: 0, coldStart: false }, outcome: { kind: 'transcript', alternatives: [{ text }] } });
  }

  // ───────── Motor de navegador (Web Speech) ─────────

  private startStreaming() {
    const engine = this.deps.engine;
    if (engine.kind !== 'streaming') return;
    this.engineListening = false;
    engine.start(LOCALE[this.lang], {
      onAudioStart: () => { this.engineListening = true; this.streamingRestarts = 0; this.emit(); },
      onSpeechStart: () => { this.speechStartAt = this.now(); this.dispatch({ type: 'SPEECH_START' }); },
      onResult: (outcome) => {
        if (this.ctx.phase !== 'ready' && this.ctx.phase !== 'capturing') return;
        this.finishRequested = false;
        clearTimeout(this.finishTimer);
        this.streamingOutcome = outcome;
        this.dispatch({ type: 'SEGMENT' });
      },
      onEnd: () => {
        this.engineListening = false;
        // Terminó después de «Ya terminé» y sin resultado: se evalúa como «no te escuché» (no se reinicia solo).
        if (this.finishRequested) { this.closeStreamingTurn(); this.emit(); return; }
        // Paciencia: si el navegador cortó por silencio, se vuelve a escuchar (con límite).
        if ((this.ctx.phase === 'ready' || this.ctx.phase === 'capturing') && this.streamingRestarts++ < 30) {
          if (this.ctx.phase === 'capturing') this.dispatch({ type: 'SEGMENT_DISCARDED' });
          setTimeout(() => { if (this.ctx.phase === 'ready') this.startStreaming(); }, 250);
        }
        this.emit();
      },
      onError: (code) => {
        if (code === 'no-speech') return; // se reinicia en onEnd
        this.dispatch({ type: 'TECH_ERROR', code, recoverable: code !== 'permission-denied' });
      },
    });
  }
}

export const FRAME_INFO = { FRAME, FRAME_MS };
