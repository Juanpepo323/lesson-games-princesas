/**
 * Juego 3 «Hacé la cuenta»: 8 etapas, 20 variantes por etapa e idioma generadas con semilla y restricciones.
 *
 * Restricciones (verificadas en tests/content.test.ts):
 *  - sin negativos ni divisiones no exactas;
 *  - resultados entre 1 y 99 (el parser llega a 999, pero no se enseñan centenas todavía);
 *  - el resultado nunca coincide con un operando (así la narración nunca «dice» la solución);
 *  - el apoyo visual representa exactamente la cuenta.
 */
import type { Lang } from '../core/normalize';
import { numberToSpoken } from '../core/numbers';
import type { Item, MathVisual, StageDef } from './model';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (r: () => number, min: number, max: number) => min + Math.floor(r() * (max - min + 1));

interface Thing { emoji: string; es: string; esF: boolean; en: string }
const THINGS: Thing[] = [
  { emoji: '⭐', es: 'estrellas', esF: true, en: 'stars' },
  { emoji: '🍎', es: 'manzanas', esF: true, en: 'apples' },
  { emoji: '⚽', es: 'pelotas', esF: true, en: 'balls' },
  { emoji: '🌸', es: 'flores', esF: true, en: 'flowers' },
  { emoji: '🐟', es: 'peces', esF: false, en: 'fish' },
  { emoji: '🎈', es: 'globos', esF: false, en: 'balloons' },
  { emoji: '🍪', es: 'galletitas', esF: true, en: 'cookies' },
  { emoji: '🐞', es: 'vaquitas de San Antonio', esF: true, en: 'ladybugs' },
  { emoji: '🧁', es: 'pastelitos', esF: false, en: 'cupcakes' },
  { emoji: '💎', es: 'gemas', esF: true, en: 'gems' },
];

export const MATH_STAGES: StageDef[] = [
  { game: 'math', stage: 1, skill: 'conteo', title: { es: 'Contar', en: 'Counting' }, description: 'Contar de 1 a 10 objetos.', prerequisites: [] },
  { game: 'math', stage: 2, skill: 'suma-resta-1-cifra', title: { es: 'Sumas y restas hasta 10', en: 'Add & subtract to 10' }, description: 'Una cifra, resultados 1–10, sin negativos.', prerequisites: [1] },
  { game: 'math', stage: 3, skill: 'hasta-20', title: { es: 'Pasar el 10', en: 'Bridging 10' }, description: 'Sumas y restas que cruzan la decena (11–18).', prerequisites: [2] },
  { game: 'math', stage: 4, skill: 'decenas', title: { es: 'Decenas', en: 'Tens' }, description: 'Decenas y unidades sin llevar.', prerequisites: [3] },
  { game: 'math', stage: 5, skill: 'llevadas-prestamos', title: { es: 'Llevar y pedir prestado', en: 'Regrouping' }, description: 'Dos cifras con llevada o préstamo, resultado ≤ 99.', prerequisites: [4] },
  { game: 'math', stage: 6, skill: 'multiplicacion-grupos', title: { es: 'Grupos iguales', en: 'Equal groups' }, description: 'Multiplicación con grupos (2–5 grupos).', prerequisites: [3] },
  { game: 'math', stage: 7, skill: 'reparto-division', title: { es: 'Repartir', en: 'Sharing' }, description: 'División exacta como reparto.', prerequisites: [6] },
  { game: 'math', stage: 8, skill: 'problemas-dos-pasos', title: { es: 'Problemas', en: 'Word problems' }, description: 'Problemas breves y dos pasos.', prerequisites: [5, 7] },
];

interface Gen { key: string; expression: string; value: number; operands: number[]; narration: string; visual?: MathVisual; hints: string[]; difficulty: 1 | 2 | 3 }

const S = (n: number, lang: Lang) => numberToSpoken(n, lang);

