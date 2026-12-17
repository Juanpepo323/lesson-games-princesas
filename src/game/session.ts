/**
 * GameSession: une contenido, voz, evaluación y progreso para una sesión breve.
 * Independiente de React (se prueba con dobles).
 */
import { evaluate, isLearningAttempt } from '../core/evaluator';
import type { Lang } from '../core/normalize';
import type { EvalResult, GameId, Verdict } from '../core/types';
import { getLexicon, type Item } from '../content';
import { feedbackText, retryNarration, UI_TEXT } from '../content/spoken';
import type { AttemptOutcome, AttemptRecord } from '../progress/engine';
import type { SessionController } from '../voice/controller';
import type { AttemptResult } from '../voice/types';
import { SEGMENTER_PROFILES, type SegmenterConfig } from '../voice/vad';

export interface LastAttempt {
  heard: string;
  verdict: Verdict;
  reason: string;
  similarity?: number;
  providerConfidence?: number;
  engine: string;
  transcriptionMs?: number;
  phrase?: EvalResult['phrase'];
}

export interface GameView {
  index: number;
  total: number;
  item: Item;
  questionId: string;
  attemptsOnItem: number;
  hintsShown: number;
  helped: boolean;
  /** Intentos seguidos sin entender (para sugerir escribir o revisar el micrófono). */
  unclearStreak: number;
  last: LastAttempt | null;
  feedback: { verdict: Verdict; text: string } | null;
  solved: boolean;
  starsThisSession: number;
  correctThisSession: number;
  stageCompleted: boolean;
  finished: boolean;
}

export interface GameSessionDeps {
  controller: SessionController;
  persist: (rec: AttemptRecord) => Promise<AttemptOutcome>;
  onFinish?: () => Promise<void> | void;
  narrationOn: () => boolean;
  /** Tiempo mínimo que la devolución queda en pantalla (ms). */
  feedbackMinMs?: number;
  /**
   * Modo prueba de nivel: sin pistas ni ejemplo, `tries` intentos por pregunta, la respuesta
   * final de cada pregunta se informa a `answer` (que decide si seguir) y no pasa por `persist`.
   */
  placement?: { tries: number; answer: (item: Item, correct: boolean) => Promise<{ next: 'continue' | 'stop'; stars: number }> };
}

export function segmenterFor(item: Item): SegmenterConfig {
  if (item.game === 'reading') return item.expected.kind === 'phrase' ? SEGMENTER_PROFILES['reading-phrase'] : SEGMENTER_PROFILES.reading;
  return item.game === 'math' ? SEGMENTER_PROFILES.math : SEGMENTER_PROFILES.picture;
}

export class GameSession {
  view: GameView;
  private presentation = 0;
  private partial: string | null = null;
  private listeners = new Set<(v: GameView) => void>();
  private lastNarration: string | null = null;
  private busy = false;

  constructor(readonly game: GameId, readonly lang: Lang, readonly items: Item[], private deps: GameSessionDeps) {
    if (items.length === 0) throw new Error('Sesión sin ítems');
    this.view = this.freshView(0);
    deps.controller.onResult((r) => { void this.onResult(r); });
  }

  private freshView(index: number): GameView {
    const prev = this.view;
    return {
      index, total: this.items.length, item: this.items[index], questionId: `${index}.${this.presentation}`,
      attemptsOnItem: 0, hintsShown: 0, helped: false, unclearStreak: prev?.unclearStreak ?? 0, last: null, feedback: null, solved: false,
      starsThisSession: prev?.starsThisSession ?? 0, correctThisSession: prev?.correctThisSession ?? 0,
      stageCompleted: prev?.stageCompleted ?? false, finished: false,
    };
  }

  subscribe(fn: (v: GameView) => void) { this.listeners.add(fn); fn(this.view); return () => this.listeners.delete(fn); }
  private set(patch: Partial<GameView>) { this.view = { ...this.view, ...patch }; for (const l of this.listeners) l(this.view); }

  /** Debe llamarse desde un gesto (tocar «Empezar»). */
  start(typedOnly = false) {
    this.ask(false);
    this.deps.controller.start(this.lang, typedOnly);
  }

