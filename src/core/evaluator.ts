/**
 * AnswerEvaluator: decide si una actividad está resuelta a partir de lo que se oyó.
 *
 * Separa cuatro resultados (más «no-speech»):
 *   correct    → respuesta correcta.
 *   incorrect  → respuesta claramente distinta (error de aprendizaje).
 *   unclear    → no se pudo entender / posible corte / eco / negación: se pide repetir,
 *                NO cuenta como error ni baja la habilidad.
 *   no-speech  → no hubo voz.
 *   technical  → lo asigna el controlador de sesión ante fallos de captura/ASR.
 *
 * Umbral hablado: similitud de caracteres ≥ 0,70 (ver similarity.ts).
 * Las respuestas escritas se comparan de forma exacta tras normalizar.
 * Reglas completas y ejemplos: docs/EVALUACION.md.
 */
import {
  basicNormalize, collapseRepeats, FILLERS, hasNegation, isDontKnow, isHallucination, MATH_CARRIERS,
  NEGATIONS, PICTURE_CARRIERS, stripLeadIns, tokenize, type Lang,
} from './normalize';
import { classifySingleEdit, similarity, SPOKEN_THRESHOLD } from './similarity';
import { phoneticKey, soundsSame } from './phonetic';
import { extractNumbers, numberToWords, OPERATOR_WORDS, parseWholeNumber } from './numbers';
import type { Alternative, EvalContext, EvalInput, EvalResult, Expected, SlotSpec } from './types';

/** Por debajo de esta similitud un texto desconocido se trata como «no entendido». */
export const NEAR_MISS_FLOOR = 0.5;
/** Confianza de proveedor por debajo de la cual una coincidencia NO exacta pasa a «no entendido». */
export const LOW_PROVIDER_CONFIDENCE = 0.15;
/** Palabras cortas: hasta esta longitud se aplica la regla de pares mínimos. */
export const SHORT_WORD_MAX = 4;
/** Sílabas y palabras mínimas: el ASR es poco confiable y un «casi» no se cuenta como error. */
export const TINY_WORD_MAX = 3;

/** Une vocales repetidas («suuu» → «su»). Las consonantes dobles no: «perra» ≠ «pera». */
const squeeze = (w: string) => w.replace(/([aeiou])\1+/g, '$1');

const ARTICLES: Record<Lang, string[]> = {
  es: ['el', 'la', 'los', 'las', 'un', 'una'],
  en: ['a', 'an', 'the'],
};

const CONNECTORS: Record<Lang, string[]> = {
  es: ['y', 'e', 'con', 'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las', 'de', 'del', 'al'],
  en: ['and', 'with', 'a', 'an', 'the', 'some', 'of'],
};

function result(partial: Omit<EvalResult, 'compared'> & { compared?: string }): EvalResult {
  return { compared: '', ...partial };
}

function firstNonEmpty(alts: Alternative[]): Alternative[] {
  return alts.filter((a) => basicNormalize(a.text).length > 0);
}

export function evaluate(expected: Expected, input: EvalInput, ctx: EvalContext): EvalResult {
  const alts = firstNonEmpty(input.alternatives);
  if (alts.length === 0) {
    return result({ verdict: input.source === 'typed' ? 'unclear' : 'no-speech', reason: input.source === 'typed' ? 'vacio' : 'sin-voz', heard: '' });
  }
  const primary = alts[0];
  const heard = primary.text;
  const norm = basicNormalize(heard);

  if (input.source === 'voice') {
    if (isHallucination(norm)) return result({ verdict: 'unclear', reason: 'asr-alucinacion', heard, compared: norm });
    if (input.lastNarration && isEcho(norm, input.lastNarration)) {
      return result({ verdict: 'unclear', reason: 'eco-narracion', heard, compared: norm });
    }
  }

  switch (expected.kind) {
    case 'word': return evalWord(expected, alts, input, ctx);
    case 'slots': return evalSlots(expected, alts, input, ctx);
    case 'phrase': return evalPhrase(expected, alts, input, ctx);
    case 'number': return evalNumber(expected, alts, input, ctx);
  }
}

/** El reconocedor devolvió (casi) la consigna que acaba de decir el juego. */
export function isEcho(normHeard: string, narration: string): boolean {
  const n = basicNormalize(narration);
  if (!n || !normHeard) return false;
  if (normHeard.split(' ').length < 2) return false; // una palabra suelta no se considera eco
  if (similarity(normHeard, n) >= 0.75) return true;
  return normHeard.length >= 10 && n.includes(normHeard);
}

