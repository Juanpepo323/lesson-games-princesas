/**
 * Pruebas del FLUJO de voz con dobles (sin micrófono ni ASR reales).
 * Etiqueta: «prueba de flujo». No validan calidad acústica.
 */
import { describe, expect, it, vi } from 'vitest';
import { SessionController } from '../src/voice/controller';
import { SEGMENTER_PROFILES } from '../src/voice/vad';
import type { AttemptResult } from '../src/voice/types';
import { Deferred, FakeInput, FakeStreaming, FakeNarrator, FakeTranscriber, FakeVAD, flush } from './helpers/fakes';

function setup(opts: { deny?: string } = {}) {
  const input = new FakeInput();
  if (opts.deny) input.denyWith = opts.deny;
  const engine = new FakeTranscriber();
  const narrator = new FakeNarrator();
  const ctl = new SessionController({ input, vad: new FakeVAD(), engine, narrator, micProfile: 'procesada' }, { ...SEGMENTER_PROFILES.picture, rearmGuardMs: 0 }, 'S1');
  const results: AttemptResult[] = [];
  ctl.onResult((r) => results.push(r));
  return { input, engine, narrator, ctl, results };
}

async function toReady(s: ReturnType<typeof setup>, lang: 'es' | 'en' = 'es') {
  s.ctl.ask('q1', 'Mirá el dibujo. ¿Qué ves?');
  s.ctl.start(lang);
  await flush();
  s.input.push('silence', 20); // primer audio real
  await flush();
  s.engine.prepareDeferred.resolve();
  await flush();
  expect(s.ctl.state.phase).toBe('narrating');
  s.narrator.finish();
  await flush();
}