  private ask(newPresentation: boolean, narrationOverride?: string) {
    if (newPresentation) this.presentation++;
    const questionId = `${this.view.index}.${this.presentation}`;
    this.partial = null;
    this.set({ questionId });
    const narration = narrationOverride ?? this.view.item.narration;
    this.lastNarration = narration;
    this.deps.controller.setSegmenter(segmenterFor(this.view.item));
    this.deps.controller.ask(questionId, this.deps.narrationOn() || narrationOverride ? narration : null);
  }

  /** Repetir la consigna (botón). */
  repeatPrompt() { if (!this.view.solved) this.ask(true); }

  /** Ejemplo de pronunciación (lectura): ayuda voluntaria, se registra. Nunca automático. */
  example() {
    if (this.deps.placement || this.view.item.game !== 'reading' || this.view.solved) return;
    this.set({ helped: true });
    this.ask(true, this.view.item.example ?? this.view.item.answerLabel);
  }

  hint(): string | null {
    if (this.deps.placement) return null;
    const h = this.view.item.hints[this.view.hintsShown];
    if (!h) return null;
    this.set({ hintsShown: this.view.hintsShown + 1, helped: true });
    return h;
  }

  typed(text: string) {
    if (!text.trim() || this.view.solved) return;
    const id = this.deps.controller.typed();
    if (id) this.deps.controller.deliverTyped(id, text);
  }

  skip() {
    if (this.busy) return;
    if (this.deps.placement && !this.view.solved) { void this.placementSkip(); return; }
    this.advance();
  }

  /** En la prueba de nivel, «No sé» cuenta como pregunta no resuelta. */
  private async placementSkip() {
    this.busy = true;
    let next: 'continue' | 'stop' = 'continue';
    try { next = (await this.deps.placement!.answer(this.view.item, false)).next; } finally { this.busy = false; }
    if (next === 'stop') this.finishNow(); else this.advance();
  }

  private async onResult(r: AttemptResult) {
    const item = this.view.item;
    if (`${this.view.index}.${this.presentation}` !== r.questionId) return; // no debería pasar: el controlador ya filtra
    let ev: EvalResult;
    const source = r.engine === 'escrito' ? 'typed' : 'voice';
    if (r.outcome.kind === 'technical-error') ev = { verdict: 'technical', reason: r.outcome.code, heard: '', compared: '' };
    else if (r.outcome.kind === 'no-speech') ev = { verdict: 'no-speech', reason: 'sin-voz', heard: '', compared: '' };
    else if (r.outcome.kind === 'unintelligible') ev = { verdict: 'unclear', reason: 'ininteligible', heard: '', compared: '' };
    else {
      const ctx = { lang: this.lang, game: this.game, lexicon: getLexicon(this.game, this.lang) };
      ev = evaluate(item.expected, { alternatives: r.outcome.alternatives, source, lastNarration: this.lastNarration ?? undefined }, ctx);
      // Continuación: la lectura se cortó en una pausa larga; se une con lo que dijo después.
      if (this.partial && source === 'voice') {
        const combined = evaluate(item.expected, { alternatives: [{ text: `${this.partial} ${r.outcome.alternatives[0].text}` }], source, lastNarration: this.lastNarration ?? undefined }, ctx);
        if (combined.verdict === 'correct' || combined.reason === 'posible-corte-final') ev = combined;
      }
      this.partial = ev.reason === 'posible-corte-final' ? ev.heard : null;
    }
    if (this.deps.placement) { await this.onPlacementResult(ev, r); return; }
    const verdict = ev.verdict;
    const learning = isLearningAttempt(verdict);
    let outcome: AttemptOutcome | null = null;
    this.busy = true;
    try {
      outcome = await this.deps.persist({
        item, verdict, reason: ev.reason, helped: this.view.helped, engine: r.engine, source,
        attemptKey: r.attemptId, captureMs: r.timings.captureMs, transcriptionMs: r.timings.transcriptionMs, similarity: ev.similarity,
      });
    } finally { this.busy = false; }
    const last: LastAttempt = { heard: ev.heard, verdict, reason: ev.reason, similarity: ev.similarity, providerConfidence: ev.providerConfidence, engine: r.engine, transcriptionMs: r.timings.transcriptionMs, phrase: ev.phrase };
    const stars = (outcome?.starsAwarded ?? 0);
    const solved = verdict === 'correct';
    this.set({
      last, solved,
      attemptsOnItem: this.view.attemptsOnItem + (learning ? 1 : 0),
      unclearStreak: learning ? 0 : this.view.unclearStreak + 1,
      starsThisSession: this.view.starsThisSession + stars,
      correctThisSession: this.view.correctThisSession + (solved ? 1 : 0),
      stageCompleted: this.view.stageCompleted || !!outcome?.stageCompleted,
      feedback: { verdict, text: feedbackText(verdict, this.lang, this.view.attemptsOnItem + this.view.index) },
    });
    const ctl = this.deps.controller;
    if (solved) {
      const isLast = this.view.index >= this.items.length - 1;
      await ctl.feedback(this.deps.narrationOn() ? this.view.feedback!.text : null, isLast ? 'finish' : 'wait-question', null, this.deps.feedbackMinMs ?? 1300);
      if (isLast) { this.set({ finished: true }); await this.deps.onFinish?.(); } else this.advance();
      return;
    }
    if (ev.reason === 'posible-corte-final') {
      // No interrumpir la lectura con voz: se sigue escuchando enseguida.
      await ctl.feedback(null, 'retry', null);
      return;
    }
    const speak = this.deps.narrationOn() ? this.view.feedback!.text : null;
    await ctl.feedback(speak, 'retry', this.deps.narrationOn() ? retryNarration(this.lang) : null, this.deps.feedbackMinMs ?? 1300);
  }

