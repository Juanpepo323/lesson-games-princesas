#!/usr/bin/env python3
"""
Prepara el arte generado (Nano Banana u otro) para el juego.

Entrada: arte/originales/<nombre>.(jpg|png), con fondo blanco liso.
  - Personajes: <personaje>__<vestido>.jpg (ej. luna__lilac.jpg), cuadro vertical 2:3.
  - Figuritas: <id>.jpg (ej. tiara.jpg), cuadradas.
Salida: public/arte/<nombre>.webp con fondo transparente, y src/art/arte-manifest.json
con las imágenes disponibles y su tamaño (el juego usa el dibujo vectorial para lo que falte).
Dónde va cada corona o accesorio sobre cada personaje: src/art/raster.ts.

Recorte del fondo: se vuelve transparente el blanco conectado con el borde de la imagen
(lo blanco encerrado por contornos, como ojos o brillos, se conserva). El borde se suaviza
según cuán blanco es cada píxel, y se quita el tinte blanco del borde.

Los personajes conservan el cuadro completo (no se recortan) para que coronas y accesorios
caigan siempre en el mismo lugar en todos los vestidos de un mismo personaje.

Uso: python3 scripts/arte.py   (requiere numpy, scipy y Pillow)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'arte' / 'originales'
OUT = ROOT / 'public' / 'arte'
MANIFEST = ROOT / 'src' / 'art' / 'arte-manifest.json'

CHAR_SIZE = (600, 900)   # cuadro 2:3 de los personajes
STICKER_MAX = 420        # lado mayor de las figuritas
WHITE_CONNECT = 228      # píxel «casi blanco» para unir el fondo con el borde
ALPHA_FULL = 200         # desde este valor (mínimo de R,G,B) hacia abajo, opaco
ALPHA_ZERO = 248         # desde este valor hacia arriba, transparente
HOLE_MIN_AREA = 300      # hueco blanco encerrado mínimo (en píxeles del original) para quitarlo
HOLE_MIN_WHITE = 249


def cutout(img: Image.Image) -> Image.Image:
    rgb = np.asarray(img.convert('RGB')).astype(np.float32)
    mn = rgb.min(axis=2)
    near_white = mn >= WHITE_CONNECT
    labels, _ = ndimage.label(near_white)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    bg = np.isin(labels, border[border > 0])
    # Huecos encerrados de blanco puro (entre mechones de pelo, entre brazo y cuerpo) también son
    # fondo. Ojos y dientes no son blanco puro en estos dibujos (tienen sombra), así que se conservan.
    sat = rgb.max(axis=2) - mn
    for i, sl in enumerate(ndimage.find_objects(labels), 1):
        if sl is None or i in border:
            continue
        m = labels[sl] == i
        if m.sum() >= HOLE_MIN_AREA and mn[sl][m].mean() >= HOLE_MIN_WHITE and sat[sl][m].mean() < 3:
            bg[sl] |= m
    # Banda alrededor del fondo: ahí el borde del dibujo se mezcla con el blanco.
    band = ndimage.binary_dilation(bg, iterations=3)
    soft = np.clip((ALPHA_ZERO - mn) / (ALPHA_ZERO - ALPHA_FULL), 0, 1)
    alpha = np.where(band, soft, 1.0)
    # Quitar el tinte blanco: c = (c_obs - (1 - a) * 255) / a
    a = alpha[..., None]
    safe = np.maximum(a, 1e-3)
    fixed = np.where(a > 0, (rgb - (1 - a) * 255) / safe, 0)
    out = np.dstack([np.clip(fixed, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, dict[str, list[int]]] = {'characters': {}, 'items': {}}
    files = sorted([p for p in SRC.glob('*') if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp')])
    if not files:
        print(f'No hay imágenes en {SRC}')
        return 1
    for p in files:
        name = p.stem
        im = cutout(Image.open(p))
        if '__' in name:
            im = im.resize(CHAR_SIZE, Image.LANCZOS)
            manifest['characters'][name] = list(im.size)
        else:
            bbox = im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()
            if bbox:
                im = im.crop(bbox)
            im.thumbnail((STICKER_MAX, STICKER_MAX), Image.LANCZOS)
            manifest['items'][name] = list(im.size)
        dest = OUT / f'{name}.webp'
        im.save(dest, 'WEBP', quality=86, method=6)
        print(f'{name}: {im.size[0]}×{im.size[1]} · {dest.stat().st_size // 1024} KB')
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
    return 0


if __name__ == '__main__':
    sys.exit(main())
