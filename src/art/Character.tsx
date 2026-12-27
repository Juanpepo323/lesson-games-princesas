/**
 * Dibuja al personaje: con el arte en imágenes si existe para su vestido o traje
 * (src/art/raster.ts), si no con el dibujo vectorial de su mundo (princesa o superhéroe).
 */
import { useState } from 'react';
import { dollInfo, worldOf, type DollId, type Slot } from '../state/wardrobe';
import { Doll } from './Doll';
import { Hero } from './Hero';
import { FRAME, rasterFor, type Sticker } from './raster';

interface Props { doll: DollId; outfit: Record<Slot, string>; size?: number; title?: string }

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/** Una figurita que no carga simplemente no se muestra. */
function StickerImg({ s }: { s: Sticker }) {
  return (
    <img className="char-sticker" src={s.src} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = 'none'; }}
      style={{ left: pct(s.left, FRAME.w), top: pct(s.top, FRAME.h), width: pct(s.width, FRAME.w), height: pct(s.height, FRAME.h) }} />
  );
}

export function Character(props: Props) {
  const { doll, outfit, size = 220, title } = props;
  const [failed, setFailed] = useState<string | null>(null);
  const art = rasterFor(doll, outfit);
  if (art && failed !== art.base) {
    return (
      <div className="char-raster" role="img" aria-label={title ?? `${dollInfo(doll).name} con su conjunto`}
        style={{ width: size, height: (size * FRAME.h) / FRAME.w }}>
        {art.back.map((s) => <StickerImg key={s.id} s={s} />)}
        <img className="char-base" src={art.base} alt="" draggable={false} onError={() => setFailed(art.base)} />
        {art.front.map((s) => <StickerImg key={s.id} s={s} />)}
      </div>
    );
  }
  return worldOf(doll) === 'heroes' ? <Hero {...props} /> : <Doll {...props} />;
}
