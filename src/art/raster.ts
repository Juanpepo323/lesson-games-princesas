/**
 * Arte en imágenes (generado aparte y procesado con scripts/arte.py).
 *
 * Cada personaje se dibuja en un cuadro fijo de 600×900 con la misma pose en todos sus
 * vestidos; coronas y accesorios son figuritas sueltas que se ubican con los puntos de
 * referencia de abajo (medidos sobre la imagen inicial de cada personaje).
 * Lo que no tiene imagen sigue usando el dibujo vectorial (Doll.tsx / Hero.tsx).
 */
import manifest from './arte-manifest.json';
import type { DollId, Slot } from '../state/wardrobe';

export const FRAME = { w: 600, h: 900 } as const;

/** Puntos de referencia en píxeles del cuadro 600×900. */
export interface CharAnchors {
  /** Centro de la cara (x) y altura de los ojos (y). */
  centerX: number;
  eyeY: number;
  /** Ancho de la cara: escala de las figuritas. */
  faceW: number;
  /** Dónde apoya la corona (borde inferior). */
  crownBottom: number;
  /** Palma de la mano abierta (lado derecho de la imagen). */
  hand: [number, number];
  /** Mano del otro lado (izquierdo de la imagen), para un escudo. */
  hand2: [number, number];
  /** Altura del piso (suela de los zapatos). */
  floorY: number;
}

export const ANCHORS: Partial<Record<DollId, CharAnchors>> = {
  luna: { centerX: 297, eyeY: 182, faceW: 140, crownBottom: 106, hand: [472, 474], hand2: [176, 510], floorY: 835 },
  mila: { centerX: 297, eyeY: 211, faceW: 140, crownBottom: 112, hand: [474, 496], hand2: [178, 530], floorY: 838 },
  rayo: { centerX: 299, eyeY: 200, faceW: 130, crownBottom: 112, hand: [476, 482], hand2: [190, 545], floorY: 840 },
  cometa: { centerX: 296, eyeY: 195, faceW: 128, crownBottom: 118, hand: [476, 474], hand2: [188, 535], floorY: 835 },
};

export type Place = 'crown' | 'eyes' | 'hand' | 'hand2' | 'ground' | 'shoulder' | 'back';

/**
 * Cómo se ubica cada figurita. `scale` es relativo al ancho de la cara (para coronas y
 * máscaras, el ancho; para lo que se sostiene o acompaña, la altura). `hold` = altura
 * relativa (0 arriba, 1 abajo) del punto que queda en la mano. `sink` = cuánto se hunde
 * la corona en el pelo (fracción de su altura).
 */
export const ITEM_PLACE: Record<string, { place: Place; scale: number; hold?: number; sink?: number }> = {
  // Princesas
  bow: { place: 'crown', scale: 0.7, sink: 0.3 },
  tiara: { place: 'crown', scale: 1.2, sink: 0.35 },
  'flowers-crown': { place: 'crown', scale: 1.3, sink: 0.35 },
  ruby: { place: 'crown', scale: 1.05, sink: 0.25 },
  helmet: { place: 'crown', scale: 1.5, sink: 0.45 },
  moon: { place: 'crown', scale: 1.1, sink: 0.25 },
  star: { place: 'crown', scale: 1.15, sink: 0.25 },
  wand: { place: 'hand', scale: 1.6, hold: 0.78 },
  flowers: { place: 'hand', scale: 1.1, hold: 0.85 },
  map: { place: 'hand', scale: 0.9, hold: 0.8 },
  bag: { place: 'hand', scale: 0.9, hold: 0.15 },
  lantern: { place: 'hand', scale: 1.0, hold: 0.08 },
  owl: { place: 'shoulder', scale: 0.85 },
  dragon: { place: 'ground', scale: 1.4 },
  // Superhéroes
  'antifaz-carton': { place: 'eyes', scale: 1.2 },
  antifaz: { place: 'eyes', scale: 1.25 },
  'vincha-rayo': { place: 'crown', scale: 1.15, sink: 0.6 },
  'casco-piloto': { place: 'crown', scale: 1.35, sink: 0.7 },
  mascara: { place: 'eyes', scale: 1.4 },
  'casco-espacial': { place: 'eyes', scale: 2.3 },
  'casco-estelar': { place: 'crown', scale: 1.45, sink: 0.6 },
  escudo: { place: 'hand2', scale: 1.3, hold: 0.5 },
  comunicador: { place: 'hand2', scale: 0.6, hold: 0.5 },
  brujula: { place: 'hand', scale: 0.8, hold: 0.6 },
  'mochila-cohete': { place: 'back', scale: 2.4 },
  'perro-capa': { place: 'ground', scale: 1.6 },
  robot: { place: 'ground', scale: 1.7 },
  aguila: { place: 'shoulder', scale: 1.3 },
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

/**
 * Arte en imágenes para este personaje y conjunto, o null si falta la imagen del vestido/traje
 * (entonces se usa el dibujo vectorial). Coronas y accesorios sin imagen todavía no se dibujan.
 */
export function rasterFor(doll: DollId, outfit: Record<Slot, string>): RasterArt | null {
  const key = `${doll}__${outfit.dress}`;
  const a = ANCHORS[doll];
  if (!M.characters[key] || !a) return null;
  const stickers = [outfit.crown, outfit.extra].map((id) => placeSticker(id, a)).filter((s): s is Sticker => !!s);
  return { base: artUrl(key), back: stickers.filter((s) => s.place === 'back'), front: stickers.filter((s) => s.place !== 'back') };
}
