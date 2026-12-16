/**
 * Normalización de texto ES/EN para comparar transcripciones con respuestas.
 *
 * Reglas explícitas (documentadas en docs/EVALUACION.md):
 *  - minúsculas, sin tildes ni diéresis (la ñ se conserva), sin puntuación;
 *  - se quitan SOLO muletillas al principio/final y fórmulas de entrada al principio
 *    («es un», «the answer is»...). Nunca se quitan negaciones ni palabras del medio.
 */
export type Lang = 'es' | 'en';
export type Locale = 'es-AR' | 'en-US';

export const LOCALE: Record<Lang, Locale> = { es: 'es-AR', en: 'en-US' };

export function basicNormalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/ñ/g, '\u0000')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0000/g, 'ñ')
    .replace(/[’'`´]/g, ' ')
    .replace(/[-‐‑–—_/]/g, ' ')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(input: string): string[] {
  const n = basicNormalize(input);
  return n ? n.split(' ') : [];
}

/** Muletillas que se descartan al principio o al final de una respuesta. */
export const FILLERS: Record<Lang, string[]> = {
  es: ['eh', 'ehh', 'em', 'emm', 'mm', 'mmm', 'hmm', 'ah', 'este', 'bueno', 'a ver', 'okay', 'ok', 'o sea', 'mmm este'],
  en: ['um', 'umm', 'uh', 'uhm', 'uhh', 'er', 'erm', 'hmm', 'mm', 'okay', 'ok', 'so', 'well', 'oh'],
};

/** Fórmulas de entrada para nombrar una imagen (se quitan solo al principio). */
export const PICTURE_CARRIERS: Record<Lang, string[]> = {
  es: ['creo que es', 'yo veo', 'veo', 'es', 'son', 'hay', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las'],
  en: ['i think it is', 'i think it s', 'i see', 'it is', 'it s', 'its', 'this is', 'that is', 'that s', 'there is', 'there are', 'a', 'an', 'the', 'some'],
};

/** Fórmulas de entrada para el resultado de una cuenta. */
export const MATH_CARRIERS: Record<Lang, string[]> = {
  es: ['el resultado es', 'la respuesta es', 'creo que es', 'creo que da', 'es igual a', 'igual a', 'me da', 'da', 'es', 'son'],
  en: ['the answer is', 'the result is', 'i think it is', 'i think it s', 'it is', 'it s', 'its', 'that s', 'equals', 'makes', 'is'],
};

/** Palabras de negación: nunca se eliminan; su presencia impide aceptar. */
export const NEGATIONS: Record<Lang, string[]> = {
  es: ['no', 'ni', 'nunca', 'tampoco', 'nada'],
  en: ['no', 'not', 'isn', 'aren', 'don', 'doesn', 'never', 'nope'],
};

/** Respuestas de «no sé». */
export const DONT_KNOW: Record<Lang, string[]> = {
  es: ['no se', 'no lo se', 'ni idea', 'no me acuerdo'],
  en: ['i don t know', 'i dont know', 'dont know', 'don t know', 'no idea', 'i forgot'],
};

/**
 * Salidas frecuentes de Whisper sobre silencio/ruido ("alucinaciones").
 * Se tratan como «no entendido», nunca como respuesta.
 */
export const ASR_HALLUCINATIONS: string[] = [
  'gracias', 'muchas gracias', 'gracias por ver', 'gracias por ver el video', 'subtitulos realizados por la comunidad de amara org',
  'subtitulado por la comunidad de amara org', 'amara org', 'thank you', 'thanks', 'thank you for watching', 'thanks for watching',
  'you', 'bye', 'musica', 'music', 'blank audio', 'silencio', 'silence', 'applause', 'aplausos', 'risas', 'laughter',
];

function stripPhrase(tokens: string[], phrases: string[], where: 'start' | 'end'): { tokens: string[]; changed: boolean } {
  // Frases más largas primero para que «es un» se quite antes que «es».
  const sorted = [...phrases].sort((a, b) => b.split(' ').length - a.split(' ').length);
  for (const p of sorted) {
    const pt = p.split(' ');
    if (pt.length > tokens.length) continue;
    const slice = where === 'start' ? tokens.slice(0, pt.length) : tokens.slice(tokens.length - pt.length);
    if (slice.join(' ') === p) {
      return { tokens: where === 'start' ? tokens.slice(pt.length) : tokens.slice(0, tokens.length - pt.length), changed: true };
    }
  }
  return { tokens, changed: false };
}

export interface StripOptions {
  carriers?: string[];
  /** Máximo de pasadas al principio: evita «comerse» una respuesta entera. */
  maxPasses?: number;
}

/**
 * Quita muletillas al principio y al final, y fórmulas de entrada al principio.
 * Nunca deja el resultado vacío si había contenido que no era muletilla:
 * si al quitar una fórmula se vacía (p. ej. la respuesta es «la»), se conserva.
 */
export function stripLeadIns(tokens: string[], lang: Lang, opts: StripOptions = {}): string[] {
  const maxPasses = opts.maxPasses ?? 4;
  let t = tokens;
  for (let i = 0; i < maxPasses; i++) {
    const f = stripPhrase(t, FILLERS[lang], 'start');
    if (f.changed) { t = f.tokens; continue; }
    if (opts.carriers) {
      const c = stripPhrase(t, opts.carriers, 'start');
      if (c.changed && c.tokens.length > 0) { t = c.tokens; continue; }
    }
    break;
  }
  for (let i = 0; i < 2; i++) {
    const f = stripPhrase(t, FILLERS[lang], 'end');
    if (f.changed && f.tokens.length > 0) t = f.tokens; else break;
  }
  return t;
}

export function hasNegation(tokens: string[], lang: Lang): boolean {
  const set = new Set(NEGATIONS[lang]);
  return tokens.some((t) => set.has(t));
}

export function isDontKnow(normalized: string, lang: Lang): boolean {
  return DONT_KNOW[lang].some((p) => normalized === p || normalized.startsWith(p + ' '));
}

export function isHallucination(normalized: string): boolean {
  return normalized.length === 0 || ASR_HALLUCINATIONS.includes(normalized);
}

/** Elimina repeticiones inmediatas («elefante elefante») y arranques parciales («ele elefante»). */
export function collapseRepeats(tokens: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const next = tokens[i + 1];
    if (out.length && out[out.length - 1] === tok) continue;
    if (next && next.length > tok.length && next.startsWith(tok) && tok.length >= 1) continue; // arranque parcial
    out.push(tok);
  }
  return out;
}
