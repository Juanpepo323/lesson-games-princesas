/**
 * Ilustración SVG por capas de los superhéroes: capa + traje + máscara/casco + equipo.
 * Mismo lienzo y proporciones que las princesas (Doll.tsx), personajes originales.
 */
import type { JSX } from 'react';
import { CATALOG, dollInfo, type DollId, type HairStyle, type Slot } from '../state/wardrobe';

interface Props { doll: DollId; outfit: Record<Slot, string>; size?: number; title?: string }

const item = (id: string) => CATALOG.find((c) => c.id === id);
const colorsOf = (id: string, d: [string, string]): [string, string] => item(id)?.colors ?? d;

/** Capa: va detrás del cuerpo. En el pijama inicial es una toalla a rayas. */
function Cape({ suit }: { suit: string }) {
  const [, b] = colorsOf(suit, ['#9fb3c8', '#e0883a']);
  const path = 'M78 108 Q58 190 40 258 Q100 274 160 258 Q142 190 122 108 Z';
  if (suit === 'pijama-capa') {
    return (
      <g>
        <path d={path} fill={b} />
        <path d="M66 170 Q100 178 134 170 M58 200 Q100 210 142 200 M50 230 Q100 242 150 230" stroke="#fff3d6" strokeWidth="6" fill="none" opacity="0.8" />
        <path d="M40 258 l6 8 m8 -6 l4 9 m10 -7 l3 9 m82 -13 l-6 8 m-8 -6 l-4 9 m-10 -7 l-3 9" stroke={b} strokeWidth="2" />
      </g>
    );
  }
  return <g><path d={path} fill={b} /><path d={path} fill="#000" opacity="0.12" /></g>;
}

function Emblem({ suit }: { suit: string }) {
  const star = 'M100 128 l3.5 7.5 l8 0.8 l-6 5.4 l1.8 8 l-7.3 -4.2 l-7.3 4.2 l1.8 -8 l-6 -5.4 l8 -0.8 z';
  switch (suit) {
    case 'pijama-capa': return null;
    case 'traje-azul': return <g><circle cx="100" cy="140" r="13" fill="#1d3f80" /><path d="M103 128 l-9 13 h6 l-4 12 l11 -15 h-6 z" fill="#f2c230" /></g>;
    case 'traje-selva': return <g><circle cx="100" cy="140" r="13" fill="#e9d9a6" /><path d="M100 150 q-10 -10 0 -20 q10 10 0 20 M100 150 v-18" fill="#4fa765" stroke="#2c6b3f" strokeWidth="1.2" /></g>;
    case 'traje-explorador': return <g><rect x="88" y="132" width="24" height="16" rx="2" fill="#7c4722" /><circle cx="100" cy="140" r="5" fill="#f2c230" /></g>;
    case 'traje-volcan': return <g><circle cx="100" cy="140" r="13" fill="#5a2a1d" /><path d="M90 148 l10 -16 l10 16 z" fill="#ffd27f" /><path d="M97 136 q3 -6 6 0" stroke="#c4513d" strokeWidth="2" fill="none" /></g>;
    default: return <g><circle cx="100" cy="140" r="13" fill="#fff6c8" /><path d={star} fill="#e09b00" /></g>;
  }
}