// ───────────────────────────── Palabras ─────────────────────────────

function wordCandidate(text: string, ctx: EvalContext): { tokens: string[]; cand: string; joined: string } {
  const carriers = ctx.game === 'picture' ? PICTURE_CARRIERS[ctx.lang] : undefined;
  const tokens = collapseRepeats(stripLeadIns(tokenize(text), ctx.lang, { carriers }));
  return { tokens, cand: tokens.join(' '), joined: tokens.join('') };
}

function evalWord(exp: Extract<Expected, { kind: 'word' }>, alts: Alternative[], input: EvalInput, ctx: EvalContext): EvalResult {
  const accepted = exp.accepted.map(basicNormalize);
  const acceptedSet = new Set(accepted);
  const distractors = (exp.distractors ?? []).map(basicNormalize);
  const others = new Set<string>([...distractors, ...[...ctx.lexicon].filter((w) => !acceptedSet.has(w))]);
  const heard = alts[0].text;
  const p = wordCandidate(heard, ctx);
  const base = { heard, compared: p.cand, providerConfidence: alts[0].confidence };

  const normFull = basicNormalize(heard);
  if (isDontKnow(normFull, ctx.lang)) return result({ ...base, verdict: 'incorrect', reason: 'no-se' });

  if (input.source === 'typed') {
    if (acceptedSet.has(p.cand)) return result({ ...base, verdict: 'correct', reason: 'escrito-exacto', similarity: 1, matched: p.cand });
    return result({ ...base, verdict: 'incorrect', reason: 'escrito-distinto', similarity: bestSim(p.cand, accepted).sim });
  }

  if (hasNegation(p.tokens, ctx.lang)) return result({ ...base, verdict: 'unclear', reason: 'negacion' });

  // 1) Coincidencia exacta de la alternativa principal.
  if (acceptedSet.has(p.cand)) return result({ ...base, verdict: 'correct', reason: 'exacto', similarity: 1, matched: p.cand, alternativeIndex: 0 });
  if (ctx.game === 'reading' && p.tokens.length > 1 && acceptedSet.has(p.joined)) {
    return result({ ...base, verdict: 'correct', reason: 'silabas-unidas', similarity: 1, matched: p.joined, alternativeIndex: 0 });
  }
  // 1b) Homófono: se escribe distinto pero suena igual (casa/caza, vaca/baca, sun/son).
  const keyP = phoneticKey(p.cand, ctx.lang);
  const keyJ = phoneticKey(p.joined, ctx.lang);
  const homo = accepted.find((a) => phoneticKey(a, ctx.lang) === keyP || (ctx.game === 'reading' && phoneticKey(a, ctx.lang) === keyJ));
  if (homo) return result({ ...base, verdict: 'correct', reason: 'homofono', similarity: similarity(p.cand, homo), matched: homo, alternativeIndex: 0 });
  // 1c) Vocal estirada («suuu», «gaaato»): en castellano se unen vocales repetidas, solo si la respuesta
  //     esperada no tiene vocales dobles. Las consonantes no se tocan (perra ≠ pera, pero ≠ perro).
  if (ctx.lang === 'es') {
    const sq = squeeze(p.cand);
    const stretched = accepted.find((a) => !/([aeiou])\1/.test(a) && a === sq);
    if (stretched && sq !== p.cand) return result({ ...base, verdict: 'correct', reason: 'alargado', similarity: similarity(p.cand, stretched), matched: stretched, alternativeIndex: 0 });
  }
  // 2) La principal es otra palabra conocida: error claro; ninguna alternativa la corrige.
  if (others.has(p.cand)) return result({ ...base, verdict: 'incorrect', reason: 'otra-palabra', similarity: bestSim(p.cand, accepted).sim });

  // 3) Alternativas secundarias: solo coincidencia exacta normalizada.
  for (let i = 1; i < alts.length; i++) {
    const a = wordCandidate(alts[i].text, ctx);
    if (acceptedSet.has(a.cand) || accepted.some((x) => soundsSame(a.cand, x, ctx.lang))) {
      return result({ ...base, verdict: 'correct', reason: 'alternativa-exacta', similarity: 1, matched: a.cand, alternativeIndex: i });
    }
  }

  // 4) Similitud ≥ 0,70 sobre la principal, con protecciones.
  if (p.tokens.length > maxTokens(accepted) + 1) {
    // Frase larga: no se acepta por contener la palabra en cualquier lugar.
    return result({ ...base, verdict: 'unclear', reason: 'frase-larga', similarity: bestSim(p.cand, accepted).sim });
  }
  const b1 = bestSim(p.cand, accepted);
  const b2 = ctx.game === 'reading' ? bestSim(p.joined, accepted) : b1;
  const best = b2.sim > b1.sim ? b2 : b1;
  const heardForm = b2.sim > b1.sim ? p.joined : p.cand;
  const rival = bestSim(heardForm, [...others]);

  if (best.sim >= SPOKEN_THRESHOLD) {
    if (best.word.length <= SHORT_WORD_MAX) {
      const edit = classifySingleEdit(heardForm, best.word);
      // Primera letra perdida: puede ser gato, pato o rato; no se decide sin más evidencia.
      if (edit === 'onset-deletion') return result({ ...base, verdict: 'unclear', reason: 'posible-corte-inicio', similarity: best.sim });
      if (edit === 'onset-substitution') return result({ ...base, verdict: 'incorrect', reason: 'par-minimo', similarity: best.sim });
    }
    if (rival.sim >= best.sim) {
      return result({ ...base, verdict: 'incorrect', reason: 'mas-parecido-a-otra', similarity: best.sim, matched: rival.word });
    }
    if (alts[0].confidence !== undefined && alts[0].confidence < LOW_PROVIDER_CONFIDENCE) {
      return result({ ...base, verdict: 'unclear', reason: 'confianza-baja', similarity: best.sim });
    }
    return result({ ...base, verdict: 'correct', reason: 'similar', similarity: best.sim, matched: best.word, alternativeIndex: 0 });
  }

  // 5) Debajo del umbral.
  const cut = truncation(heardForm, accepted);
  if (cut) return result({ ...base, verdict: 'unclear', reason: cut, similarity: best.sim });
  if (best.word.length <= TINY_WORD_MAX && ctx.game === 'reading') {
    // Sílabas y palabras de 2–3 letras: el reconocedor suele «completarlas» con otra palabra (su → sus, sur, sue).
    // Solo un cambio de la primera letra con el mismo largo (su → tu) es un error claro; el resto se pide repetir.
    if (classifySingleEdit(heardForm, best.word) === 'onset-substitution') return result({ ...base, verdict: 'incorrect', reason: 'par-minimo', similarity: best.sim });
    return result({ ...base, verdict: 'unclear', reason: 'silaba-dudosa', similarity: best.sim });
  }
  if (best.sim >= NEAR_MISS_FLOOR) {
    // En lectura, «casi» es un error de lectura; al nombrar imágenes puede ser pronunciación/ASR: se pide repetir.
    return ctx.game === 'reading'
      ? result({ ...base, verdict: 'incorrect', reason: 'casi', similarity: best.sim })
      : result({ ...base, verdict: 'unclear', reason: 'casi', similarity: best.sim });
  }
  return result({ ...base, verdict: 'unclear', reason: 'no-entendido', similarity: best.sim });
}

