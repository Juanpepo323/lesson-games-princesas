import { useState } from 'react';
import { Doll } from '../art/Doll';
import { CATALOG, DOLLS, type Slot } from '../state/wardrobe';
import { starBalance } from '../state/schema';
import { buyItem, equipItem } from '../state/store';
import { useApp } from './AppContext';
import { TopBar } from './common';

const SLOT_LABEL: Record<Slot, string> = { dress: 'Vestidos', crown: 'Coronas', extra: 'Accesorios' };

export function Wardrobe({ go }: { go: (p: string) => void }) {
  const { profile, store } = useApp();
  const [slot, setSlot] = useState<Slot>('dress');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const doll = profile.doll;
  const outfit = profile.outfits[doll];
  const balance = starBalance(profile);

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
      <TopBar title="Vestidor" back={() => go('inicio')} />
      <div className="dolls-pick" role="radiogroup" aria-label="Elegí tu heroína">
        {DOLLS.map((d) => (
          <button key={d.id} role="radio" aria-checked={d.id === doll} className={`doll-chip ${d.id === doll ? 'on' : ''}`} onClick={() => store.updateProfile((p) => { p.doll = d.id; })}>
            <Doll doll={d.id} outfit={profile.outfits[d.id]} size={64} title={d.name} />
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      <div className="wardrobe-main">
        <div className="stage-doll">
          <Doll doll={doll} outfit={outfit} size={250} />
          <p className="muted small">{DOLLS.find((d) => d.id === doll)?.blurb}</p>
        </div>
        <div className="shop">
          <div className="tabs" role="tablist">
            {(Object.keys(SLOT_LABEL) as Slot[]).map((s) => (
              <button key={s} role="tab" aria-selected={slot === s} className={`tab ${slot === s ? 'on' : ''}`} onClick={() => setSlot(s)}>{SLOT_LABEL[s]}</button>
            ))}
          </div>
          <p className="balance">Tenés ⭐ {balance}. Las estrellas se ganan jugando; no hay compras con dinero.</p>
          {msg && <p className="banner soft" role="status">{msg}</p>}
          <ul className="items">
            {CATALOG.filter((c) => c.slot === slot).map((c) => {
              const owned = c.price === 0 || !!profile.owned[c.id];
              const worn = outfit[c.slot] === c.id;
              return (
                <li key={c.id} className={`shop-item ${worn ? 'worn' : ''}`}>
                  <span className="swatch" style={{ background: c.id === 'none' ? 'transparent' : `linear-gradient(135deg, ${c.colors[0]}, ${c.colors[1]})` }} aria-hidden="true" />
                  <span className="item-text"><strong>{c.name}</strong><small>{c.description}</small></span>
                  <button className={`btn ${owned ? '' : 'primary'}`} disabled={busy || worn || (!owned && balance < c.price)} onClick={() => act(c.id)}
                    aria-label={worn ? `${c.name}: puesto` : owned ? `Ponerse ${c.name}` : `Comprar ${c.name} por ${c.price} estrellas`}>
                    {worn ? 'Puesto' : owned ? 'Ponerse' : `⭐ ${c.price}`}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="muted small">Las compras sirven para Luna, Mila y Sol; cada una guarda su propio conjunto.</p>
        </div>
      </div>
    </main>
  );
}