/** Traje: torso, cinturón y piernas; botas y guantes se dibujan aparte. */
function Suit({ id }: { id: string }) {
  const [a, b] = colorsOf(id, ['#9fb3c8', '#e0883a']);
  const torso = 'M74 110 Q100 102 126 110 L130 182 Q100 188 70 182 Z';
  const extras: JSX.Element[] = [];
  if (id === 'pijama-capa') {
    // Pijama gastado: rayitas, un botón distinto y un parche en la rodilla.
    for (let i = 0; i < 6; i++) extras.push(<line key={`r${i}`} x1={80 + i * 8} y1="112" x2={80 + i * 8} y2="182" stroke="#ffffff" strokeWidth="2" opacity="0.35" />);
    extras.push(
      <circle key="b1" cx="100" cy="126" r="2.6" fill="#f6f0e0" />,
      <circle key="b2" cx="100" cy="142" r="2.6" fill="#d9534f" />,
      <circle key="b3" cx="100" cy="158" r="2.6" fill="#f6f0e0" />,
      <rect key="p1" x="102" y="214" width="16" height="14" rx="3" fill="#c9b27c" transform="rotate(8 110 221)" />,
      <path key="s1" d="M102 216 h16 M102 226 h16" stroke="#5b4a36" strokeWidth="1" strokeDasharray="2 2" transform="rotate(8 110 221)" />,
    );
  }
  if (id === 'traje-noche' || id === 'traje-galaxia') {
    for (let i = 0; i < 8; i++) extras.push(<circle key={`st${i}`} cx={78 + ((i * 29) % 46)} cy={118 + ((i * 47) % 120)} r={i % 3 === 0 ? 2 : 1.3} fill="#fff6c8" opacity="0.9" />);
  }
  if (id === 'traje-explorador') extras.push(<rect key="pk1" x="78" y="200" width="14" height="14" rx="2" fill={b} />, <rect key="pk2" x="108" y="200" width="14" height="14" rx="2" fill={b} />);
  if (id === 'traje-selva') for (let i = 0; i < 4; i++) extras.push(<path key={`lf${i}`} d={`M${78 + i * 14} 118 q5 -8 10 0 q-5 5 -10 0`} fill="#9bd18f" opacity="0.8" />);
  const beltColor = id === 'pijama-capa' ? a : id === 'traje-azul' ? '#f2c230' : '#3a2a1c';
  return (
    <g>
      {/* piernas */}
      <path d="M76 180 L98 182 L97 250 L79 250 Z" fill={a} />
      <path d="M102 182 L124 180 L121 250 L103 250 Z" fill={a} />
      <path d="M76 180 L98 182 L97 250 L79 250 Z" fill="#000" opacity="0.08" />
      <path d={torso} fill={a} />
      <path d="M74 110 Q100 102 126 110 L127 124 Q100 116 73 124 Z" fill={id === 'pijama-capa' ? '#8a9db2' : b} opacity="0.85" />
      {extras}
      <Emblem suit={id} />
      {id !== 'pijama-capa' && <><rect x="70" y="178" width="60" height="9" rx="2" fill={beltColor} /><rect x="95" y="177" width="10" height="11" rx="2" fill="#d8b45a" /></>}
    </g>
  );
}

function Boots({ suit }: { suit: string }) {
  if (suit === 'pijama-capa') {
    // Pantuflas
    return <g><ellipse cx="88" cy="268" rx="13" ry="7" fill="#7aa0c4" /><ellipse cx="112" cy="268" rx="13" ry="7" fill="#7aa0c4" /><circle cx="80" cy="264" r="3" fill="#fff" /><circle cx="120" cy="264" r="3" fill="#fff" /></g>;
  }
  const [, b] = colorsOf(suit, ['#000', '#2d4f9e']);
  const c = suit === 'traje-explorador' ? '#5b3a1e' : b;
  return <g><path d="M78 244 h20 v22 q0 8 -10 8 h-12 q-6 0 -6 -6 q0 -6 8 -6 Z" fill={c} /><path d="M102 244 h20 v18 q8 0 8 6 q0 6 -6 6 h-12 q-10 0 -10 -8 Z" fill={c} /></g>;
}

function Hair({ style, color, layer }: { style: HairStyle; color: string; layer: 'back' | 'front' }) {
  if (style === 'afro') {
    if (layer === 'back') return <g>{[[76, 60], [88, 48], [100, 45], [112, 48], [124, 60], [73, 74], [127, 74]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="14" fill={color} />)}</g>;
    return <path d="M76 66 Q80 50 100 50 Q120 50 124 66 Q112 58 100 60 Q88 58 76 66" fill={color} />;
  }
  if (layer === 'back') return null;
  if (style === 'spiky') return <path d="M74 72 L70 54 L81 58 L82 41 L93 52 L100 36 L107 52 L118 41 L119 58 L130 54 L126 72 Q114 58 100 58 Q86 58 74 72" fill={color} />;
  return <path d="M74 72 Q74 44 100 44 Q126 44 126 72 Q122 58 108 56 Q112 62 104 62 Q90 56 74 72" fill={color} />;
}

