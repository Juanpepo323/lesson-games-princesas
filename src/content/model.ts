import type { Lang } from '../core/normalize';
import type { Expected, GameId } from '../core/types';

export type MathVisual =
  | { type: 'count'; emoji: string; n: number }
  | { type: 'add'; emoji: string; a: number; b: number }
  | { type: 'sub'; emoji: string; a: number; b: number }
  | { type: 'base10'; a: number; b: number; op: '+' | '−' }
  | { type: 'groups'; emoji: string; groups: number; per: number }
  | { type: 'share'; emoji: string; total: number; groups: number }
  | { type: 'steps'; emoji?: string };

export type Display =
  | { type: 'picture'; emojis: string[]; layout?: 'single' | 'group' | 'pair' }
  | { type: 'text'; text: string; case: 'upper' | 'lower' | 'sentence' }
  | { type: 'math'; expression: string; visual?: MathVisual };

export interface Item {
  id: string;
  game: GameId;
  lang: Lang;
  stage: number;
  /** Dificultad dentro de la etapa: 1 fácil, 2 media, 3 difícil (para adaptar). */
  difficulty: 1 | 2 | 3;
  display: Display;
  /** Lo que dice la narración. Nunca contiene la respuesta. */
  narration: string;
  expected: Expected;
  /** Respuesta para mostrar después de resolver o en modo adulto. */
  answerLabel: string;
  /** Pistas graduales (se registran como ayuda). Ninguna dice la respuesta completa. */
  hints: string[];
  /** Solo lectura: ejemplo de pronunciación voluntario (marca ayuda). */
  example?: string;
}

export interface StageDef {
  game: GameId;
  stage: number;
  skill: string;
  title: Record<Lang, string>;
  description: string;
  prerequisites: number[];
}