function maxTokens(phrases: string[]): number {
  return Math.max(...phrases.map((p) => p.split(' ').length));
}

function bestSim(heard: string, candidates: string[]): { sim: number; word: string } {
  let best = { sim: 0, word: '' };
  for (const c of candidates) {
    const s = similarity(heard, c);
    if (s > best.sim) best = { sim: s, word: c };
  }
  return best;
}

/** Prefijo o sufijo de una respuesta válida: probable corte de captura, no error. */
function truncation(heard: string, accepted: string[]): string | null {
  if (heard.length < 2) return null;
  for (const a of accepted) {
    if (heard.length >= a.length) continue;
    if (heard.length * 2 < a.length) continue;
    if (a.startsWith(heard)) return 'posible-corte-final';
    if (a.endsWith(heard)) return 'posible-corte-inicio';
  }
  return null;
}

function tokenMatches(heardTok: string, target: string, lang: Lang): boolean {
  if (soundsSame(heardTok, target, lang)) return true;
  if (similarity(heardTok, target) < SPOKEN_THRESHOLD) return false;
  if (target.length <= SHORT_WORD_MAX && classifySingleEdit(heardTok, target) !== 'other') return false;
  return true;
}

/** Un token que es OTRA palabra conocida nunca se acepta por parecido (gatos ≠ patos). */
function isOtherKnownWord(tok: string, target: string, ctx: EvalContext, own: ReadonlySet<string>): boolean {
  return ctx.lexicon.has(tok) && !own.has(tok) && !soundsSame(tok, target, ctx.lang);
}

