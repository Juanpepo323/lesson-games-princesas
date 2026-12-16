import type { Lang } from '../core/normalize';
import type { GameId } from '../core/types';
import type { Item, StageDef } from './model';
import { PICTURE_STAGES, pictureItems, pictureLexicon } from './pictures';
import { READING_STAGES, readingItems, readingLexicon } from './reading';
import { MATH_STAGES, mathItems } from './math';

export type { Item, StageDef } from './model';

export const GAMES: GameId[] = ['picture', 'reading', 'math'];
export const LANGS: Lang[] = ['es', 'en'];

export const GAME_TITLES: Record<GameId, { title: string; subtitle: string; icon: string }> = {
  picture: { title: '¿Qué ves?', subtitle: 'Nombrá lo que aparece', icon: '🔭' },
  reading: { title: 'Leé en voz alta', subtitle: 'Palabras, frases y oraciones', icon: '📜' },
  math: { title: 'Hacé la cuenta', subtitle: 'Contar, sumar, repartir', icon: '🧮' },
};

export const STAGES: Record<GameId, StageDef[]> = { picture: PICTURE_STAGES, reading: READING_STAGES, math: MATH_STAGES };

const itemCache = new Map<string, Item[]>();
export function getItems(game: GameId, lang: Lang): Item[] {
  const key = `${game}:${lang}`;
  let items = itemCache.get(key);
  if (!items) {
    items = game === 'picture' ? pictureItems(lang) : game === 'reading' ? readingItems(lang) : mathItems(lang);
    itemCache.set(key, items);
  }
  return items;
}

export function getStageItems(game: GameId, lang: Lang, stage: number): Item[] {
  return getItems(game, lang).filter((i) => i.stage === stage);
}

export function getItem(id: string): Item | undefined {
  const [game, lang] = id.split('-') as [GameId, Lang];
  return getItems(game, lang).find((i) => i.id === id);
}

const lexCache = new Map<string, Set<string>>();
export function getLexicon(game: GameId, lang: Lang): Set<string> {
  const key = `${game}:${lang}`;
  let lex = lexCache.get(key);
  if (!lex) {
    lex = new Set(game === 'picture' ? pictureLexicon(lang) : game === 'reading' ? readingLexicon(lang) : []);
    lexCache.set(key, lex);
  }
  return lex;
}
