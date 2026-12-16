/**
 * Formato del manifiesto de audio para el banco de pruebas (sintético o privado).
 * Para audio real de chicos: guardá los WAV en bench/private/ (ignorado por git) y un manifest.json
 * con este formato. No pongas nombres reales: usá códigos de hablante (p. ej. «h03»).
 */
import type { GameId } from '../../src/core/types';
import type { Lang } from '../../src/core/normalize';

export type Truth = 'correct' | 'incorrect' | 'no-speech';

export interface ManifestEntry {
  /** Archivo relativo al manifiesto. */
  file: string;
  lang: Lang;
  game: GameId;
  /** ID del ítem del juego (p. ej. «picture-es-1-03»): define la respuesta esperada. */
  itemId: string;
  /** Etiqueta humana: ¿la respuesta dicha es correcta, equivocada o no hay voz? */
  truth: Truth;
  /** Lo que realmente se dijo (transcripción humana de referencia). */
  said: string;
  /** Condición de grabación: «tranquilo», «bajito», «ruido-tv», «pausas»… */
  condition: string;
  /** Código de hablante (sin nombres). Separar ajuste/prueba por hablante. */
  speaker: string;
  split: 'tune' | 'test';
  /** Dispositivo o navegador (opcional, para reportar por equipo). */
  device?: string;
  /** Momento en que se abre la escucha (ms). Antes: ambiente para estimar ruido. 0 si no se conoce. */
  armAtMs?: number;
  /** Inicio/fin de la voz en el clip (ms), si se conoce. Permite medir cortes. */
  speechStartMs: number | null;
  speechEndMs: number | null;
  synthetic?: boolean;
}

export interface Manifest { kind: string; generator?: string; note?: string; entries: ManifestEntry[] }