// ───────────────────────────── Ranuras (dos elementos, atributos, acciones) ─────────────────────────────

interface SlotEval { verdict: EvalResult['verdict']; reason: string; matched: string[] }

function evalSlotsOnce(exp: Extract<Expected, { kind: 'slots' }>, text: string, ctx: EvalContext, strict: boolean): SlotEval {
  const tokens = stripLeadIns(tokenize(text), ctx.lang, { carriers: PICTURE_CARRIERS[ctx.lang] });
  const used = new Array<boolean>(tokens.length).fill(false);
  const matched: string[] = [];
  const slotAliasWords = new Set<string>();
  for (const s of exp.slots) if ('aliases' in s) s.aliases.forEach((a) => basicNormalize(a).split(' ').forEach((w) => slotAliasWords.add(w)));

  const nums = extractNumbers(tokens, ctx.lang);
  const slotDone = new Array<boolean>(exp.slots.length).fill(false);

  // Números: el valor debe ser exacto; otro número claramente dicho es error.
  for (let si = 0; si < exp.slots.length; si++) {
    const s = exp.slots[si] as SlotSpec;
    if (!('number' in s)) continue;
    const hit = nums.find((n) => n.value === s.number && !used.slice(n.start, n.end).some(Boolean));
    if (hit) {
      for (let k = hit.start; k < hit.end; k++) used[k] = true;
      slotDone[si] = true; matched.push(String(s.number));
    }
  }
  for (const n of nums) {
    if (!used.slice(n.start, n.end).some(Boolean)) {
      const tok = tokens.slice(n.start, n.end).join(' ');
      // «un/una» como artículo no cuenta como número cuando no hay ranura numérica.
      if (tok === 'un' || tok === 'una' || tok === 'a' || tok === 'an') continue;
      if (exp.slots.some((s) => 'number' in s)) return { verdict: 'incorrect', reason: 'otro-numero', matched };
    }
  }

  // Ranuras de palabras: primero exactas (todas), luego por similitud.
  for (const pass of strict ? ['exact'] : ['exact', 'fuzzy']) {
    for (let si = 0; si < exp.slots.length; si++) {
      if (slotDone[si]) continue;
      const s = exp.slots[si];
      if (!('aliases' in s)) continue;
      const aliases = s.aliases.map(basicNormalize).sort((a, b) => b.split(' ').length - a.split(' ').length);
      outer: for (const alias of aliases) {
        const at = alias.split(' ');
        for (let i = 0; i + at.length <= tokens.length; i++) {
          if (used.slice(i, i + at.length).some(Boolean)) continue;
          const ok = pass === 'exact'
            ? tokens.slice(i, i + at.length).join(' ') === alias
            : at.every((w, k) => !isOtherKnownWord(tokens[i + k], w, ctx, slotAliasWords) && tokenMatches(tokens[i + k], w, ctx.lang));
          if (ok) {
            for (let k = i; k < i + at.length; k++) used[k] = true;
            slotDone[si] = true; matched.push(alias);
            break outer;
          }
        }
      }
    }
  }

  const allowed = new Set([...CONNECTORS[ctx.lang], ...FILLERS[ctx.lang], ...(exp.optional ?? []).map(basicNormalize)]);
  const leftovers = tokens.filter((t, i) => !used[i] && !allowed.has(t));
  const negation = new Set(NEGATIONS[ctx.lang]);
  if (leftovers.some((t) => negation.has(t))) return { verdict: 'unclear', reason: 'negacion', matched };
  const distractors = new Set((exp.distractors ?? []).map(basicNormalize));
  const conflicting = leftovers.filter((t) => (ctx.lexicon.has(t) || distractors.has(t)) && !slotAliasWords.has(t));
  const allDone = slotDone.every(Boolean);

  if (conflicting.length > 0) return { verdict: 'incorrect', reason: allDone ? 'palabra-de-mas' : 'otra-palabra', matched };
  if (allDone) {
    if (strict && leftovers.length > 0) return { verdict: 'unclear', reason: 'palabras-extra', matched };
    if (leftovers.length <= 1) return { verdict: 'correct', reason: leftovers.length ? 'ranuras-con-ruido' : 'ranuras', matched };
    return { verdict: 'unclear', reason: 'frase-confusa', matched };
  }
  if (matched.length > 0) return { verdict: 'incorrect', reason: 'incompleto', matched };
  return { verdict: 'unclear', reason: 'no-entendido', matched };
}

