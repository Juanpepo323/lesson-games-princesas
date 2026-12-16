/**
 * Modelos Whisper (Transformers.js 4.3.2) para la ruta local. Se descargan del Hub de Hugging Face
 * la primera vez y el navegador los guarda en caché: NO hay funcionamiento offline garantizado.
 * Ninguno está afinado para voces infantiles.
 */
import type { ModelChoice } from '../state/schema';

export interface WhisperModelSpec { repo: string; revision?: string; approxMB: number; label: string }

export const WHISPER_MODELS: Record<ModelChoice, WhisperModelSpec> = {
  // El mismo modelo y revisión que la base, para que la comparación sea justa.
  'whisper-base': { repo: 'Xenova/whisper-base', revision: '64da57285918e20ea79ea5c88eed7197933abaa8', approxMB: 80, label: 'Whisper base (rápido, ~80 MB)' },
  'whisper-small': { repo: 'onnx-community/whisper-small', approxMB: 250, label: 'Whisper small (más preciso, ~250 MB)' },
};
