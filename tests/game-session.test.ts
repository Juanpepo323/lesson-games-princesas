/**
 * Integración GameSession + controlador + store con dobles (prueba de flujo, no acústica).
 */
import { describe, expect, it } from 'vitest';
import { GameSession } from '../src/game/session';
import { SessionController } from '../src/voice/controller';
import { GameStore, MemoryBackend } from '../src/state/store';
import { recordAttempt, type AttemptRecord } from '../src/progress/engine';
import { starBalance } from '../src/state/schema';
import { getStageItems } from '../src/content';
import { SEGMENTER_PROFILES } from '../src/voice/vad';
import { FakeInput, FakeNarrator, FakeTranscriber, FakeVAD, flush } from './helpers/fakes';
import type { Item } from '../src/content';

async function setup(items: Item[], lang: 'es' | 'en' = 'es') {
  const store = new GameStore(new MemoryBackend(), null);
  await store.load();
  const input = new FakeInput();
  const engine = new FakeTranscriber();
  engine.prepareDeferred.resolve();
  const narrator = new FakeNarrator();
  narrator.autoFinish = true;
  const controller = new SessionController({ input, vad: new FakeVAD(), engine, narrator, micProfile: 'procesada' }, { ...SEGMENTER_PROFILES.picture, rearmGuardMs: 0 }, 'G1');
  const persisted: AttemptRecord[] = [];
  const session = new GameSession(items[0].game, lang, items, {
    controller,
    narrationOn: () => true,
    feedbackMinMs: 0,
    persist: async (rec) => {
      persisted.push(rec);
      let out!: ReturnType<typeof recordAttempt>;
      await store.updateProfile((p) => { out = recordAttempt(p, rec); return out.profile; });
      return out;
    },
  });
  session.start();
  await flush();
  input.push('silence', 20);
  await flush(10);
  return { store, input, engine, narrator, controller, session, persisted };
}

const speak = async (s: Awaited<ReturnType<typeof setup>>, frames = 30) => { s.input.push('voice', frames); s.input.push('silence', 130); await flush(10); };

describe('GameSession (dobles)', () => {
  it('acierto → estrella y siguiente tarjeta; repetir el mismo evento no duplica', async () => {
    const items = getStageItems('picture', 'es', 1).slice(0, 2);
    const s = await setup(items);
    expect(s.controller.state.phase).toBe('ready');
    await speak(s);
    s.engine.answer(0, `Es un ${items[0].answerLabel}`);
    await flush(20);
    expect(s.session.view.index).toBe(1);
    expect(starBalance(s.store.profile)).toBe(1);
    // El mismo registro llega otra vez (evento duplicado): no cambia nada.
    let dup!: ReturnType<typeof recordAttempt>;
    await s.store.updateProfile((p) => { dup = recordAttempt(p, s.persisted[0]); return dup.profile; });
    expect(dup.duplicate).toBe(true);
    expect(starBalance(s.store.profile)).toBe(1);
  });

  it('«no entendido» pide repetir sin contar como error', async () => {
    const items = getStageItems('picture', 'en', 1).slice(0, 2);
    const s = await setup(items, 'en');
    await speak(s);
    s.engine.answer(0, 'and the phone');
    await flush(20);
    expect(s.session.view.last?.verdict).toBe('unclear');
    expect(s.session.view.attemptsOnItem).toBe(0);
    expect(s.controller.state.phase).toBe('ready');
    expect(s.store.profile.history.at(-1)?.verdict).toBe('unclear');
  });

  it('lectura de una frase con pausa larga: se une la continuación', async () => {
    const item = getStageItems('reading', 'es', 8).find((i) => i.answerLabel.startsWith('El sol sale'))!;
    const s = await setup([item]);
    await speak(s);
    s.engine.answer(0, 'El sol sale');
    await flush(20);
    expect(s.session.view.last?.reason).toBe('posible-corte-final');
    expect(s.controller.state.phase).toBe('ready');
    await speak(s);
    s.engine.answer(1, 'por la mañana.');
    await flush(20);
    expect(s.session.view.solved).toBe(true);
    expect(s.session.view.finished).toBe(true);
  });

  it('número distinto en matemática es error de aprendizaje', async () => {
    const item = getStageItems('math', 'es', 2)[0];
    const s = await setup([item, getStageItems('math', 'es', 2)[1]]);
    await speak(s);
    const wrong = item.expected.kind === 'number' ? item.expected.value + 1 : 0;
    s.engine.answer(0, String(wrong));
    await flush(20);
    expect(s.session.view.last?.verdict).toBe('incorrect');
    expect(s.session.view.attemptsOnItem).toBe(1);
  });

  it('el ejemplo de lectura es voluntario, marca ayuda y no lo dice la consigna', async () => {
    const item = getStageItems('reading', 'es', 2)[2];
    const s = await setup([item]);
    expect(s.narrator.spoken.join(' ')).not.toContain(item.answerLabel.toLowerCase());
    s.session.example();
    await flush(10);
    expect(s.session.view.helped).toBe(true);
    expect(s.narrator.spoken.at(-1)).toBe(item.example);
    await speak(s);
    s.engine.answer(0, item.example!);
    await flush(20);
    expect(s.store.profile.history.at(-1)?.helped).toBe(true);
  });
});