function genCount(r: () => number, lang: Lang, i: number): Gen {
  const n = (i % 10) + 1;
  const t = THINGS[int(r, 0, THINGS.length - 1)];
  return {
    key: `count-${n}-${t.emoji}`, expression: '?', value: n, operands: [],
    narration: lang === 'es' ? `¿Cuánt${t.esF ? 'as' : 'os'} ${t.es} hay? Contal${t.esF ? 'as' : 'os'} despacito.` : `How many ${t.en} are there? Count them slowly.`,
    visual: { type: 'count', emoji: t.emoji, n },
    hints: lang === 'es' ? ['Tocá cada una con el dedo mientras contás.'] : ['Touch each one with your finger as you count.'],
    difficulty: n <= 4 ? 1 : n <= 7 ? 2 : 3,
  };
}

function addSub(a: number, b: number, op: '+' | '−', lang: Lang, visual: MathVisual | undefined, hints: string[], difficulty: 1 | 2 | 3): Gen {
  const value = op === '+' ? a + b : a - b;
  const word = lang === 'es' ? (op === '+' ? 'más' : 'menos') : op === '+' ? 'plus' : 'minus';
  return {
    key: `${a}${op}${b}`, expression: `${a} ${op} ${b}`, value, operands: [a, b],
    narration: lang === 'es' ? `¿Cuánto es ${S(a, lang)} ${word} ${S(b, lang)}?` : `What is ${S(a, lang)} ${word} ${S(b, lang)}?`,
    visual, hints, difficulty,
  };
}

function genSmall(r: () => number, lang: Lang): Gen | null {
  const t = THINGS[int(r, 0, THINGS.length - 1)];
  if (r() < 0.5) {
    const a = int(r, 1, 8); const b = int(r, 1, 9);
    if (a + b > 10) return null;
    return addSub(a, b, '+', lang, { type: 'add', emoji: t.emoji, a, b }, lang === 'es' ? ['Empezá por el número más grande y seguí contando.'] : ['Start from the bigger number and count on.'], a + b <= 5 ? 1 : 2);
  }
  const a = int(r, 2, 10); const b = int(r, 1, 9);
  if (a - b < 1 || a - b === b) return null;
  return addSub(a, b, '−', lang, { type: 'sub', emoji: t.emoji, a, b }, lang === 'es' ? ['Tapá los tachados y contá los que quedan.'] : ['Cover the crossed-out ones and count the rest.'], a <= 5 ? 1 : 2);
}

function genBridge(r: () => number, lang: Lang): Gen | null {
  const t = THINGS[int(r, 0, THINGS.length - 1)];
  if (r() < 0.5) {
    const a = int(r, 2, 9); const b = int(r, 2, 9);
    if (a + b < 11) return null;
    return addSub(a, b, '+', lang, { type: 'add', emoji: t.emoji, a, b }, lang === 'es' ? [`Completá el 10 primero: ¿cuánto le falta a ${a} para llegar a 10?`] : [`Make 10 first: how many does ${a} need to reach 10?`], a + b <= 13 ? 2 : 3);
  }
  const a = int(r, 11, 18); const b = int(r, 2, 9);
  if (a - b >= 10 || a - b < 1 || a - b === b) return null;
  return addSub(a, b, '−', lang, { type: 'sub', emoji: t.emoji, a, b }, lang === 'es' ? ['Primero bajá hasta el 10, después seguí.'] : ['First go down to 10, then keep going.'], 3);
}

function genTens(r: () => number, lang: Lang): Gen | null {
  const kind = int(r, 0, 2);
  let a: number; let b: number; let op: '+' | '−';
  if (kind === 0) { a = int(r, 1, 8) * 10; b = int(r, 1, 9); op = '+'; } // 30 + 4
  else if (kind === 1) { a = int(r, 1, 7) * 10 + int(r, 0, 9); b = int(r, 1, 2) * 10; op = '+'; } // 25 + 10
  else { a = int(r, 3, 9) * 10 + int(r, 0, 9); b = int(r, 1, 3) * 10; op = '−'; } // 57 − 20
  const v = op === '+' ? a + b : a - b;
  if (v > 99 || v < 1 || v === a || v === b) return null;
  if (op === '+' && (a % 10) + (b % 10) >= 10) return null; // sin llevar
  return addSub(a, b, op, lang, { type: 'base10', a, b, op }, lang === 'es' ? ['Mirá las barras de diez y los cubitos sueltos por separado.'] : ['Look at the tens rods and the single cubes separately.'], kind === 0 ? 1 : 2);
}