function evalSlots(exp: Extract<Expected, { kind: 'slots' }>, alts: Alternative[], input: EvalInput, ctx: EvalContext): EvalResult {
  const heard = alts[0].text;
  const base = { heard, compared: basicNormalize(heard), providerConfidence: alts[0].confidence };
  if (isDontKnow(base.compared, ctx.lang)) return result({ ...base, verdict: 'incorrect', reason: 'no-se' });
  if (input.source === 'typed') {
    const r = evalSlotsOnce(exp, heard, ctx, true);
    return result({ ...base, verdict: r.verdict === 'correct' ? 'correct' : 'incorrect', reason: r.verdict === 'correct' ? 'escrito-exacto' : 'escrito-distinto', matched: r.matched.join(' + ') });
  }
  const r = evalSlotsOnce(exp, heard, ctx, false);
  if (r.verdict === 'correct' || r.reason === 'otra-palabra' || r.reason === 'otro-numero' || r.reason === 'palabra-de-mas' || r.reason === 'negacion') {
    return result({ ...base, verdict: r.verdict, reason: r.reason, matched: r.matched.join(' + '), alternativeIndex: 0 });
  }
  for (let i = 1; i < alts.length; i++) {
    const a = evalSlotsOnce(exp, alts[i].text, ctx, true);
    if (a.verdict === 'correct') return result({ ...base, verdict: 'correct', reason: 'alternativa-exacta', matched: a.matched.join(' + '), alternativeIndex: i });
  }
  return result({ ...base, verdict: r.verdict, reason: r.reason, matched: r.matched.join(' + ') });
}

// ───────────────────────────── Frases de lectura ─────────────────────────────

interface Alignment { omitted: string[]; substituted: Array<{ expected: string; heard: string }>; inserted: string[]; repeated: string[]; matchedCount: number }

/**
 * Alinea palabras esperadas con tokens oídos (programación dinámica).
 * Una palabra esperada puede corresponder a 1–4 tokens unidos (lectura por sílabas: «ma ri po sa»).
 * Repeticiones y arranques parciales («la ca... casa») no cuentan como error.
 */
export function alignPhrase(expected: string[], heard: string[], lang: Lang, exact = false, lexicon: ReadonlySet<string> = new Set()): Alignment {
  const E = expected.map(basicNormalize);
  const H = heard;
  const fillers = new Set(FILLERS[lang]);
  const n = E.length; const m = H.length;
  type Op = { cost: number; prev?: [number, number]; kind?: 'match' | 'merge' | 'sub' | 'omit' | 'ins' | 'rep' | 'fill'; k?: number };
  const INF = 1e9;
  const dp: Op[][] = Array.from({ length: n + 1 }, () => Array.from({ length: m + 1 }, () => ({ cost: INF })));
  dp[0][0] = { cost: 0 };
  const ownWords = new Set(E);
  const matches = (h: string, e: string) => {
    if (exact) return h === e;
    if (soundsSame(h, e, lang)) return true;
    if (lexicon.has(h) && !ownWords.has(h)) return false; // otra palabra conocida: sustitución
    return tokenMatches(h, e, lang);
  };
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const cur = dp[i][j].cost;
      if (cur >= INF) continue;
      const relax = (ni: number, nj: number, c: number, kind: Op['kind'], k?: number) => {
        if (cur + c < dp[ni][nj].cost) dp[ni][nj] = { cost: cur + c, prev: [i, j], kind, k };
      };
      if (i < n && j < m) {
        if (matches(H[j], E[i])) relax(i + 1, j + 1, 0, 'match');
        else relax(i + 1, j + 1, 1, 'sub');
        if (!exact) {
          for (let k = 2; k <= 4 && j + k <= m; k++) {
            const joined = H.slice(j, j + k).join('');
            if (matches(joined, E[i])) relax(i + 1, j + k, 0.05, 'merge', k);
          }
        }
      }
      if (i < n) relax(i + 1, j, 1, 'omit');
      if (j < m) {
        const h = H[j];
        const isRep = !exact && ((i > 0 && matches(h, E[i - 1])) || (i < n && E[i].startsWith(h) && h.length < E[i].length));
        if (fillers.has(h) && !exact) relax(i, j + 1, 0, 'fill');
        else relax(i, j + 1, isRep ? 0.1 : 1, isRep ? 'rep' : 'ins');
      }
    }
  }
  const out: Alignment = { omitted: [], substituted: [], inserted: [], repeated: [], matchedCount: 0 };
  let i = n; let j = m;
  while (i > 0 || j > 0) {
    const op = dp[i][j];
    if (!op.prev) break;
    const [pi, pj] = op.prev;
    switch (op.kind) {
      case 'match': case 'merge': out.matchedCount++; break;
      case 'sub': out.substituted.unshift({ expected: E[pi], heard: H[pj] }); break;
      case 'omit': out.omitted.unshift(E[pi]); break;
      case 'ins': out.inserted.unshift(H[pj]); break;
      case 'rep': out.repeated.unshift(H[pj]); break;
      default: break;
    }
    i = pi; j = pj;
  }
  return out;
}