function Eyes({ color }: { color: string }) {
  return (
    <g>
      <ellipse cx="90" cy="76" rx="3" ry="3.6" fill={color} />
      <ellipse cx="110" cy="76" rx="3" ry="3.6" fill={color} />
      <circle cx="91" cy="75" r="1" fill="#fff" />
      <circle cx="111" cy="75" r="1" fill="#fff" />
    </g>
  );
}

/** Antifaz con agujeros para los ojos (los ojos se vuelven a dibujar encima). */
function MaskBand({ fill, stroke, dashed }: { fill: string; stroke: string; dashed?: boolean }) {
  return (
    <g>
      <path d="M71 72 Q100 60 129 72 L128 84 Q114 80 100 86 Q86 80 72 84 Z" fill={fill} stroke={stroke} strokeWidth="1.5" strokeDasharray={dashed ? '3 2' : undefined} />
      <ellipse cx="90" cy="76" rx="6" ry="5" fill="#fff" />
      <ellipse cx="110" cy="76" rx="6" ry="5" fill="#fff" />
    </g>
  );
}

function Headgear({ id, eyes }: { id: string; eyes: string }) {
  const [a, b] = colorsOf(id, ['#d8b98a', '#8f6b3e']);
  switch (id) {
    case 'antifaz-carton':
      return <g><path d="M71 76 L60 72 M129 76 L140 72" stroke="#333" strokeWidth="1.2" /><MaskBand fill={a} stroke={b} dashed /><Eyes color={eyes} /></g>;
    case 'antifaz':
      return <g><path d="M128 74 q14 -2 20 8 q-10 -2 -18 2 M128 78 q12 4 14 16 q-8 -8 -14 -10" fill={b} /><MaskBand fill={a} stroke={a} /><Eyes color={eyes} /></g>;
    case 'vincha-rayo':
      return <g><path d="M73 58 Q100 46 127 58 L126 64 Q100 53 74 64 Z" fill={b} /><path d="M104 42 l-10 14 h7 l-5 13 l13 -17 h-7 l5 -10 z" fill={a} stroke={b} strokeWidth="1" /></g>;
    case 'casco-piloto':
      return (
        <g>
          <path d="M72 70 Q70 40 100 40 Q130 40 128 70 L124 70 Q120 52 100 52 Q80 52 76 70 Z" fill={a} />
          <path d="M72 70 q-4 14 2 22 M128 70 q4 14 -2 22" stroke={a} strokeWidth="6" strokeLinecap="round" fill="none" />
          <line x1="76" y1="56" x2="124" y2="56" stroke="#3a2a1c" strokeWidth="3" />
          <circle cx="90" cy="56" r="7" fill={b} stroke="#3a2a1c" strokeWidth="2.5" />
          <circle cx="110" cy="56" r="7" fill={b} stroke="#3a2a1c" strokeWidth="2.5" />
        </g>
      );
    case 'mascara':
      return (
        <g>
          <path d="M73 88 Q70 44 100 42 Q130 44 127 88 Q114 80 100 90 Q86 80 73 88 Z" fill={a} />
          <path d="M100 42 Q96 60 100 72" stroke={b} strokeWidth="3" fill="none" />
          <path d="M80 48 l-8 -12 l14 6 M120 48 l8 -12 l-14 6" fill={a} />
          <ellipse cx="90" cy="76" rx="6.5" ry="5.5" fill="#fff" />
          <ellipse cx="110" cy="76" rx="6.5" ry="5.5" fill="#fff" />
          <Eyes color={eyes} />
        </g>
      );
    case 'casco-espacial':
      return (
        <g>
          <circle cx="100" cy="72" r="38" fill={a} opacity="0.28" stroke={b} strokeWidth="3" />
          <path d="M76 52 q8 -12 22 -14" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.8" />
          <rect x="72" y="104" width="56" height="8" rx="4" fill={b} />
          <circle cx="132" cy="50" r="3" fill="#e85d3b" />
        </g>
      );
    case 'casco-estelar':
      return (
        <g>
          <path d="M72 70 Q70 38 100 38 Q130 38 128 70 L122 70 Q118 52 100 52 Q82 52 78 70 Z" fill={a} stroke={b} strokeWidth="1.5" />
          <path d="M72 62 l-16 -10 l4 12 l-6 4 z M128 62 l16 -10 l-4 12 l6 4 z" fill="#fff8d0" stroke={b} strokeWidth="1" />
          <path d="M100 36 l3 7 l7 0 l-6 4 l2 7 l-6 -4 l-6 4 l2 -7 l-6 -4 l7 0 z" fill="#fff8d0" stroke={b} strokeWidth="0.8" />
        </g>
      );
    default: return null;
  }
}

