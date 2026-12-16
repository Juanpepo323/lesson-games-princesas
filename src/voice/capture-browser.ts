/**
 * CaptureController del navegador: getUserMedia + AudioWorklet → tramas de 20 ms a 16 kHz.
 * Informa los ajustes EFECTIVOS de la pista (pedir una restricción no garantiza que se aplique).
 */
import type { MicProfile } from '../state/schema';
import type { AudioInput } from './controller';
import { Resampler } from './dsp';
import { FRAME } from './vad';

export const MIC_CONSTRAINTS: Record<MicProfile, MediaTrackConstraints> = {
  // Procesada: cancelación de eco imprescindible para que la narración no se oiga a sí misma.
  procesada: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  // Cruda: sin procesamiento del navegador (útil para comparar; la narración puede filtrarse).
  cruda: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  // Solo ganancia: sin supresión de ruido (algunos supresores recortan voces agudas o suaves).
  'solo-ganancia': { echoCancellation: true, noiseSuppression: false, autoGainControl: true },
};

function mapError(e: unknown): Error & { code: string } {
  const name = (e as { name?: string })?.name ?? '';
  const code = name === 'NotAllowedError' || name === 'PermissionDeniedError' ? 'permission-denied'
    : name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError' ? 'no-microphone'
    : name === 'SecurityError' ? 'insecure-context'
    : 'audio-capture';
  return Object.assign(new Error(String((e as Error)?.message ?? e)), { code });
}

export class BrowserAudioInput implements AudioInput {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private sink: GainNode | null = null;
  private generation = 0;

  async open(profile: MicProfile, onFrame: (f: Float32Array) => void) {
    this.close();
    const gen = ++this.generation;
    if (typeof window !== 'undefined' && !window.isSecureContext) throw Object.assign(new Error('Se necesita HTTPS o localhost'), { code: 'insecure-context' });
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('Sin getUserMedia'), { code: 'unsupported' });
    // El contexto se crea y se reanuda dentro del gesto del usuario (iOS/Safari lo exigen).
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    void ctx.resume();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { ...MIC_CONSTRAINTS[profile], channelCount: 1 }, video: false });
    } catch (e) {
      this.close();
      throw mapError(e);
    }
    if (gen !== this.generation) { stream.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error('cancelado'), { code: 'aborted' }); }
    this.stream = stream;
    const track = stream.getAudioTracks()[0];
    const settings = { ...(track.getSettings?.() ?? {}), contextSampleRate: ctx.sampleRate, label: track.label ? 'micrófono' : '' } as Record<string, unknown>;
    if (ctx.state !== 'running') await ctx.resume().catch(() => undefined);
    const source = ctx.createMediaStreamSource(stream);
    this.source = source;
    const resampler = new Resampler(ctx.sampleRate, 16000);
    let acc = new Float32Array(0);
    const handle = (chunk: Float32Array) => {
      if (gen !== this.generation) return;
      const r = resampler.process(chunk);
      const merged = new Float32Array(acc.length + r.length);
      merged.set(acc); merged.set(r, acc.length);
      let off = 0;
      while (merged.length - off >= FRAME) { onFrame(merged.slice(off, off + FRAME)); off += FRAME; }
      acc = merged.slice(off);
    };
    // Salida silenciosa: algunos navegadores no procesan nodos sin destino.
    const sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination); this.sink = sink;
    try {
      await ctx.audioWorklet.addModule(new URL('mic-worklet.js', document.baseURI).href);
      const node = new AudioWorkletNode(ctx, 'mic-capture', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
      node.port.onmessage = (ev: MessageEvent<Float32Array>) => handle(ev.data);
      source.connect(node); node.connect(sink);
      this.node = node;
    } catch {
      // Respaldo para navegadores sin AudioWorklet.
      const sp = ctx.createScriptProcessor(1024, 1, 1);
      sp.onaudioprocess = (ev) => handle(new Float32Array(ev.inputBuffer.getChannelData(0)));
      source.connect(sp); sp.connect(sink);
      this.node = sp;
    }
    return { settings };
  }

  close() {
    this.generation++;
    try { this.source?.disconnect(); } catch { /* ya desconectado */ }
    try { this.node?.disconnect(); } catch { /* idem */ }
    if (this.node && 'port' in this.node) this.node.port.onmessage = null;
    try { this.sink?.disconnect(); } catch { /* idem */ }
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null; this.stream = null; this.node = null; this.source = null; this.sink = null;
  }
}
