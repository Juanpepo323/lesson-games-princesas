/**
 * Ilustración SVG por capas: personaje + vestido + corona + accesorio.
 * Proporciones de 8–10 años (cabeza moderada, no «bebé»), trazos limpios.
 */
import type { JSX } from 'react';
import { CATALOG, DOLLS, type DollId, type Slot } from '../state/wardrobe';

interface Props { doll: DollId; outfit: Record<Slot, string>; size?: number; title?: string }

const item = (id: string) => CATALOG.find((c) => c.id === id);

function Dress({ id }: { id: string }) {
  const it = item(id);
  const [a, b] = it?.colors ?? ['#a99bb8', '#7e6f8e'];
  const skirt = 'M70 150 Q100 140 130 150 L156 262 Q100 276 44 262 Z';
  const bodice = 'M76 112 Q100 104 124 112 L130 152 Q100 160 70 152 Z';
  const extras: JSX.Element[] = [];
  if (id === 'lilac') {
    // Vestido remendado: parches cosidos, dobladillo desparejo, tono gastado.
    extras.push(
      <rect key="p1" x="62" y="205" width="26" height="22" rx="3" fill="#c9b27c" transform="rotate(-8 75 216)" />,
      <path key="s1" d="M60 206 l2 3 M66 204 l2 3 M72 203 l2 3 M78 202 l2 3 M84 201 l2 3" stroke="#5b4a36" strokeWidth="1.2" transform="rotate(-8 75 216)" />,
      <rect key="p2" x="118" y="182" width="20" height="18" rx="3" fill="#8fa3b5" transform="rotate(10 128 191)" />,
      <path key="s2" d="M118 184 h20 M118 198 h20" stroke="#3e4c58" strokeWidth="1" strokeDasharray="2 2" transform="rotate(10 128 191)" />,
      <rect key="p3" x="92" y="120" width="14" height="12" rx="2" fill="#d8c3a0" />,
      <path key="hem" d="M44 262 l10 -7 l8 9 l10 -6 l9 8 l11 -7 l8 8 l11 -6 l9 7 l10 -8 l8 9 l9 -6 l9 4" fill="none" stroke={b} strokeWidth="3" />,
    );
  }
  if (id === 'midnight' || id === 'aurora') {
    for (let i = 0; i < 9; i++) extras.push(<circle key={`st${i}`} cx={60 + ((i * 37) % 86)} cy={170 + ((i * 53) % 80)} r={i % 3 === 0 ? 2.2 : 1.4} fill="#fff6c8" opacity="0.9" />);
  }
  if (id === 'explorer') {
    extras.push(<rect key="belt" x="70" y="148" width="60" height="8" fill="#3f2a17" />, <rect key="buckle" x="95" y="147" width="10" height="10" fill="#d8b45a" />, <rect key="pocket" x="112" y="200" width="18" height="16" rx="2" fill={b} />);
  }
  if (id === 'forest') for (let i = 0; i < 5; i++) extras.push(<path key={`lf${i}`} d={`M${64 + i * 18} 258 q6 -14 12 0 q-6 6 -12 0`} fill="#9bd18f" opacity="0.85" />);
  if (id === 'sunset') extras.push(<path key="band" d="M58 210 Q100 222 142 210 L146 228 Q100 240 54 228 Z" fill="#ffd27f" opacity="0.8" />);
  return (
    <g>
      <path d={skirt} fill={a} />
      <path d={skirt} fill={`url(#shade-${id})`} />
      <defs>
        <linearGradient id={`shade-${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={b} stopOpacity="0.55" />
          <stop offset="0.5" stopColor={b} stopOpacity="0" />
          <stop offset="1" stopColor={b} stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <path d={bodice} fill={b} />
      <path d="M86 112 Q100 122 114 112" fill="none" stroke={a} strokeWidth="3" />
      {extras}
    </g>
  );
}

function Crown({ id }: { id: string }) {
  const it = item(id);
  const [a, b] = it?.colors ?? ['#d9534f', '#a33a37'];
  switch (id) {
    case 'bow': return <g><path d="M112 34 l14 -10 l2 18 z M112 34 l16 8 l-4 -16" fill={a} /><circle cx="114" cy="34" r="4" fill={b} /></g>;
    case 'tiara': return <g><path d="M76 40 Q100 22 124 40 L120 44 Q100 30 80 44 Z" fill={a} stroke={b} strokeWidth="1.5" /><circle cx="100" cy="28" r="3.5" fill="#bfe3ff" /></g>;
    case 'ruby': return <g><path d="M78 42 L82 20 L91 32 L100 14 L109 32 L118 20 L122 42 Z" fill={a} stroke="#a37d16" strokeWidth="1.5" /><circle cx="100" cy="32" r="5" fill={b} /></g>;
    case 'moon': return <g><path d="M80 42 Q100 30 120 42" stroke={b} strokeWidth="4" fill="none" /><path d="M104 12 a12 12 0 1 0 6 22 a10 10 0 1 1 -6 -22" fill={a} /></g>;
    case 'flowers-crown': return <g>{[78, 89, 100, 111, 122].map((x, i) => <circle key={x} cx={x} cy={38 - (i % 2) * 3} r="5.5" fill={i % 2 ? b : a} stroke="#fff" strokeWidth="1" />)}</g>;
    case 'helmet': return <g><path d="M72 46 Q100 6 128 46 Z" fill={a} stroke={b} strokeWidth="2" /><path d="M118 22 q16 -16 10 -24 q-4 14 -14 18" fill="#e85d5d" /></g>;
    case 'star': return <g><path d="M78 44 L84 24 L92 36 L100 10 L108 36 L116 24 L122 44 Z" fill={a} stroke={b} strokeWidth="1.5" /><path d="M100 18 l3 7 l7 0 l-6 4 l2 7 l-6 -4 l-6 4 l2 -7 l-6 -4 l7 0 z" fill="#fff8d0" /></g>;
    default: return null;
  }
}

function Extra({ id }: { id: string }) {
  const it = item(id);
  const [a, b] = it?.colors ?? ['#000', '#000'];
  switch (id) {
    case 'wand': return <g><line x1="150" y1="170" x2="170" y2="120" stroke={b} strokeWidth="4" strokeLinecap="round" /><path d="M170 104 l4 9 l10 1 l-8 6 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -6 l10 -1 z" fill={a} /></g>;
    case 'flowers': return <g><path d="M152 176 l10 -30 M158 176 l2 -32 M164 176 l-6 -30" stroke={b} strokeWidth="3" />{[[160, 140], [150, 146], [170, 146], [160, 152]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="7" fill={i % 2 ? '#f6c945' : a} />)}</g>;
    case 'bag': return <g><path d="M140 150 Q150 120 162 150" fill="none" stroke={b} strokeWidth="3" /><rect x="138" y="150" width="30" height="26" rx="5" fill={a} /><rect x="150" y="156" width="6" height="5" fill="#e8c46a" /></g>;
    case 'map': return <g><rect x="140" y="140" width="36" height="28" rx="3" fill={a} stroke={b} strokeWidth="2" /><path d="M146 160 q8 -12 16 -4 t10 -8" fill="none" stroke="#b0412e" strokeWidth="1.8" strokeDasharray="3 2" /><path d="M168 146 l4 4 m0 -4 l-4 4" stroke="#b0412e" strokeWidth="2" /></g>;
    case 'lantern': return <g><line x1="158" y1="118" x2="158" y2="130" stroke={b} strokeWidth="2" /><rect x="148" y="130" width="20" height="28" rx="4" fill={b} /><rect x="152" y="134" width="12" height="20" rx="3" fill={a} /><circle cx="158" cy="144" r="10" fill={a} opacity="0.25" /></g>;
    case 'owl': return <g><ellipse cx="160" cy="118" rx="14" ry="17" fill={a} /><circle cx="154" cy="113" r="5" fill="#fff" /><circle cx="166" cy="113" r="5" fill="#fff" /><circle cx="154" cy="113" r="2.4" fill="#222" /><circle cx="166" cy="113" r="2.4" fill="#222" /><path d="M158 119 l2 4 l2 -4 z" fill="#e0a030" /><path d="M148 104 l4 6 M172 104 l-4 6" stroke={b} strokeWidth="3" /></g>;
    case 'dragon': return <g><path d="M140 250 q20 -40 40 -20 q10 12 -6 22 q-12 6 -20 -2" fill={a} stroke={b} strokeWidth="2" /><circle cx="174" cy="232" r="2" fill="#222" /><path d="M150 236 l-6 -14 l12 6 z" fill={b} /></g>;
    default: return null;
  }
}

function Hair({ style, color, layer }: { style: 'long' | 'curly' | 'braids'; color: string; layer: 'back' | 'front' }) {
  if (layer === 'back') {
    if (style === 'long') return <path d="M68 62 Q64 140 80 150 L120 150 Q136 140 132 62 Q100 30 68 62" fill={color} />;
    if (style === 'curly') return <g>{[[70, 70], [66, 96], [72, 120], [130, 70], [134, 96], [128, 120], [100, 44], [80, 48], [120, 48]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="17" fill={color} />)}</g>;
    return <g><path d="M74 60 Q100 34 126 60 L126 80 L74 80 Z" fill={color} /><path d="M72 80 q-6 30 4 60" stroke={color} strokeWidth="10" strokeLinecap="round" fill="none" /><path d="M128 80 q6 30 -4 60" stroke={color} strokeWidth="10" strokeLinecap="round" fill="none" /><circle cx="76" cy="142" r="5" fill="#e85d8a" /><circle cx="124" cy="142" r="5" fill="#e85d8a" /></g>;
  }
  if (style === 'curly') return <path d="M74 64 Q86 44 100 52 Q114 44 126 64 Q114 56 100 62 Q86 56 74 64" fill={color} />;
  return <path d="M74 70 Q78 42 100 42 Q122 42 126 70 Q112 56 96 58 Q84 60 74 70" fill={color} />;
}

export function Doll({ doll, outfit, size = 220, title }: Props) {
  const d = DOLLS.find((x) => x.id === doll) ?? DOLLS[0];
  return (
    <svg viewBox="0 0 200 290" width={size} height={(size * 290) / 200} role="img" aria-label={title ?? `${d.name} con su conjunto`}>
      <defs>
        <radialGradient id="aura" cx="50%" cy="45%" r="60%">
          <stop offset="0" stopColor="#fff7d6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff7d6" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="150" rx="95" ry="140" fill="url(#aura)" />
      <ellipse cx="100" cy="276" rx="60" ry="8" fill="#000" opacity="0.15" />
      <Hair style={d.hairStyle} color={d.hair} layer="back" />
      {/* piernas y zapatos */}
      <rect x="86" y="258" width="9" height="14" fill={d.skin} />
      <rect x="105" y="258" width="9" height="14" fill={d.skin} />
      <ellipse cx="90" cy="273" rx="9" ry="4" fill="#4a3528" />
      <ellipse cx="110" cy="273" rx="9" ry="4" fill="#4a3528" />
      {/* brazos */}
      <path d="M74 118 Q58 150 62 178" stroke={d.skin} strokeWidth="9" strokeLinecap="round" fill="none" />
      <path d="M126 118 Q144 146 152 166" stroke={d.skin} strokeWidth="9" strokeLinecap="round" fill="none" />
      <Dress id={outfit.dress} />
      {/* cuello y cabeza */}
      <rect x="94" y="94" width="12" height="16" fill={d.skin} />
      <ellipse cx="100" cy="74" rx="25" ry="28" fill={d.skin} />
      <ellipse cx="90" cy="76" rx="3" ry="3.6" fill={d.eyes} />
      <ellipse cx="110" cy="76" rx="3" ry="3.6" fill={d.eyes} />
      <circle cx="91" cy="75" r="1" fill="#fff" />
      <circle cx="111" cy="75" r="1" fill="#fff" />
      <path d="M85 68 q5 -3 10 0 M105 68 q5 -3 10 0" stroke={d.hair} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M93 89 q7 5 14 0" stroke="#8a4b3c" strokeWidth="2" fill="none" strokeLinecap="round" />
      <ellipse cx="84" cy="84" rx="4" ry="2.4" fill="#e88" opacity="0.35" />
      <ellipse cx="116" cy="84" rx="4" ry="2.4" fill="#e88" opacity="0.35" />
      <Hair style={d.hairStyle} color={d.hair} layer="front" />
      <Crown id={outfit.crown} />
      <Extra id={outfit.extra} />
      <circle cx="152" cy="168" r="5" fill={d.skin} />
    </svg>
  );
}
