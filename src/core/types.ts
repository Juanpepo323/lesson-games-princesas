import type { Lang } from './normalize';

export type GameId = 'picture' | 'reading' | 'math';

/** Lo que el niño tiene que decir, en forma evaluable. */
export type Expected =
  | {
      kind: 'word';
      /** Respuestas válidas (sinónimos, variantes regionales). Pueden tener varias palabras. */
      accepted: string[];
      /** Pares mínimos y confusiones conocidas: nunca se aceptan. */
      distractors?: string[];
    }
  | {
      kind: 'slots';
      /** Cada ranura debe aparecer una vez (en cualquier orden); cada una tiene alias. */
      slots: SlotSpec[];
      /** Palabras opcionales permitidas además de las ranuras («nena», «está»...). */
      optional?: string[];
      distractors?: string[];
    }
  | {
      kind: 'phrase';
      /** Palabras de la frase, en orden. */
      words: string[];
    }
  | { kind: 'number'; value: number; /** Operandos de la consigna, para detectar que se repite la cuenta. */ operands?: number[] };

export type SlotSpec = { aliases: string[] } | { number: number };

export type Verdict = 'correct' | 'incorrect' | 'unclear' | 'no-speech' | 'technical';

export interface Alternative { text: string; confidence?: number }

export interface EvalInput {
  alternatives: Alternative[];
  source: 'voice' | 'typed';
  /** Texto que acaba de decir la narración (para detectar que se escuchó a sí misma). */
  lastNarration?: string;
}

export interface EvalResult {
  verdict: Verdict;
  /** Código estable del motivo (para pruebas y estadísticas). */
  reason: string;
  /** Lo que se oyó (primera alternativa, sin normalizar). */
  heard: string;
  /** Texto normalizado usado en la comparación. */
  compared: string;
  /** Similitud de caracteres 0–1 con la mejor respuesta admitida (no es confianza del ASR). */
  similarity?: number;
  /** Confianza informada por el proveedor ASR, si existe. Campo distinto de similarity. */
  providerConfidence?: number;
  matched?: string;
  /** Índice de la alternativa que decidió. */
  alternativeIndex?: number;
  /** Detalle para frases: palabras omitidas, cambiadas o agregadas. */
  phrase?: { omitted: string[]; substituted: Array<{ expected: string; heard: string }>; inserted: string[]; repeated: string[] };
  /** Número interpretado en matemática. */
  number?: number;
}

export interface EvalContext {
  lang: Lang;
  game: GameId;
  /** Palabras conocidas del juego/idioma: si se oye una de ellas que no es la respuesta, es un error claro. */
  lexicon: ReadonlySet<string>;
}
