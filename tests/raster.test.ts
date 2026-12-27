import { describe, expect, it } from 'vitest';
import { ANCHORS, ITEM_PLACE, FRAME, placeSticker, rasterFor } from '../src/art/raster';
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
    // Todo objeto con dibujo (no «Sin accesorio») tiene una ubicación prevista para cuando llegue su imagen.
    for (const c of CATALOG) if (c.slot !== 'dress' && c.id !== 'none') expect(ITEM_PLACE[c.id], c.id).toBeDefined();
  });

  it('con imagen del vestido usa el arte; sin imagen, el dibujo vectorial', () => {
    const art = rasterFor('luna', { dress: 'lilac', crown: 'tiara', extra: 'wand' });
    expect(art?.base).toMatch(/arte\/luna__lilac\.webp$/);
    expect(art?.front.map((s) => s.id).sort()).toEqual(['tiara', 'wand']);
    expect(rasterFor('luna', { dress: 'aurora', crown: 'tiara', extra: 'wand' })).toBeNull();
    // Una corona sin imagen todavía no se dibuja, pero el personaje sí.
    expect(rasterFor('luna', { dress: 'lilac', crown: 'bow', extra: 'none' })?.front).toEqual([]);
  });

  it('la corona apoya sobre la cabeza y la varita queda en la mano, dentro del cuadro', () => {
    const a = ANCHORS.luna!;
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