/** Equipo que va a la espalda (antes del cuerpo). */
function GearBack({ id }: { id: string }) {
  if (id !== 'mochila-cohete') return null;
  const [a, b] = colorsOf(id, ['#c0c8d4', '#e85d3b']);
  return (
    <g>
      <rect x="56" y="108" width="16" height="48" rx="7" fill={a} stroke="#7c8796" strokeWidth="1.5" />
      <rect x="128" y="108" width="16" height="48" rx="7" fill={a} stroke="#7c8796" strokeWidth="1.5" />
      <path d="M58 156 q6 18 12 0 M130 156 q6 18 12 0" fill={b} />
      <path d="M61 157 q3 10 6 0 M133 157 q3 10 6 0" fill="#ffd27f" />
    </g>
  );
}

/** Equipo en las manos o al lado del personaje. */
function GearFront({ id }: { id: string }) {
  const [a, b] = colorsOf(id, ['#000', '#000']);
  switch (id) {
    case 'escudo':
      return <g><circle cx="56" cy="178" r="22" fill={a} stroke="#7a1f1a" strokeWidth="2" /><circle cx="56" cy="178" r="14" fill="#fff6e0" /><path d="M56 167 l3 7 l7 0.5 l-5.5 4.5 l2 7 l-6.5 -4 l-6.5 4 l2 -7 l-5.5 -4.5 l7 -0.5 z" fill={b} /></g>;
    case 'comunicador':
      return <g><rect x="55" y="164" width="14" height="11" rx="3" fill={b} /><rect x="57.5" y="166.5" width="9" height="6" rx="1.5" fill={a} /><path d="M44 158 q-4 -6 0 -12 M40 160 q-8 -10 0 -20" stroke={a} strokeWidth="2" fill="none" strokeLinecap="round" /></g>;
    case 'brujula':
      return <g><circle cx="162" cy="156" r="13" fill={a} stroke={b} strokeWidth="3" /><path d="M162 146 l3 10 l-3 10 l-3 -10 z" fill="#c0392b" /><path d="M162 156 l3 0 l-3 10 l-3 -10 z" fill="#555" /><circle cx="162" cy="156" r="1.8" fill={b} /></g>;
    case 'perro-capa':
      return (
        <g>
          <path d="M146 236 q16 -12 30 0 l4 30 h-36 z" fill={b} />
          <ellipse cx="164" cy="254" rx="16" ry="14" fill={a} />
          <circle cx="166" cy="228" r="12" fill={a} />
          <path d="M156 220 q-8 4 -6 16 q4 -2 8 -8 M176 220 q8 4 6 16 q-4 -2 -8 -8" fill="#8a6440" />
          <circle cx="162" cy="227" r="1.8" fill="#222" /><circle cx="170" cy="227" r="1.8" fill="#222" />
          <ellipse cx="166" cy="233" rx="3" ry="2" fill="#222" />
          <path d="M180 252 q10 -6 8 -16" stroke={a} strokeWidth="4" strokeLinecap="round" fill="none" />
          <rect x="152" y="264" width="6" height="8" rx="2" fill={a} /><rect x="170" y="264" width="6" height="8" rx="2" fill={a} />
        </g>
      );
    case 'robot':
      return (
        <g>
          <line x1="168" y1="210" x2="168" y2="200" stroke={b} strokeWidth="2" /><circle cx="168" cy="198" r="3" fill="#e85d3b" />
          <rect x="154" y="210" width="28" height="22" rx="5" fill={a} stroke={b} strokeWidth="2" />
          <circle cx="163" cy="221" r="3.5" fill="#56c2e0" /><circle cx="173" cy="221" r="3.5" fill="#56c2e0" />
          <rect x="150" y="234" width="36" height="28" rx="5" fill={a} stroke={b} strokeWidth="2" />
          <rect x="160" y="242" width="16" height="10" rx="2" fill={b} /><circle cx="164" cy="247" r="1.6" fill="#7fe0a0" /><circle cx="172" cy="247" r="1.6" fill="#f6c945" />
          <rect x="156" y="262" width="8" height="10" fill={b} /><rect x="172" y="262" width="8" height="10" fill={b} />
        </g>
      );
    case 'aguila':
      return (
        <g>
          <path d="M140 104 q14 -22 40 -18 q-12 6 -16 14 q12 -4 22 2 q-16 4 -24 12 z" fill={a} />
          <ellipse cx="150" cy="110" rx="12" ry="9" fill={a} />
          <circle cx="146" cy="100" r="8" fill={b} />
          <circle cx="144" cy="99" r="1.6" fill="#222" />
          <path d="M138 101 l-6 2 l6 2 z" fill="#f2c230" />
          <path d="M146 118 l-2 6 M152 118 l0 6" stroke="#f2c230" strokeWidth="2" />
        </g>
      );
    default: return null;
  }
}

