/**
 * Números hablados ES/EN de 0 a 999 (la base cubría 0–99).
 * Se parsean palabras y dígitos sobre tokens ya normalizados (sin tildes).
 */
import type { Lang } from './normalize';

const ES_UNITS: Record<string, number> = {
  cero: 0, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
};
const ES_TEENS: Record<string, number> = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24,
  veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
};
const ES_TENS: Record<string, number> = {
  diez: 10, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
};
const ES_HUNDREDS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};

const EN_UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
};
const EN_TEENS: Record<string, number> = {
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** Homófonos frecuentes en inglés: solo valen si son la respuesta completa. */
const EN_WHOLE_ANSWER_HOMOPHONES: Record<string, number> = { to: 2, too: 2, for: 4, fore: 4, won: 1, ate: 8 };

export const OPERATOR_WORDS: Record<Lang, string[]> = {
  es: ['mas', 'menos', 'por', 'dividido', 'entre', 'veces', 'x', 'multiplicado'],
  en: ['plus', 'minus', 'times', 'divided', 'by', 'multiplied', 'over', 'x'],
};

interface Parsed { value: number; next: number }

function digitAt(tokens: string[], i: number): Parsed | null {
  const t = tokens[i];
  if (t !== undefined && /^\d{1,3}$/.test(t)) return { value: Number(t), next: i + 1 };
  return null;
}

function esBelow100(tokens: string[], i: number): Parsed | null {
  const t = tokens[i];
  if (t === undefined) return null;
  if (t in ES_TENS && tokens[i + 1] === 'y' && tokens[i + 2] !== undefined && tokens[i + 2] in ES_UNITS && ES_UNITS[tokens[i + 2]] > 0) {
    return { value: ES_TENS[t] + ES_UNITS[tokens[i + 2]], next: i + 3 };
  }
  if (t in ES_TEENS) return { value: ES_TEENS[t], next: i + 1 };
  if (t in ES_TENS) return { value: ES_TENS[t], next: i + 1 };
  if (t in ES_UNITS) return { value: ES_UNITS[t], next: i + 1 };
  return null;
}

function esNumber(tokens: string[], i: number): Parsed | null {
  const d = digitAt(tokens, i);
  if (d) return d;
  const t = tokens[i];
  if (t !== undefined && t in ES_HUNDREDS) {
    const base = ES_HUNDREDS[t];
    if (t === 'cien') return { value: 100, next: i + 1 };
    const rest = esBelow100(tokens, i + 1);
    if (rest && rest.value > 0) return { value: base + rest.value, next: rest.next };
    return { value: base, next: i + 1 };
  }
  return esBelow100(tokens, i);
}

function enBelow100(tokens: string[], i: number): Parsed | null {
  const t = tokens[i];
  if (t === undefined) return null;
  if (t in EN_TENS) {
    const u = tokens[i + 1];
    if (u !== undefined && u in EN_UNITS && EN_UNITS[u] > 0) return { value: EN_TENS[t] + EN_UNITS[u], next: i + 2 };
    return { value: EN_TENS[t], next: i + 1 };
  }
  if (t in EN_TEENS) return { value: EN_TEENS[t], next: i + 1 };
  if (t in EN_UNITS) return { value: EN_UNITS[t], next: i + 1 };
  return null;
}

function enNumber(tokens: string[], i: number): Parsed | null {
  const d = digitAt(tokens, i);
  if (d) return d;
  let j = i;
  let hundreds = 0;
  if ((tokens[j] === 'a' || tokens[j] === 'one') && tokens[j + 1] === 'hundred') { hundreds = 100; j += 2; }
  else if (tokens[j] !== undefined && tokens[j] in EN_UNITS && tokens[j + 1] === 'hundred') { hundreds = EN_UNITS[tokens[j]] * 100; j += 2; }
  else if (tokens[j] === 'hundred') { hundreds = 100; j += 1; }
  if (hundreds > 0) {
    let k = j;
    if (tokens[k] === 'and') k += 1;
    const rest = enBelow100(tokens, k);
    if (rest && rest.value > 0) return { value: hundreds + rest.value, next: rest.next };
    return { value: hundreds, next: j };
  }
  return enBelow100(tokens, i);
}

export interface NumberToken { value: number; start: number; end: number }

/** Extrae todos los números, en orden, de una lista de tokens normalizados. */
export function extractNumbers(tokens: string[], lang: Lang): NumberToken[] {
  const out: NumberToken[] = [];
  if (tokens.length === 1) {
    const t = tokens[0];
    if (lang === 'en' && t in EN_WHOLE_ANSWER_HOMOPHONES) return [{ value: EN_WHOLE_ANSWER_HOMOPHONES[t], start: 0, end: 1 }];
    if (lang === 'es' && (t === 'un' || t === 'una')) return [{ value: 1, start: 0, end: 1 }];
  }
  let i = 0;
  while (i < tokens.length) {
    const p = lang === 'es' ? esNumber(tokens, i) : enNumber(tokens, i);
    if (p) { out.push({ value: p.value, start: i, end: p.next }); i = p.next; }
    else i += 1;
  }
  return out;
}

/** Interpreta un texto completo como UN número (p. ej. respuesta escrita). */
export function parseWholeNumber(tokens: string[], lang: Lang): number | null {
  if (tokens.length === 0) return null;
  const nums = extractNumbers(tokens, lang);
  if (nums.length === 1 && nums[0].start === 0 && nums[0].end === tokens.length) return nums[0].value;
  return null;
}

const ES_UNIT_NAMES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const ES_10_29 = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve',
  'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve'];
const ES_TEN_NAMES = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const ES_HUNDRED_NAMES = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
const EN_0_19 = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TEN_NAMES = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Nombre normalizado (sin tildes) de un número 0–999. */
export function numberToWords(n: number, lang: Lang): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new RangeError(`Número fuera de rango: ${n}`);
  if (lang === 'es') {
    if (n === 100) return 'cien';
    const h = Math.floor(n / 100);
    const r = n % 100;
    const parts: string[] = [];
    if (h > 0) parts.push(ES_HUNDRED_NAMES[h]);
    if (r > 0 || n === 0) {
      if (r < 10) parts.push(ES_UNIT_NAMES[r]);
      else if (r < 30) parts.push(ES_10_29[r - 10]);
      else parts.push(r % 10 === 0 ? ES_TEN_NAMES[r / 10] : `${ES_TEN_NAMES[Math.floor(r / 10)]} y ${ES_UNIT_NAMES[r % 10]}`);
    }
    return parts.join(' ');
  }
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${EN_0_19[h]} hundred`);
  if (r > 0 || n === 0) {
    if (r < 20) parts.push(EN_0_19[r]);
    else parts.push(r % 10 === 0 ? EN_TEN_NAMES[r / 10] : `${EN_TEN_NAMES[Math.floor(r / 10)]} ${EN_0_19[r % 10]}`);
  }
  return parts.join(' ');
}

/** Forma para mostrar/narrar con tildes (solo español cambia). */
export function numberToSpoken(n: number, lang: Lang): string {
  const w = numberToWords(n, lang);
  if (lang === 'en') return w;
  return w
    .replace('dieciseis', 'dieciséis').replace('veintidos', 'veintidós').replace('veintitres', 'veintitrés')
    .replace('veintiseis', 'veintiséis');
}

export const NUMBER_RANGE = { min: 0, max: 999 } as const;
