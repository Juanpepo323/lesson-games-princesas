/**
 * Elige y reutiliza el motor de voz según la configuración (el modelo local se carga una sola vez).
 *  auto    → Whisper local (base). Si no puede cargar, la sesión ofrece el motor del navegador o escribir.
 *  local   → Whisper local con el modelo elegido.
 *  browser → Web Speech API (si existe).
 *  server  → /api/transcribe (requiere el servidor con un proveedor configurado).
 */
import type { EngineChoice, ModelChoice } from '../state/schema';
import { ServerEngine, WebSpeechEngine, WhisperLocalEngine, webSpeechAvailable } from './engines';
import type { VoiceEngine } from './types';

const cache = new Map<string, VoiceEngine>();

export function resolveEngine(choice: EngineChoice, model: ModelChoice): VoiceEngine {
  // Automático: el reconocedor del sistema (Google en Android/Chrome, Apple en iPhone/Safari) cuando existe,
  // como hace Duolingo; si no, Whisper en el dispositivo.
  if (choice === 'auto') return resolveEngine(webSpeechAvailable() ? 'browser' : 'local', 'whisper-base');
  const key = choice === 'local' ? `local:${model}` : choice;
  const hit = cache.get(key);
  if (hit) return hit;
  let e: VoiceEngine;
  if (choice === 'browser') e = new WebSpeechEngine();
  else if (choice === 'server') e = new ServerEngine();
  else e = new WhisperLocalEngine(model);
  cache.set(key, e);
  return e;
}

export function fallbackEngine(): VoiceEngine | null {
  return webSpeechAvailable() ? resolveEngine('browser', 'whisper-base') : null;
}

export function engineLabel(e: VoiceEngine): string {
  if (e.id.startsWith('local:')) return 'Whisper en este dispositivo';
  if (e.id === 'servidor') return 'Servicio de reconocimiento (servidor)';
  return 'Reconocimiento del navegador';
}
