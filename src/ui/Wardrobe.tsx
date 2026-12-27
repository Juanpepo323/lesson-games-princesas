import { useState } from 'react';
import { Character } from '../art/Character';
import { artUrl, hasDressArt, hasItemArt } from '../art/raster';
import { CATALOG, WORLDS, dollInfo, dollsOf, fitsWorld, type Slot, type World } from '../state/wardrobe';
import { starBalance } from '../state/schema';
import { buyItem, equipItem } from '../state/store';
import { useApp } from './AppContext';
import { TopBar } from './common';

const SLOTS: Slot[] = ['dress', 'crown', 'extra'];

export function Wardrobe({ go }: { go: (p: string) => void }) {
  const { profile, store } = useApp();
  const [slot, setSlot] = useState<Slot>('dress');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const doll = profile.doll;
  const outfit = profile.outfits[doll];
  const balance = starBalance(profile);
  const world = dollInfo(doll).world;
  const W = WORLDS[world];
  const cast = dollsOf(world);
  const switchWorld = (w: World) => {
    if (w === world) return;
    setMsg(null);
    void store.updateProfile((p) => { p.doll = WORLDS[w].first; p.worldChosen = true; });
  };

  const act = async (id: string) => {
    if (busy) return; // doble toque: una sola compra
    setBusy(true);
    try {
      const item = CATALOG.find((c) => c.id === id)!;
      const owned = item.price === 0 || !!profile.owned[id];
      if (!owned) {
        let ok = false;
        await store.updateProfile((p) => { const r = buyItem(p, id); ok = r.ok; return r.ok ? equipItem(r.profile, p.doll, id) : p; });
        setMsg(ok ? `¡Conseguiste: ${item.name}!` : 'Todavía no alcanzan las estrellas. ¡Seguí jugando!');
      } else {
        await store.updateProfile((p) => equipItem(p, p.doll, id));
        setMsg(null);
      }
    } finally { setBusy(false); }
  };

  return (
    <main className="screen wardrobe">
      <TopBar title={W.place} back={() => go('inicio')} />
      <div className="world-switch" role="radiogroup" aria-label="Mundo">
        {(Object.keys(WORLDS) as World[]).map((w) => (
          <button key={w} role="radio" aria-checked={w === world} className={`tab ${w === world ? 'on' : ''}`} onClick={() => switchWorld(w)}>{WORLDS[w].label}</button>
        ))}
      </div>
      <div className="dolls-pick" role="radiogroup" aria-label={`Elegí ${W.who}`}>
        {cast.map((d) => (
          <button key={d.id} role="radio" aria-checked={d.id === doll} className={`doll-chip ${d.id === doll ? 'on' : ''}`} onClick={() => store.updateProfile((p) => { p.doll = d.id; })}>
            <Character doll={d.id} outfit={profile.outfits[d.id]} size={64} title={d.name} />
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      <div className="wardrobe-main">
        <div className="stage-doll">
          <Character doll={doll} outfit={outfit} size={250} />
          <p className="muted small">{dollInfo(doll).blurb}</p>
          {!hasDressArt(doll, outfit.dress) && (
            <p className="muted small" role="note">Todavía no hay dibujo de {dollInfo(doll).name} con «{CATALOG.find((c) => c.id === outfit.dress)?.name}»: por ahora se {world === 'heroes' ? 'lo' : 'la'} ve con otra ropa.</p>
          )}
        </div>
        <div className="shop">
          <div className="tabs" role="tablist">
            {SLOTS.map((s) => (
              <button key={s} role="tab" aria-selected={slot === s} className={`tab ${slot === s ? 'on' : ''}`} onClick={() => setSlot(s)}>{W.slots[s]}</button>
            ))}
          </div>
          <p className="balance">Tenés ⭐ {balance}. Las estrellas se ganan jugando; no hay compras con dinero.</p>
          {msg && <p className="banner soft" role="status">{msg}</p>}
          <ul className="items">
            {/* Un vestido aparece solo si hay imagen de este personaje con él. */}
            {CATALOG.filter((c) => c.slot === slot && fitsWorld(c, world) && (c.slot !== 'dress' || hasDressArt(doll, c.id))).map((c) => {
              const owned = c.price === 0 || !!profile.owned[c.id];
              const worn = outfit[c.slot] === c.id;
              return (
                <li key={c.id} className={`shop-item ${worn ? 'worn' : ''}`}>
                  {c.slot === 'dress'
                    ? <span className="swatch has-art dress" aria-hidden="true"><img src={artUrl(`${doll}__${c.id}`)} alt="" /></span>
                    : hasItemArt(c.id)
                    ? <span className="swatch has-art" aria-hidden="true"><img src={artUrl(c.id)} alt="" /></span>
                    : <span className="swatch" style={{ background: c.id === 'none' || c.id === 'head-none' ? 'transparent' : `linear-gradient(135deg, ${c.colors[0]}, ${c.colors[1]})` }} aria-hidden="true" />}
                  <span className="item-text"><strong>{c.name}</strong><small>{c.description}</small></span>
                  <button className={`btn ${owned ? '' : 'primary'}`} disabled={busy || worn || (!owned && balance < c.price)} onClick={() => act(c.id)}
                    aria-label={worn ? `${c.name}: puesto` : owned ? `Ponerse ${c.name}` : `Comprar ${c.name} por ${c.price} estrellas`}>
                    {worn ? 'Puesto' : owned ? 'Ponerse' : `⭐ ${c.price}`}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Las compras sirven para {cast.map((d) => d.name).join(', ').replace(/, ([^,]*)$/, ' y $1')}; {world === 'heroes' ? 'cada uno' : 'cada una'} guarda su propio conjunto. Las estrellas son las mismas en los dos mundos.</p>
        </div>
      </div>
    </main>
  );
}
