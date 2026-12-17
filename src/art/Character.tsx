/** Dibuja al personaje con el arte de su mundo (princesa o superhéroe). */
import { worldOf, type DollId, type Slot } from '../state/wardrobe';
import { Doll } from './Doll';
import { Hero } from './Hero';

interface Props { doll: DollId; outfit: Record<Slot, string>; size?: number; title?: string }

export function Character(props: Props) {
  return worldOf(props.doll) === 'heroes' ? <Hero {...props} /> : <Doll {...props} />;
}