function evalPhrase(exp: Extract<Expected, { kind: 'phrase' }>, alts: Alternative[], input: EvalInput, ctx: EvalContext): EvalResult {
  const heard = alts[0].text;
  const E = exp.words.map(basicNormalize);
  const tokens = stripLeadIns(tokenize(heard), ctx.lang);
  const base = { heard, compared: tokens.join(' '), providerConfidence: alts[0].confidence };
  const exact = input.source === 'typed';
  const al = alignPhrase(E, tokens, ctx.lang, exact, ctx.lexicon);
  const phrase = { omitted: al.omitted, substituted: al.substituted, inserted: al.inserted, repeated: al.repeated };
  const sim = al.matchedCount / E.length;
  const negations = new Set(NEGATIONS[ctx.lang]);
  const expectedHasNeg = E.some((w) => negations.has(w));
  const insertedNeg = al.inserted.some((t) => negations.has(t)) || al.substituted.some((s) => negations.has(s.heard) && !negations.has(s.expected));
  if (insertedNeg && !expectedHasNeg) return result({ ...base, verdict: 'incorrect', reason: 'negacion-agregada', phrase, similarity: sim });

  const allowance = exact ? 0 : E.length >= 4 ? 1 : 0;
  // Un artículo átono omitido en frases de 3+ palabras se tolera (los ASR suelen perderlos) y se informa.
  const articleOnly = !exact && E.length >= 3 && al.omitted.length === 1 && ARTICLES[ctx.lang].includes(al.omitted[0]);
  if ((al.omitted.length === 0 || articleOnly) && al.substituted.length === 0 && al.inserted.length <= allowance) {
    return result({ ...base, verdict: 'correct', reason: exact ? 'escrito-exacto' : articleOnly ? 'frase-ok-articulo-omitido' : al.repeated.length ? 'frase-con-repeticiones' : 'frase-ok', phrase, similarity: sim, alternativeIndex: 0 });
  }
  if (exact) return result({ ...base, verdict: 'incorrect', reason: 'escrito-distinto', phrase, similarity: sim });

  // Alternativas secundarias: solo exactas.
  for (let i = 1; i < alts.length; i++) {
    const t = stripLeadIns(tokenize(alts[i].text), ctx.lang);
    if (t.join(' ') === E.join(' ')) return result({ ...base, verdict: 'correct', reason: 'alternativa-exacta', phrase, similarity: 1, alternativeIndex: i });
  }
  // Leyó el comienzo y se cortó (o hizo una pausa larga): se sigue escuchando.
  const onlyTailMissing = al.substituted.length === 0 && al.inserted.length === 0 && al.omitted.length > 0 && al.matchedCount > 0
    && E.slice(E.length - al.omitted.length).join(' ') === al.omitted.join(' ');
  if (onlyTailMissing) return result({ ...base, verdict: 'unclear', reason: 'posible-corte-final', phrase, similarity: sim });
  const knownWords = tokens.filter((t) => ctx.lexicon.has(t) || E.includes(t)).length;
  if (sim < 0.34 && knownWords === 0) return result({ ...base, verdict: 'unclear', reason: 'no-entendido', phrase, similarity: sim });
  return result({ ...base, verdict: 'incorrect', reason: 'frase-con-errores', phrase, similarity: sim });
}