  private async onPlacementResult(ev: EvalResult, r: AttemptResult) {
    const pl = this.deps.placement!;
    const item = this.view.item;
    const verdict = ev.verdict;
    const learning = isLearningAttempt(verdict);
    const solved = verdict === 'correct';
    const attempts = this.view.attemptsOnItem + (learning ? 1 : 0);
    const final = solved || (verdict === 'incorrect' && attempts >= pl.tries);
    let next: 'continue' | 'stop' = 'continue';
    let stars = 0;
    if (final) {
      this.busy = true;
      try { ({ next, stars } = await pl.answer(item, solved)); } finally { this.busy = false; }
    }
    const text = solved ? feedbackText('correct', this.lang, attempts + this.view.index) : final ? UI_TEXT[this.lang].skip : feedbackText(verdict, this.lang, attempts + this.view.index);
    this.set({
      last: { heard: ev.heard, verdict, reason: ev.reason, similarity: ev.similarity, providerConfidence: ev.providerConfidence, engine: r.engine, transcriptionMs: r.timings.transcriptionMs, phrase: ev.phrase },
      solved,
      attemptsOnItem: attempts,
      unclearStreak: learning ? 0 : this.view.unclearStreak + 1,
      starsThisSession: this.view.starsThisSession + stars,
      correctThisSession: this.view.correctThisSession + (solved ? 1 : 0),
      feedback: { verdict, text },
    });
    const ctl = this.deps.controller;
    const speak = this.deps.narrationOn() ? text : null;
    if (final) {
      const end = next === 'stop' || this.view.index >= this.items.length - 1;
      await ctl.feedback(speak, end ? 'finish' : 'wait-question', null, this.deps.feedbackMinMs ?? 1300);
      if (end) { this.set({ finished: true }); await this.deps.onFinish?.(); } else this.advance();
      return;
    }
    if (ev.reason === 'posible-corte-final') { await ctl.feedback(null, 'retry', null); return; }
    await ctl.feedback(speak, 'retry', this.deps.narrationOn() ? retryNarration(this.lang) : null, this.deps.feedbackMinMs ?? 1300);
  }

  private finishNow() {
    this.set({ finished: true });
    this.deps.controller.stop();
    void this.deps.onFinish?.();
  }

  private advance() {
    const next = this.view.index + 1;
    if (next >= this.items.length) {
      this.finishNow();
      return;
    }
    this.presentation = 0;
    this.view = this.freshView(next);
    this.set({});
    this.ask(false);
  }

  stop() { this.deps.controller.stop(); }
}