describe('flujo de voz (dobles)', () => {
  it('primera respuesta: no escucha ni muestra la tarjeta hasta tener micrófono, audio y motor; después de la consigna', async () => {
    const s = setup();
    s.ctl.ask('q1', 'Mirá el dibujo. ¿Qué ves?');
    s.ctl.start('es');
    await flush();
    expect(s.ctl.state.phase).toBe('loading-model');
    expect(s.ctl.state.revealed).toBe(false);
    // Habla antes de que el motor esté listo: no se captura.
    s.input.push('voice', 30); s.input.push('silence', 80);
    await flush();
    expect(s.engine.calls).toHaveLength(0);
    s.engine.prepareDeferred.resolve();
    await flush();
    expect(s.ctl.state.phase).toBe('narrating');
    expect(s.narrator.spoken).toEqual(['Mirá el dibujo. ¿Qué ves?']);
    expect(s.ctl.state.revealed).toBe(false);
    s.narrator.finish();
    await flush();
    expect(s.ctl.state.phase).toBe('ready');
    expect(s.ctl.state.revealed).toBe(true);
    s.input.push('voice', 20); s.input.push('silence', 80);
    await flush();
    expect(s.engine.calls).toHaveLength(1);
    expect(s.ctl.state.phase).toBe('processing');
    s.engine.answer(0, 'elefante');
    await flush();
    expect(s.results).toHaveLength(1);
    expect(s.results[0].attemptId).toBe('S1:q1:1');
    expect(s.ctl.state.phase).toBe('feedback');
  });

  it('la narración no se captura como respuesta', async () => {
    const s = setup();
    s.ctl.ask('q1', 'Consigna');
    s.ctl.start('es'); await flush();
    s.input.push('silence', 20); s.engine.prepareDeferred.resolve(); await flush();
    expect(s.ctl.state.phase).toBe('narrating');
    // El altavoz suena fuerte en el micrófono mientras narra.
    s.input.push('voice', 50); s.input.push('silence', 80);
    await flush();
    expect(s.engine.calls).toHaveLength(0);
  });

  it('permiso denegado: error recuperable y modo escrito disponible', async () => {
    const s = setup({ deny: 'permission-denied' });
    s.ctl.ask('q1', null);
    s.ctl.start('es'); await flush();
    expect(s.ctl.state.phase).toBe('error');
    expect(s.ctl.state.error?.code).toBe('permission-denied');
    s.ctl.start('es', true);
    expect(s.ctl.state.phase).toBe('ready');
    const id = s.ctl.typed();
    expect(id).toBe('S1:q1:1');
    s.ctl.deliverTyped(id!, 'elefante');
    expect(s.results[0].engine).toBe('escrito');
  });

  it('sin voz suficiente (golpe corto): se descarta y sigue escuchando', async () => {
    const s = setup();
    await toReady(s);
    s.input.push('voice', 4); s.input.push('silence', 80); // 80 ms de «voz» < 120 ms mínimos
    await flush();
    expect(s.engine.calls).toHaveLength(0);
    expect(s.ctl.state.phase).toBe('ready');
  });

  it('detener mientras se carga el modelo: nada se reactiva después', async () => {
    const s = setup();
    s.ctl.ask('q1', 'Consigna');
    s.ctl.start('es'); await flush();
    s.ctl.stop();
    expect(s.ctl.state.phase).toBe('completed');
    s.engine.prepareDeferred.resolve(); await flush();
    s.input.push('voice', 20); s.input.push('silence', 80); await flush();
    expect(s.ctl.state.phase).toBe('completed');
    expect(s.engine.calls).toHaveLength(0);
    expect(s.input.closed).toBeGreaterThan(0);
  });

  it('transcripción tardía de otra pregunta: se descarta, no llega a la UI', async () => {
    const s = setup();
    await toReady(s);
    s.input.push('voice', 20); s.input.push('silence', 80); await flush();
    expect(s.engine.calls).toHaveLength(1);
    // El niño navega a otra pregunta mientras se transcribe.
    s.ctl.ask('q2', 'Otra consigna');
    s.engine.answer(0, 'elefante');
    await flush();
    expect(s.results).toHaveLength(0);
    expect(s.ctl.log.join('\n')).toContain('resultado descartado S1:q1:1');
  });

  it('lo dicho durante el procesamiento no se pierde: se procesa si la primera no era correcta', async () => {
    const s = setup();
    await toReady(s);
    s.input.push('voice', 20); s.input.push('silence', 80); await flush();
    // Mientras «piensa», el niño se corrige.
    s.input.push('voice', 20); s.input.push('silence', 80); await flush();
    expect(s.ctl.state.queued).toBe(true);
    s.engine.answer(0, 'perro'); await flush();
    await s.ctl.feedback(null, 'retry', 'Probá otra vez');
    await flush();
    expect(s.engine.calls).toHaveLength(2);
    expect(s.ctl.state.attemptId).toBe('S1:q1:2');
    s.engine.answer(1, 'elefante'); await flush();
    expect(s.results.map((r) => r.attemptId)).toEqual(['S1:q1:1', 'S1:q1:2']);
  });

  it('cambio de idioma: el motor recibe en-US', async () => {
    const s = setup();
    await toReady(s, 'en');
    s.input.push('voice', 20); s.input.push('silence', 80); await flush();
    expect(s.engine.calls[0].req.locale).toBe('en-US');
  });

  it('pausa (ocultar la página) libera el micrófono y al volver se repite la consigna', async () => {
    const s = setup();
    await toReady(s);
    s.ctl.pause();
    expect(s.input.closed).toBe(1);
    expect(s.ctl.state.phase).toBe('paused');
    s.ctl.resume(); await flush();
    s.input.push('silence', 20); await flush();
    expect(s.ctl.state.phase).toBe('narrating');
    expect(s.narrator.spoken.at(-1)).toBe('Mirá el dibujo. ¿Qué ves?');
  });

  it('pausa durante el procesamiento: el resultado que llega después no cuenta', async () => {
    const s = setup();
    await toReady(s);
    s.input.push('voice', 20); s.input.push('silence', 80); await flush();
    s.ctl.pause();
    s.engine.answer(0, 'elefante'); await flush();
    expect(s.results).toHaveLength(0);
  });

  it('el motor falla mientras el micrófono todavía se abre: se ve el error del motor y el micrófono queda cerrado (regresión e2e)', async () => {
    const s = setup();
    s.input.openGate = new Deferred<void>();
    s.ctl.ask('q1', 'Mirá el dibujo.');
    s.ctl.start('es');
    await flush();
    s.engine.prepareDeferred.reject(Object.assign(new Error('sin proveedor'), { code: 'not-configured' }));
    await flush();
    expect(s.ctl.state.phase).toBe('error');
    expect(s.ctl.state.error?.code).toBe('not-configured');
    s.input.openGate.resolve();
    await flush();
    expect(s.ctl.state.error?.code).toBe('not-configured');
    expect(s.input.closed).toBeGreaterThan(0);
    expect(s.input.onFrame).toBeNull();
    // «Reintentar» vuelve a abrir el micrófono y a preparar el motor.
    s.input.openGate = null;
    s.engine.prepareDeferred = new Deferred<void>();
    s.ctl.retry();
    await flush();
    expect(s.input.opened).toBe(2);
    s.input.push('silence', 20);
    s.engine.prepareDeferred.resolve();
    await flush();
    expect(s.ctl.state.phase).toBe('narrating');
  });

  it('no escucha hasta tener 300 ms de audio real para estimar el ruido (calentamiento)', async () => {
    const s = setup();
    s.engine.prepareDeferred.resolve();
    s.ctl.ask('q1', null as unknown as string);
    s.ctl.start('es');
    await flush();
    s.input.push('silence', 10);
    await flush();
    expect(s.ctl.state.phase).not.toBe('ready');
    s.input.push('silence', 10);
    await flush();
    expect(s.ctl.state.phase).toBe('ready');
  });

  it('motor del navegador: pide el permiso, suelta el micrófono propio y escucha en el idioma elegido', async () => {
    const input = new FakeInput();
    const engine = new FakeStreaming();
    const narrator = new FakeNarrator();
    const ctl = new SessionController({ input, vad: new FakeVAD(), engine: engine as never, narrator, micProfile: 'procesada' }, SEGMENTER_PROFILES.reading, 'S1');
    const results: AttemptResult[] = [];
    ctl.onResult((r) => results.push(r));
    ctl.ask('q1', 'Leé esta palabra en voz alta.');
    ctl.start('es');
    await flush();
    expect(input.opened).toBe(1);
    expect(input.closed).toBeGreaterThan(0); // el micrófono queda solo para el reconocedor
    expect(ctl.state.phase).toBe('narrating');
    expect(engine.starts).toHaveLength(0); // no escucha mientras habla el juego
    narrator.finish();
    await flush();
    expect(engine.starts).toEqual(['es-AR']);
    engine.handlers!.onAudioStart();
    engine.handlers!.onSpeechStart();
    engine.handlers!.onResult({ kind: 'transcript', alternatives: [{ text: 'lo' }] });
    await flush();
    expect(results).toHaveLength(1);
    expect(results[0].outcome).toEqual({ kind: 'transcript', alternatives: [{ text: 'lo' }] });
    expect(results[0].language).toBe('es-AR');
  });

  describe('motor del navegador: «Ya terminé» y «Empezar de nuevo» (prueba familiar)', () => {
    async function readyStreaming() {
      const input = new FakeInput();
      const engine = new FakeStreaming() as FakeStreaming & { stops: number };
      engine.stops = 0;
      engine.stop = () => { engine.stops++; };
      const narrator = new FakeNarrator();
      narrator.autoFinish = true;
      const ctl = new SessionController({ input, vad: new FakeVAD(), engine: engine as never, narrator, micProfile: 'procesada' }, SEGMENTER_PROFILES.reading, 'S1');
      const results: AttemptResult[] = [];
      ctl.onResult((r) => results.push(r));
      ctl.ask('q1', null as unknown as string);
      ctl.start('es');
      await flush();
      engine.handlers!.onAudioStart();
      engine.handlers!.onSpeechStart();
      await flush();
      expect(ctl.state.phase).toBe('capturing');
      return { ctl, engine, results };
    }
    it('pide al reconocedor que cierre y evalúa lo que entregó', async () => {
      const { ctl, engine, results } = await readyStreaming();
      const h = engine.handlers!;
      ctl.finishSpeaking();
      expect(engine.stops).toBe(1);
      h.onResult({ kind: 'transcript', alternatives: [{ text: 'lo' }] });
      h.onEnd();
      await flush();
      expect(results).toHaveLength(1);
      expect(results[0].outcome.kind).toBe('transcript');
      expect(engine.starts).toHaveLength(1); // no se reabrió solo
    });
    it('si el reconocedor cierra sin resultado, se evalúa como «sin voz» y no queda escuchando', async () => {
      const { ctl, engine, results } = await readyStreaming();
      const h = engine.handlers!;
      ctl.finishSpeaking();
      h.onEnd();
      await flush();
      expect(results).toHaveLength(1);
      expect(results[0].outcome.kind).toBe('no-speech');
      expect(engine.starts).toHaveLength(1);
    });
    it('si el navegador no responde, se cierra igual al poco tiempo', async () => {
      const { ctl, results } = await readyStreaming();
      vi.useFakeTimers();
      try {
        ctl.finishSpeaking();
        await vi.advanceTimersByTimeAsync(3000);
        expect(results).toHaveLength(1);
        expect(results[0].outcome.kind).toBe('no-speech');
      } finally { vi.useRealTimers(); }
    });
    it('«Empezar de nuevo» reinicia el reconocedor y descarta lo anterior', async () => {
      const { ctl, engine, results } = await readyStreaming();
      ctl.restartCapture();
      await flush();
      expect(engine.starts).toHaveLength(2);
      expect(ctl.state.phase).toBe('ready');
      expect(results).toHaveLength(0);
    });
  });
});