// ───────────────────────────── Números ─────────────────────────────

function numberCandidate(text: string, lang: Lang) {
  const tokens = stripLeadIns(tokenize(text), lang, { carriers: MATH_CARRIERS[lang] });
  return { tokens, nums: extractNumbers(tokens, lang) };
}

function evalNumber(exp: Extract<Expected, { kind: 'number' }>, alts: Alternative[], input: EvalInput, ctx: EvalContext): EvalResult {
  const heard = alts[0].text;
  const lang = ctx.lang;
  const p = numberCandidate(heard, lang);
  const base = { heard, compared: p.tokens.join(' '), providerConfidence: alts[0].confidence };
  if (isDontKnow(basicNormalize(heard), lang)) return result({ ...base, verdict: 'incorrect', reason: 'no-se' });

  if (input.source === 'typed') {
    const v = parseWholeNumber(p.tokens, lang);
    if (v === null) return result({ ...base, verdict: 'unclear', reason: 'no-es-numero' });
    return result({ ...base, verdict: v === exp.value ? 'correct' : 'incorrect', reason: v === exp.value ? 'escrito-exacto' : 'otro-numero', number: v });
  }

  const negations = new Set(NEGATIONS[lang]);
  const ops = new Set(OPERATOR_WORDS[lang]);
  if (p.nums.length > 0) {
    // Autocorrección: «cuatro, no, cinco» → vale el último número. Si después de la última negación no hay número, no se entiende.
    const lastNeg = p.tokens.reduce((acc, t, i) => (negations.has(t) ? i : acc), -1);
    const last = p.nums[p.nums.length - 1];
    if (lastNeg >= 0 && last.start < lastNeg) return result({ ...base, verdict: 'unclear', reason: 'negacion' });
    const hasOps = p.tokens.some((t) => ops.has(t));
    if (hasOps && exp.operands && exp.operands.length > 0) {
      const values = p.nums.map((n) => n.value);
      const ops2 = exp.operands;
      if (values.length === ops2.length && values.every((v, i) => v === ops2[i])) {
        return result({ ...base, verdict: 'unclear', reason: 'repite-la-cuenta' });
      }
    }
    const v = last.value;
    return result({ ...base, verdict: v === exp.value ? 'correct' : 'incorrect', reason: v === exp.value ? 'numero-exacto' : 'otro-numero', number: v, alternativeIndex: 0 });
  }

  // La principal no tiene número: alternativas exactas, sin contradicciones.
  const altValues: number[] = [];
  for (let i = 1; i < alts.length; i++) {
    const v = parseWholeNumber(numberCandidate(alts[i].text, lang).tokens, lang);
    if (v !== null) altValues.push(v);
  }
  if (altValues.length > 0) {
    if (altValues.every((v) => v === exp.value)) return result({ ...base, verdict: 'correct', reason: 'alternativa-exacta', number: exp.value });
    return result({ ...base, verdict: 'unclear', reason: 'alternativas-contradictorias' });
  }

  // Parecido con el NOMBRE del resultado, solo si no se parece igual o más a otro número.
  const cand = p.tokens.join(' ');
  if (!cand) return result({ ...base, verdict: 'unclear', reason: 'no-entendido' });
  const maxN = Math.min(999, Math.max(100, exp.value + 20));
  let best = { v: -1, sim: 0 }; let second = 0;
  for (let v = 0; v <= maxN; v++) {
    const s = similarity(cand, numberToWords(v, lang));
    if (s > best.sim) { second = best.sim; best = { v, sim: s }; } else if (s > second) second = s;
  }
  if (best.sim >= SPOKEN_THRESHOLD && best.sim > second) {
    if (best.v === exp.value) return result({ ...base, verdict: 'correct', reason: 'nombre-parecido', similarity: best.sim, number: best.v });
    return result({ ...base, verdict: 'incorrect', reason: 'parecido-a-otro-numero', similarity: best.sim, number: best.v });
  }
  return result({ ...base, verdict: 'unclear', reason: 'no-entendido', similarity: best.sim });
}

/** Verdictos que NO cuentan como intento de aprendizaje. */
export function isLearningAttempt(v: EvalResult['verdict']): boolean {
  return v === 'correct' || v === 'incorrect';
}
