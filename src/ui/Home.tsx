import { Doll } from '../art/Doll';
import { useApp } from './AppContext';
import { StorageWarning } from './common';
import { starBalance } from '../state/schema';

export function Home({ go }: { go: (p: string) => void }) {
  const { profile, save } = useApp();
  const outfit = profile.outfits[profile.doll];
  const profiles = Object.values(save.profiles);
  return (
    <main className="home">
      <div className="sky" aria-hidden="true" />
      <StorageWarning />
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Aprender jugando · Castellano e inglés</p>
          <h1 className="title">Reino de Estrellas</h1>
          <p className="lead">Nombrá, leé y calculá en voz alta. Cada respuesta te acerca a una estrella; con las estrellas vestís a tu heroína.</p>
          <div className="hero-actions">
            <button className="btn primary big" onClick={() => go('juegos')}>Jugar</button>
            <button className="btn ghost big" onClick={() => go('vestidor')}>Vestidor</button>
          </div>
          <p className="who">
            Jugando como <strong>{profile.name}</strong> · ⭐ {starBalance(profile)}
            {profiles.length > 1 && <> · <a href="#/adultos">cambiar</a></>}
          </p>
        </div>
        <div className="hero-doll"><Doll doll={profile.doll} outfit={outfit} size={230} /></div>
      </section>
      <footer className="home-foot">
        <a className="adult-link" href="#/adultos">Zona adulta: voz, perfiles y datos</a>
      </footer>
    </main>
  );
}
