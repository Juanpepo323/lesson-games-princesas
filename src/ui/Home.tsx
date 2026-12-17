import { Character } from '../art/Character';
import { useApp } from './AppContext';
import { StorageWarning } from './common';
import { starBalance } from '../state/schema';
import { WORLDS, dollInfo, type World } from '../state/wardrobe';

/** Primera vez: el chico o la chica elige con qué mundo jugar (se puede cambiar en el vestidor). */
function WorldChooser() {
  const { profile, store } = useApp();
  const pick = (w: World) => store.updateProfile((p) => { p.doll = WORLDS[w].first; p.worldChosen = true; });
  return (
    <section className="world-chooser" aria-labelledby="wc-title">
      <h2 id="wc-title">¿Con quién querés jugar?</h2>
      <div className="world-options">
        {(Object.keys(WORLDS) as World[]).map((w) => {
          const first = WORLDS[w].first;
          return (
            <button key={w} className="world-card" onClick={() => void pick(w)} aria-label={`Jugar con ${WORLDS[w].label.toLowerCase()}`}>
              <Character doll={first} outfit={profile.outfits[first]} size={130} title={dollInfo(first).name} />
              <strong>{WORLDS[w].label}</strong>
            </button>
          );
        })}
      </div>
      <p className="muted small">Después se puede cambiar en el vestidor.</p>
    </section>
  );
}

export function Home({ go }: { go: (p: string) => void }) {
  const { profile, save } = useApp();
  const outfit = profile.outfits[profile.doll];
  const profiles = Object.values(save.profiles);
  const world = dollInfo(profile.doll).world;
  const W = WORLDS[world];
  const lead = world === 'heroes'
    ? 'Nombrá, leé y calculá en voz alta. Cada respuesta te acerca a una estrella; con las estrellas equipás a tu superhéroe.'
    : 'Nombrá, leé y calculá en voz alta. Cada respuesta te acerca a una estrella; con las estrellas vestís a tu heroína.';
  return (
    <main className={`home world-${world}`}>
      <div className="sky" aria-hidden="true" />
      <StorageWarning />
      {!profile.worldChosen ? <WorldChooser /> : (
        <section className="hero">
          <div className="hero-text">
            <p className="eyebrow">Aprender jugando · Castellano e inglés</p>
            <h1 className="title">Reino de Estrellas</h1>
            <p className="lead">{lead}</p>
            <div className="hero-actions">
              <button className="btn primary big" onClick={() => go('juegos')}>Jugar</button>
              <button className="btn ghost big" onClick={() => go('vestidor')}>{W.place}</button>
            </div>
            <p className="who">
              Jugando como <strong>{profile.name}</strong> · ⭐ {starBalance(profile)}
              {profiles.length > 1 && <> · <a href="#/adultos">cambiar</a></>}
            </p>
          </div>
          <div className="hero-doll"><Character doll={profile.doll} outfit={outfit} size={230} /></div>
        </section>
      )}
      <footer className="home-foot">
        <a className="adult-link" href="#/adultos">Zona adulta: voz, perfiles y datos</a>
      </footer>
    </main>
  );
}
