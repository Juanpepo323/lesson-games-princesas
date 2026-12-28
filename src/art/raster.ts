/**
 * Arte en imágenes (generado aparte y procesado con scripts/arte.py).
 *
 * Cada personaje se dibuja en un cuadro fijo de 600×900 con la misma pose en todos sus
 * vestidos; coronas y accesorios son figuritas sueltas que se ubican con los puntos de
 * referencia de abajo (medidos sobre las imágenes de cada personaje: coinciden en todos sus
 * vestidos). Si a un personaje le falta la imagen de un vestido, se lo muestra con otro de sus
 * vestidos; el dibujo vectorial (Doll.tsx / Hero.tsx) queda solo por si una imagen no carga.
 */
import manifest from './arte-manifest.json';
import { DEFAULT_OUTFITS, worldOf, type DollId, type Slot } from '../state/wardrobe';

export const FRAME = { w: 600, h: 900 } as const;

/** Puntos de referencia en píxeles del cuadro 600×900. */
export interface CharAnchors {
  /** Centro de la cara (x) y altura de los ojos (y). */
  centerX: number;
  eyeY: number;
  /** Ancho de la cara: escala de las figuritas. */
  faceW: number;
  /** Ancho del pelo a la altura de la cabeza (para cascos que lo cubren). */
  hairW: number;
  /** Dónde apoya la corona (borde inferior). */
  crownBottom: number;
  /** Palma de la mano abierta (lado derecho de la imagen). */
  hand: [number, number];
  /** Mano del otro lado (izquierdo de la imagen). */
  hand2: [number, number];
  /** Altura del piso (suela de los zapatos). */
  floorY: number;
}

export const ANCHORS: Record<DollId, CharAnchors> = {
  luna: { centerX: 298, eyeY: 182, faceW: 140, hairW: 176, crownBottom: 106, hand: [466, 472], hand2: [176, 510], floorY: 842 },
  mila: { centerX: 297, eyeY: 211, faceW: 140, hairW: 240, crownBottom: 112, hand: [466, 490], hand2: [178, 530], floorY: 841 },
  sol: { centerX: 300, eyeY: 182, faceW: 140, hairW: 176, crownBottom: 106, hand: [462, 472], hand2: [172, 520], floorY: 843 },
  rayo: { centerX: 299, eyeY: 200, faceW: 130, hairW: 181, crownBottom: 112, hand: [482, 476], hand2: [190, 545], floorY: 844 },
  cometa: { centerX: 298, eyeY: 194, faceW: 128, hairW: 145, crownBottom: 118, hand: [478, 475], hand2: [188, 535], floorY: 840 },
  volcan: { centerX: 300, eyeY: 213, faceW: 132, hairW: 213, crownBottom: 102, hand: [488, 490], hand2: [178, 572], floorY: 842 },
};

export type Place = 'crown' | 'eyes' | 'helmet' | 'hand' | 'hand2' | 'ground' | 'shoulder' | 'back';

/**
 * Cómo se ubica cada figurita. `scale` es relativo al ancho de la cara (para coronas y
 * máscaras, el ancho; para lo que se sostiene o acompaña, la altura). `hold` = altura
 * relativa (0 arriba, 1 abajo) del punto que queda en la mano. `sink` = cuánto se hunde
 * la corona en el pelo (fracción de su altura). Casco (`helmet`): cubre el pelo y el hueco
 * de la cara queda a la altura de los ojos (`eyeAt`, fracción de su altura).
 */
export const ITEM_PLACE: Record<string, { place: Place; scale: number; hold?: number; sink?: number; eyeAt?: number }> = {
  // Princesas
  bow: { place: 'crown', scale: 0.75, sink: 0.35 },
  tiara: { place: 'crown', scale: 1.2, sink: 0.35 },
  'flowers-crown': { place: 'crown', scale: 1.35, sink: 0.45 },
  ruby: { place: 'crown', scale: 1.0, sink: 0.25 },
  moon: { place: 'crown', scale: 1.15, sink: 0.3 },
  star: { place: 'crown', scale: 1.2, sink: 0.3 },
  wand: { place: 'hand', scale: 1.6, hold: 0.78 },
  flowers: { place: 'hand', scale: 1.3, hold: 0.8 },
  // Los dos mundos
  map: { place: 'hand', scale: 0.95, hold: 0.55 },
  lantern: { place: 'hand', scale: 1.2, hold: 0.06 },
  dragon: { place: 'ground', scale: 1.5 },
  'sombrero-safari': { place: 'helmet', scale: 1.3, eyeAt: 1.05 },
  'casco-piloto': { place: 'helmet', scale: 1.15, eyeAt: 0.52 },
  bolso: { place: 'hand2', scale: 1.0, hold: 0.25 },
  brujula: { place: 'hand', scale: 0.75, hold: 0.5 },
  buho: { place: 'shoulder', scale: 0.85 },
  'perro-capa': { place: 'ground', scale: 1.3 },
  // Superhéroes
  antifaz: { place: 'eyes', scale: 1.3 },
  'casco-estelar': { place: 'helmet', scale: 1.22, eyeAt: 0.6 },
  robot: { place: 'ground', scale: 1.6 },
  'antifaz-carton': { place: 'eyes', scale: 1.3 },
  'vincha-rayo': { place: 'helmet', scale: 0.85, eyeAt: 1.0 },
  comunicador: { place: 'hand2', scale: 0.75, hold: 0.55 },
};

