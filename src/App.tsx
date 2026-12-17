import type { GameId } from './core/types';
import type { Lang } from './core/normalize';
import { useHashRoute } from './ui/AppContext';
import { Home } from './ui/Home';
import { Games, StageMap } from './ui/Games';
import { Play } from './ui/Play';
import { Wardrobe } from './ui/Wardrobe';
import { Adults } from './ui/Adults';

const GAMES: GameId[] = ['picture', 'reading', 'math'];

export function App() {
  const [route, go] = useHashRoute();
  const [screen, a, b, c] = route;
  let body;
  if (screen === 'juegos') body = <Games go={go} />;
  else if (screen === 'juego' && GAMES.includes(a as GameId) && (b === 'es' || b === 'en')) body = <StageMap game={a as GameId} lang={b as Lang} go={go} />;
  else if (screen === 'jugar' && GAMES.includes(a as GameId) && (b === 'es' || b === 'en') && Number(c) >= 1 && Number(c) <= 8)
    body = <Play key={route.join("/")} game={a as GameId} lang={b as Lang} stage={Number(c)} go={go} />;
  else if (screen === 'nivel' && GAMES.includes(a as GameId) && (b === 'es' || b === 'en'))
    body = <Play key={route.join("/")} game={a as GameId} lang={b as Lang} stage={1} placement go={go} />;
  else if (screen === 'vestidor') body = <Wardrobe go={go} />;
  else if (screen === 'adultos') body = <Adults go={go} />;
  else body = <Home go={go} />;
  return <div className="app">{body}</div>;
}
