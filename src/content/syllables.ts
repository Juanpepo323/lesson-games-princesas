/**
 * Separación en sílabas del español (reglas escolares simplificadas).
 * Se usa solo como PISTA visual voluntaria («CA · SA»), nunca para evaluar.
 */
const VOWELS = 'aeiouáéíóúü';
const STRONG = 'aeoáéíóú';
const INSEPARABLE = ['pl', 'pr', 'bl', 'br', 'cl', 'cr', 'fl', 'fr', 'gl', 'gr', 'tr', 'dr', 'ch', 'll', 'rr', 'tl'];

const isV = (c: string) => VOWELS.includes(c);

export function syllabifyEs(word: string): string[] {
  const w = word.toLowerCase();
  // Agrupar en núcleos vocálicos (diptongos: no hay hiato entre dos fuertes).
  const units: Array<{ s: string; v: boolean }> = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    if (c === 'q' && w[i + 1] === 'u') { units.push({ s: 'qu', v: false }); i++; continue; }
    if (c === 'g' && w[i + 1] === 'u' && 'eéií'.includes(w[i + 2] ?? '')) { units.push({ s: 'gu', v: false }); i++; continue; }
    const last = units[units.length - 1];
    if (isV(c) && last?.v) {
      const prev = last.s[last.s.length - 1];
      const hiatus = STRONG.includes(prev) && STRONG.includes(c);
      if (!hiatus) { last.s += c; continue; }
    }
    units.push({ s: c, v: isV(c) });
  }
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    cur += u.s;
    if (!u.v) continue;
    // Consonantes hasta la próxima vocal.
    let j = i + 1;
    const cons: string[] = [];
    while (j < units.length && !units[j].v) { cons.push(units[j].s); j++; }
    if (j >= units.length) { cur += cons.join(''); out.push(cur); cur = ''; break; }
    let take = 0; // cuántas consonantes quedan en la sílaba actual
    if (cons.length === 0) take = 0;
    else if (cons.length === 1) take = 0;
    else if (cons.length === 2) take = INSEPARABLE.includes(cons.join('')) ? 0 : 1;
    else if (cons.length === 3) take = INSEPARABLE.includes(cons.slice(1).join('')) ? 1 : 2;
    else take = 2;
    cur += cons.slice(0, take).join('');
    out.push(cur);
    cur = '';
    i = i + take;
  }
  if (cur) out.push(cur);
  return out.filter(Boolean);
}
