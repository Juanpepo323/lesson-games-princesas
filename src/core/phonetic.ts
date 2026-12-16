/**
 * Equivalencias de pronunciación (homófonos) por idioma.
 *
 * Regla: dos palabras escritas distinto que SUENAN IGUAL en el habla de referencia
 * se consideran la misma respuesta hablada. Es igualdad exacta de una clave fonética,
 * no un parecido difuso, y por eso no amplía la tolerancia a pares mínimos
 * (gato/pato tienen claves distintas).
 *
 *  - Español rioplatense (es-AR): seseo (z, ce, ci → s), yeísmo (ll → y), b = v,
 *    h muda, qu/k/c(a,o,u) → k, gue/gui → ge/gi sonoro, x inicial ≈ s.
 *  - Inglés: lista explícita de grupos de homófonos frecuentes en lecturas infantiles.
 */
import type { Lang } from './normalize';

export function phoneticKeyEs(word: string): string {
  let w = word.toLowerCase();
  w = w.replace(/ch/g, 'C'); // proteger «ch»
  w = w.replace(/h/g, '');
  w = w.replace(/qu([ei])/g, 'k$1').replace(/c([aou])/g, 'k$1').replace(/c([ei])/g, 's$1').replace(/z/g, 's');
  w = w.replace(/c(?![ei])/g, 'k');
  w = w.replace(/gu([ei])/g, 'G$1').replace(/g([ei])/g, 'j$1').replace(/G/g, 'g');
  w = w.replace(/ll/g, 'y').replace(/v/g, 'b').replace(/w/g, 'gu');
  w = w.replace(/^x/, 's');
  w = w.replace(/rr/g, 'R').replace(/^r/, 'R');
  w = w.replace(/y$/, 'i'); // «rey» ≈ «rei»
  return w;
}

const EN_GROUPS: string[][] = [
  ['to', 'too', 'two'], ['for', 'four', 'fore'], ['sun', 'son'], ['see', 'sea'], ['be', 'bee'], ['we', 'wee'],
  ['new', 'knew'], ['red', 'read'], ['i', 'eye'], ['high', 'hi'], ['night', 'knight'], ['sails', 'sales'],
  ['rose', 'rows', 'roes'], ['plum', 'plumb'], ['rain', 'reign', 'rein'], ['bread', 'bred'], ['ring', 'wring'],
  ['do', 'dew', 'due'], ['in', 'inn'], ['one', 'won'], ['eight', 'ate'], ['by', 'buy', 'bye'],
  ['there', 'their'], ['right', 'write'], ['blue', 'blew'], ['tail', 'tale'], ['flower', 'flour'],
  ['meet', 'meat'], ['hear', 'here'], ['no', 'know'], ['our', 'hour'], ['pair', 'pear'], ['jam', 'jamb'],
  ['seed', 'cede'], ['moo', 'mu'], ['ox', 'oxe'], ['grate', 'great'], ['mom', 'mum'], ['grey', 'gray'],
];
const EN_INDEX = new Map<string, string>();
for (const g of EN_GROUPS) for (const w of g) EN_INDEX.set(w, g[0]);

export function phoneticKey(word: string, lang: Lang): string {
  if (lang === 'es') return word.split(' ').map(phoneticKeyEs).join(' ');
  return word.split(' ').map((w) => EN_INDEX.get(w) ?? w).join(' ');
}

export function soundsSame(a: string, b: string, lang: Lang): boolean {
  return a === b || phoneticKey(a, lang) === phoneticKey(b, lang);
}
