import { describe, expect, it } from 'vitest';
import { ANCHORS, ITEM_PLACE, FRAME, hasDressArt, hasItemArt, placeSticker, rasterFor } from '../src/art/raster';
import manifest from '../src/art/arte-manifest.json';
import { CATALOG, DOLLS } from '../src/state/wardrobe';

describe('arte en imágenes', () => {
  it('cada imagen de personaje del manifiesto tiene puntos de referencia y un vestido que existe', () => {
    for (const key of Object.keys(manifest.characters)) {
      const [doll, dress] = key.split('__');
      expect(DOLLS.some((d) => d.id === doll), key).toBe(true);
      expect(ANCHORS[doll as keyof typeof ANCHORS], key).toBeDefined();
      expect(CATALOG.find((c) => c.id === dress)?.slot, key).toBe('dress');
    }
  });

  it('cada figurita del manifiesto es un objeto del catálogo con ubicación definida', () => {
    for (const id of Object.keys(manifest.items)) {
      expect(CATALOG.find((c) => c.id === id), id).toBeDefined();
      expect(ITEM_PLACE[id], id).toBeDefined();
    }
    // Todo lo que está a la venta tiene imagen: las figuritas, la suya; los vestidos y trajes, al menos
    // un personaje de su mundo con él (no quedan prendas con el dibujo vectorial viejo).
    for (const c of CATALOG) {
      if (c.id === 'none' || c.id === 'head-none') continue;
      if (c.slot === 'dress') expect(Object.keys(manifest.characters).some((k) => k.endsWith(`__${c.id}`)), c.id).toBe(true);
      else expect(hasItemArt(c.id) && !!ITEM_PLACE[c.id], c.id).toBe(true);
    }
    // Cada personaje tiene imagen con el vestido o traje inicial de su mundo (salvo los que esperan la suya).
    for (const d of DOLLS) expect(Object.keys(manifest.characters).some((k) => k.startsWith(`${d.id}__`)), d.id).toBe(true);
  });

  it('usa la imagen del vestido; si al personaje le falta, lo muestra con otro de los suyos', () => {
    const art = rasterFor('luna', { dress: 'lilac', crown: 'tiara', extra: 'wand' });
    expect(art?.base).toMatch(/arte\/luna__lilac\.webp$/);
    expect(art?.front.map((s) => s.id).sort()).toEqual(['tiara', 'wand']);
    expect(rasterFor('luna', { dress: 'aurora', crown: 'bow', extra: 'none' })?.base).toMatch(/luna__aurora\.webp$/);
    // Sol todavía no tiene imagen con el vestido remendado: se la ve con el aurora.
    expect(hasDressArt('sol', 'lilac')).toBe(false);
    expect(rasterFor('sol', { dress: 'lilac', crown: 'bow', extra: 'none' })?.base).toMatch(/sol__aurora\.webp$/);
    // Un objeto sin imagen no se dibuja, pero el personaje sí.
    expect(rasterFor('luna', { dress: 'lilac', crown: 'sin-imagen', extra: 'none' })?.front).toEqual([]);
  });

  it('el casco deja la cara a la vista: el hueco queda a la altura de los ojos', () => {
    for (const d of DOLLS) {
      const a = ANCHORS[d.id];
      const h = placeSticker('casco-estelar', a)!;
      expect(h.width, d.id).toBeGreaterThanOrEqual(a.hairW);
      expect(h.top, d.id).toBeLessThan(a.eyeY);
      expect(h.top + h.height, d.id).toBeGreaterThan(a.eyeY);
    }
  });

  it('la corona apoya sobre la cabeza y la varita queda en la mano, dentro del cuadro', () => {
    const a = ANCHORS.luna;
    const t = placeSticker('tiara', a)!;
    expect(t.top + t.height).toBeGreaterThan(a.crownBottom);
    expect(t.top + t.height).toBeLessThan(a.eyeY);
    expect(Math.abs(t.left + t.width / 2 - a.centerX)).toBeLessThan(1);
    const w = placeSticker('wand', a)!;
    expect(w.left).toBeLessThan(a.hand[0]);
    expect(w.left + w.width).toBeGreaterThan(a.hand[0]);
    expect(w.top).toBeLessThan(a.hand[1]);
    expect(w.top + w.height).toBeGreaterThan(a.hand[1]);
    for (const s of [t, w]) {
      expect(s.left).toBeGreaterThanOrEqual(0);
      expect(s.left + s.width).toBeLessThanOrEqual(FRAME.w);
      expect(s.top).toBeGreaterThanOrEqual(0);
    }
  });
});