function genRegroup(r: () => number, lang: Lang): Gen | null {
  if (r() < 0.5) {
    const a = int(r, 11, 79); const b = int(r, 11, 49);
    if ((a % 10) + (b % 10) < 10 || a + b > 99) return null;
    return addSub(a, b, '+', lang, { type: 'base10', a, b, op: '+' }, lang === 'es' ? ['Sumá las unidades: si pasan de 9, formá una decena nueva.'] : ['Add the ones: if there are 10 or more, make a new ten.'], a + b > 70 ? 3 : 2);
  }
  const a = int(r, 21, 99); const b = int(r, 11, 59);
  if ((a % 10) >= (b % 10) || a - b < 1 || a - b === b) return null;
  return addSub(a, b, '−', lang, { type: 'base10', a, b, op: '−' }, lang === 'es' ? ['Si no alcanzan las unidades, desarmá una decena en diez cubitos.'] : ['If there are not enough ones, break a ten into ten ones.'], a > 60 ? 3 : 2);
}

function genMul(r: () => number, lang: Lang): Gen | null {
  const g = int(r, 2, 5); const p = int(r, 2, 6);
  const t = THINGS[int(r, 0, THINGS.length - 1)];
  const word = lang === 'es' ? 'por' : 'times';
  return {
    key: `${g}x${p}`, expression: `${g} × ${p}`, value: g * p, operands: [g, p],
    narration: lang === 'es' ? `Hay ${S(g, lang)} grupos de ${S(p, lang)}. ¿Cuánto es ${S(g, lang)} ${word} ${S(p, lang)}?` : `There are ${S(g, lang)} groups of ${S(p, lang)}. What is ${S(g, lang)} ${word} ${S(p, lang)}?`,
    visual: { type: 'groups', emoji: t.emoji, groups: g, per: p },
    hints: lang === 'es' ? [`Contá de a ${S(p, lang)}, un grupo por vez.`] : [`Count by ${S(p, lang)}s, one group at a time.`],
    difficulty: g * p <= 10 ? 1 : g * p <= 20 ? 2 : 3,
  };
}

function genDiv(r: () => number, lang: Lang): Gen | null {
  const d = int(r, 2, 5); const q = int(r, 2, 9);
  if (q === d) return null; // el resultado no puede ser un operando
  const total = d * q;
  const t = THINGS[int(r, 0, THINGS.length - 1)];
  return {
    key: `${total}/${d}`, expression: `${total} ÷ ${d}`, value: q, operands: [total, d],
    narration: lang === 'es'
      ? `Repartí ${S(total, lang)} ${t.es} en ${S(d, lang)} platos iguales. ¿Cuánt${t.esF ? 'as' : 'os'} van en cada plato?`
      : `Share ${S(total, lang)} ${t.en} equally on ${S(d, lang)} plates. How many go on each plate?`,
    visual: { type: 'share', emoji: t.emoji, total, groups: d },
    hints: lang === 'es' ? ['Poné uno en cada plato, y repetí hasta que no quede ninguno.'] : ['Put one on each plate, again and again, until none are left.'],
    difficulty: total <= 12 ? 1 : total <= 20 ? 2 : 3,
  };
}

