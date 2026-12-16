import type { Display, MathVisual } from '../content/model';

function Objects({ emoji, n, crossedFrom }: { emoji: string; n: number; crossedFrom?: number }) {
  return (
    <span className="objs">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`obj ${crossedFrom !== undefined && i >= crossedFrom ? 'crossed' : ''}`} aria-hidden="true">{emoji}</span>
      ))}
    </span>
  );
}

function Base10({ n }: { n: number }) {
  const tens = Math.floor(n / 10); const ones = n % 10;
  return (
    <span className="b10" aria-label={`${tens} decenas y ${ones} unidades`}>
      {Array.from({ length: tens }, (_, i) => <span key={`t${i}`} className="rod" />)}
      <span className="ones">{Array.from({ length: ones }, (_, i) => <span key={`o${i}`} className="cube" />)}</span>
    </span>
  );
}

export function MathVisualView({ v }: { v: MathVisual }) {
  switch (v.type) {
    case 'count': return <div className="mv grid-wrap count"><Objects emoji={v.emoji} n={v.n} /></div>;
    case 'add': return <div className="mv"><Objects emoji={v.emoji} n={v.a} /><span className="op">+</span><Objects emoji={v.emoji} n={v.b} /></div>;
    // Resta: se muestran todas y se tachan las que se quitan (la cantidad visible es la correcta).
    case 'sub': return <div className="mv"><Objects emoji={v.emoji} n={v.a} crossedFrom={v.a - v.b} /></div>;
    case 'base10': return <div className="mv"><Base10 n={v.a} /><span className="op">{v.op}</span><Base10 n={v.b} /></div>;
    case 'groups': return <div className="mv groups">{Array.from({ length: v.groups }, (_, i) => <span key={i} className="group"><Objects emoji={v.emoji} n={v.per} /></span>)}</div>;
    // Reparto: las cosas a repartir y los platos vacíos (no se muestra el resultado).
    case 'share': return <div className="mv share"><div className="grid-wrap"><Objects emoji={v.emoji} n={v.total} /></div><div className="plates">{Array.from({ length: v.groups }, (_, i) => <span key={i} className="plate" aria-hidden="true">🍽️</span>)}</div></div>;
    case 'steps': return v.emoji ? <div className="mv"><span className="obj big" aria-hidden="true">{v.emoji}</span></div> : null;
  }
}

export function CardFace({ display }: { display: Display }) {
  if (display.type === 'picture') {
    return (
      <div className={`pic layout-${display.layout ?? 'single'}`} role="img" aria-label="Dibujo para nombrar">
        {display.emojis.map((e, i) => <span key={i} className="emoji">{e}</span>)}
      </div>
    );
  }
  if (display.type === 'text') {
    return <div className={`read-text ${display.case} ${display.text.length > 22 ? 'long' : ''}`} lang="und">{display.text}</div>;
  }
  return (
    <div className="math-card">
      {display.expression !== '?' && <div className="expr">{display.expression} = ?</div>}
      {display.visual && <MathVisualView v={display.visual} />}
    </div>
  );
}
