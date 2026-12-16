/**
 * Contrato de voz: proveedores intercambiables y resultados tipados.
 * La confianza del proveedor (confidence) es un campo distinto de la similitud 0,70 del evaluador.
 */
import type { Locale } from '../core/normalize';

export type TechnicalCode =
  | 'permission-denied'
  | 'no-microphone'
  | 'insecure-context'
  | 'audio-capture'
  | 'model-load-failed'
  | 'model-timeout'
  | 'transcription-timeout'
  | 'transcription-failed'
  | 'network'
  | 'not-configured'
  | 'rate-limited'
  | 'unsupported'
  | 'aborted';

export type VoiceOutcome =
  | { kind: 'transcript'; alternatives: Array<{ text: string; confidence?: number }> }
  | { kind: 'no-speech' }
  | { kind: 'unintelligible' }
  | { kind: 'technical-error'; code: TechnicalCode; message?: string };

export interface CaptureQuality {
  /** RMS del segmento antes del refuerzo de volumen (0–1). */
  rms: number;
  peak: number;
  clipped: boolean;
  /** Ganancia aplicada antes del ASR. */
  gain: number;
  /** Duración de voz detectada dentro del segmento. */
  voicedMs: number;
  /** El segmento llegó al tope de duración (posible corte de final). */
  hitMaxDuration: boolean;
  /** La voz ya estaba presente al comienzo del búfer previo (posible corte de inicio). */
  speechAtPrerollStart: boolean;
}

export interface AttemptResult {
  sessionId: string;
  questionId: string;
  attemptId: string;
  language: Locale;
  engine: string;
  timings: { captureMs: number; transcriptionMs: number; coldStart: boolean };
  quality?: CaptureQuality;
  outcome: VoiceOutcome;
}

export interface AudioSegment {
  /** PCM mono 16 kHz, float32 en [-1, 1], ya con refuerzo de volumen. */
  samples: Float32Array;
  sampleRate: 16000;
  quality: CaptureQuality;
  /** ms desde que empezó la voz hasta que se cerró el segmento. */
  captureMs: number;
}

export interface TranscribeRequest {
  segment: AudioSegment;
  locale: Locale;
  signal: AbortSignal;
}

/** Proveedor que transcribe segmentos capturados por la app (Whisper local, servidor). */
export interface SegmentTranscriber {
  readonly kind: 'segment';
  readonly id: string;
  /** Texto para la UI: «en este dispositivo» o «mediante un servicio». */
  readonly where: 'dispositivo' | 'servicio';
  prepare(locale: Locale, signal: AbortSignal, onProgress?: (p: { loaded: number; total: number; file?: string }) => void): Promise<void>;
  readonly ready: boolean;
  transcribe(req: TranscribeRequest): Promise<VoiceOutcome>;
  dispose(): void;
}

/** Proveedor que captura y reconoce por su cuenta (Web Speech API). */
export interface StreamingRecognizer {
  readonly kind: 'streaming';
  readonly id: string;
  readonly where: 'dispositivo' | 'servicio';
  start(locale: Locale, handlers: StreamingHandlers): void;
  stop(): void;
  abort(): void;
}

export interface StreamingHandlers {
  onAudioStart(): void;
  onSpeechStart(): void;
  onResult(outcome: VoiceOutcome): void;
  onEnd(): void;
  onError(code: TechnicalCode | 'no-speech', message?: string): void;
}

export type VoiceEngine = SegmentTranscriber | StreamingRecognizer;