function genProblem(r: () => number, lang: Lang): Gen | null {
  const kind = int(r, 0, 2);
  if (kind === 0) {
    const a = int(r, 2, 15); const b = int(r, 2, 15); const c = int(r, 1, 12);
    const v = a + b - c;
    if (v < 1 || v > 99 || [a, b, c].includes(v) || c >= a + b) return null;
    return {
      key: `(${a}+${b})-${c}`, expression: `(${a} + ${b}) − ${c}`, value: v, operands: [a, b, c],
      narration: lang === 'es' ? `Primero resolvé el paréntesis. ${S(a, lang)} más ${S(b, lang)}, y después menos ${S(c, lang)}. ¿Cuánto da?` : `First solve the brackets. ${S(a, lang)} plus ${S(b, lang)}, and then minus ${S(c, lang)}. What is the answer?`,
      visual: { type: 'steps' },
      hints: lang === 'es' ? [`Primero: ¿cuánto es ${a} + ${b}?`] : [`First: what is ${a} + ${b}?`], difficulty: 2,
    };
  }
  if (kind === 1) {
    const a = int(r, 2, 5); const b = int(r, 2, 5); const c = int(r, 1, 9);
    const v = a * b + c;
    if (v > 99 || [a, b, c].includes(v)) return null;
    return {
      key: `${a}x${b}+${c}`, expression: `(${a} × ${b}) + ${c}`, value: v, operands: [a, b, c],
      narration: lang === 'es' ? `Primero resolvé el paréntesis. ${S(a, lang)} por ${S(b, lang)}, y después más ${S(c, lang)}. ¿Cuánto da?` : `First solve the brackets. ${S(a, lang)} times ${S(b, lang)}, and then plus ${S(c, lang)}. What is the answer?`,
      visual: { type: 'steps' },
      hints: lang === 'es' ? [`Primero: ¿cuánto es ${a} × ${b}?`] : [`First: what is ${a} × ${b}?`], difficulty: 3,
    };
  }
  const a = int(r, 4, 15); const b = int(r, 2, 9); const c = int(r, 1, 9);
  const v = a + b - c;
  if (v < 1 || [a, b, c].includes(v) || c > a + b) return null;
  const t = THINGS[int(r, 0, THINGS.length - 1)];
  return {
    key: `p${a}+${b}-${c}${t.emoji}`, expression: `${a} + ${b} − ${c}`, value: v, operands: [a, b, c],
    narration: lang === 'es'
      ? `Tenés ${S(a, lang)} ${t.es}. Te regalan ${S(b, lang)} más y después regalás ${S(c, lang)}. ¿Cuánt${t.esF ? 'as' : 'os'} te quedan?`
      : `You have ${S(a, lang)} ${t.en}. You get ${S(b, lang)} more, and then you give away ${S(c, lang)}. How many are left?`,
    visual: { type: 'steps', emoji: t.emoji },
    hints: lang === 'es' ? [`Primero sumá lo que te regalan: ${a} + ${b}.`] : [`First add what you get: ${a} + ${b}.`], difficulty: 2,
  };
}

const GENERATORS: Record<number, (r: () => number, lang: Lang, i: number) => Gen | null> = {
  1: genCount, 2: genSmall, 3: genBridge, 4: genTens, 5: genRegroup, 6: genMul, 7: genDiv, 8: genProblem,
};

export const MATH_ITEMS_PER_STAGE = 20;

export function mathItems(lang: Lang, seed = 2026): Item[] {
  const out: Item[] = [];
  for (let stage = 1; stage <= 8; stage++) {
    const r = mulberry32(seed * 100 + stage * 7 + (lang === 'es' ? 1 : 2));
    const seen = new Set<string>();
    let i = 0; let guard = 0;
    while (i < MATH_ITEMS_PER_STAGE && guard++ < 20000) {
      const g = GENERATORS[stage](r, lang, i);
      if (!g || seen.has(g.key)) continue;
      seen.add(g.key);
      out.push({
        id: `math-${lang}-${stage}-${i + 1}`, game: 'math', lang, stage, difficulty: g.difficulty,
        display: { type: 'math', expression: g.expression, visual: g.visual },
        narration: g.narration,
        expected: { kind: 'number', value: g.value, operands: g.operands },
        answerLabel: String(g.value),
        hints: g.hints,
      });
      i++;
    }
    if (i < MATH_ITEMS_PER_STAGE) throw new Error(`No se pudieron generar ${MATH_ITEMS_PER_STAGE} variantes para la etapa ${stage}`);
  }
  return out;
}