export function Hero({ doll, outfit, size = 220, title }: Props) {
  const d = dollInfo(doll);
  const suit = outfit.dress;
  const [suitA] = colorsOf(suit, ['#9fb3c8', '#e0883a']);
  const glove = suit === 'pijama-capa' ? d.skin : colorsOf(suit, ['#000', '#2d4f9e'])[1];
  const helmetHidesHair = outfit.crown === 'casco-piloto' || outfit.crown === 'casco-estelar' || outfit.crown === 'mascara';
  return (
    <svg viewBox="0 0 200 290" width={size} height={(size * 290) / 200} role="img" aria-label={title ?? `${d.name} con su traje`}>
      <defs>
        <radialGradient id="aura-hero" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#d6ecff" stopOpacity="0.6" />
          <stop offset="1" stopColor="#d6ecff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="150" rx="95" ry="140" fill="url(#aura-hero)" />
      <ellipse cx="100" cy="276" rx="60" ry="8" fill="#000" opacity="0.15" />
      <Cape suit={suit} />
      <GearBack id={outfit.extra} />
      {!helmetHidesHair && <Hair style={d.hairStyle} color={d.hair} layer="back" />}
      {/* brazos con mangas del traje */}
      <path d="M76 116 Q58 146 62 174" stroke={suitA} strokeWidth="12" strokeLinecap="round" fill="none" />
      <path d="M124 116 Q144 142 152 162" stroke={suitA} strokeWidth="12" strokeLinecap="round" fill="none" />
      <Suit id={suit} />
      <Boots suit={suit} />
      <circle cx="62" cy="178" r="7" fill={glove} />
      <circle cx="152" cy="166" r="7" fill={glove} />
      {/* cuello y cabeza */}
      <rect x="94" y="94" width="12" height="16" fill={d.skin} />
      <ellipse cx="100" cy="74" rx="25" ry="28" fill={d.skin} />
      <Eyes color={d.eyes} />
      <path d="M85 67 q5 -3 10 0 M105 67 q5 -3 10 0" stroke={d.hair} strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M92 89 q8 6 16 0" stroke="#8a4b3c" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="84" cy="84" rx="4" ry="2.4" fill="#e88" opacity="0.3" />
      <ellipse cx="116" cy="84" rx="4" ry="2.4" fill="#e88" opacity="0.3" />
      {!helmetHidesHair && <Hair style={d.hairStyle} color={d.hair} layer="front" />}
      <Headgear id={outfit.crown} eyes={d.eyes} />
      <GearFront id={outfit.extra} />
    </svg>
  );
}