const M = manifest as { characters: Record<string, number[]>; items: Record<string, number[]> };

export const artUrl = (name: string) => `${import.meta.env.BASE_URL}arte/${name}.webp`;

export function hasItemArt(id: string): boolean {
  return !!M.items[id];
}

export interface Sticker { id: string; src: string; place: Place; left: number; top: number; width: number; height: number }

/** Rectángulo de la figurita en píxeles del cuadro. */
export function placeSticker(id: string, a: CharAnchors): Sticker | null {
  const size = M.items[id];
  const spec = ITEM_PLACE[id];
  if (!size || !spec) return null;
  const ratio = size[1] / size[0]; // alto / ancho
  let width: number;
  let height: number;
  let left: number;
  let top: number;
  switch (spec.place) {
    case 'crown':
      width = a.faceW * spec.scale; height = width * ratio;
      left = a.centerX - width / 2; top = a.crownBottom - height * (1 - (spec.sink ?? 0.3));
      break;
    case 'eyes':
      width = a.faceW * spec.scale; height = width * ratio;
      left = a.centerX - width / 2; top = a.eyeY - height / 2;
      break;
    case 'helmet':
      width = Math.max(a.faceW * 1.5, a.hairW) * spec.scale; height = width * ratio;
      left = a.centerX - width / 2; top = a.eyeY - height * (spec.eyeAt ?? 0.6);
      break;
    case 'hand':
    case 'hand2': {
      const [hx, hy] = spec.place === 'hand' ? a.hand : a.hand2;
      height = a.faceW * spec.scale; width = height / ratio;
      left = hx - width / 2; top = hy - height * (spec.hold ?? 0.5);
      break;
    }
    case 'shoulder':
      height = a.faceW * spec.scale; width = height / ratio;
      left = a.centerX + a.faceW * 0.55; top = a.eyeY + a.faceW * 0.55 - height;
      break;
    case 'back':
      height = a.faceW * spec.scale; width = height / ratio;
      left = a.centerX - width / 2; top = a.eyeY + a.faceW * 0.6;
      break;
    case 'ground':
    default:
      height = a.faceW * spec.scale; width = height / ratio;
      left = Math.min(FRAME.w - width, a.hand[0] - width * 0.3); top = a.floorY - height;
      break;
  }
  return { id, src: artUrl(id), place: spec.place, left, top, width, height };
}

export interface RasterArt { base: string; back: Sticker[]; front: Sticker[] }

/** ¿Hay imagen de este personaje con este vestido o traje? */
export function hasDressArt(doll: DollId, dress: string): boolean {
  return !!M.characters[`${doll}__${dress}`];
}

/** Imagen del personaje con su vestido; si falta, con el inicial o con cualquiera de los suyos. */
function baseKey(doll: DollId, dress: string): string | null {
  const candidates = [dress, DEFAULT_OUTFITS[worldOf(doll)].dress];
  for (const d of candidates) if (hasDressArt(doll, d)) return `${doll}__${d}`;
  return Object.keys(M.characters).find((k) => k.startsWith(`${doll}__`)) ?? null;
}

/**
 * Arte en imágenes para este personaje y conjunto, o null si el personaje no tiene ninguna
 * imagen (entonces se usa el dibujo vectorial). Coronas y accesorios sin imagen no se dibujan.
 */
export function rasterFor(doll: DollId, outfit: Record<Slot, string>): RasterArt | null {
  const key = baseKey(doll, outfit.dress);
  const a = ANCHORS[doll];
  if (!key || !a) return null;
  const stickers = [outfit.crown, outfit.extra].map((id) => placeSticker(id, a)).filter((s): s is Sticker => !!s);
  return { base: artUrl(key), back: stickers.filter((s) => s.place === 'back'), front: stickers.filter((s) => s.place !== 'back') };
}
