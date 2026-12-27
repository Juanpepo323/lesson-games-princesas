import { describe, expect, it } from 'vitest';
import { GAMES, LANGS, STAGES, getItems, getLexicon, getStageItems } from '../src/content';
import type { Item } from '../src/content';
import { evaluate } from '../src/core/evaluator';
import { basicNormalize, tokenize } from '../src/core/normalize';
import { extractNumbers, numberToWords } from '../src/core/numbers';
import { phoneticKey } from '../src/core/phonetic';
import type { Lang } from '../src/core/normalize';

function canonicalAnswer(item: Item): string {
  const e = item.expected;
  switch (e.kind) {
    case 'word': return e.accepted[0];
    case 'phrase': return e.words.join(' ');
    case 'number': return numberToWords(e.value, item.lang);
    case 'slots': return e.slots.map((s) => ('number' in s ? numberToWords(s.number, item.lang) : s.aliases[0])).join(item.lang === 'es' ? ' y ' : ' and ');
  }
}

function ctx(item: Item) {
  return { lang: item.lang, game: item.game, lexicon: getLexicon(item.game, item.lang) };
}

describe('alcance del contenido', () => {
  for (const game of GAMES) {
    it(`${game}: 8 etapas con prerrequisitos válidos`, () => {
      expect(STAGES[game]).toHaveLength(8);
      for (const s of STAGES[game]) for (const p of s.prerequisites) expect(p).toBeLessThan(s.stage);
    });
    for (const lang of LANGS) {
      it(`${game}/${lang}: 20 ítems distintos por etapa`, () => {
        for (let stage = 1; stage <= 8; stage++) {
          const items = getStageItems(game, lang, stage);
          expect(items, `etapa ${stage}`).toHaveLength(20);
          expect(new Set(items.map((i) => i.id)).size).toBe(20);
          expect(new Set(items.map((i) => JSON.stringify(i.display) + canonicalAnswer(i))).size).toBe(20);
        }
      });
    }
  }
});

describe('cada ítem se valida con su respuesta (hablada y escrita)', () => {
  for (const game of GAMES) for (const lang of LANGS) {
    it(`${game}/${lang}`, () => {
      for (const item of getItems(game, lang)) {
        const answer = canonicalAnswer(item);
        const v = evaluate(item.expected, { alternatives: [{ text: answer }], source: 'voice' }, ctx(item));
        expect(v.verdict, `${item.id} voz «${answer}» → ${v.reason}`).toBe('correct');
        const t = evaluate(item.expected, { alternatives: [{ text: answer }], source: 'typed' }, ctx(item));
        expect(t.verdict, `${item.id} escrito «${answer}» → ${t.reason}`).toBe('correct');
      }
    });
  }
});

describe('falsas aceptaciones dentro del banco: la respuesta de otro ítem no es correcta', () => {
  for (const game of GAMES) for (const lang of LANGS) {
    it(`${game}/${lang}`, () => {
      let checked = 0; const falseAccepts: string[] = [];
      for (let stage = 1; stage <= 8; stage++) {
        const items = getStageItems(game, lang, stage);
        for (const item of items) {
          for (const other of items) {
            if (other === item) continue;
            const ans = canonicalAnswer(other);
            if (basicNormalize(ans) === basicNormalize(canonicalAnswer(item))) continue;
            if (item.expected.kind === 'word' && item.expected.accepted.map(basicNormalize).includes(basicNormalize(ans))) continue;
            if (item.expected.kind === 'number' && other.expected.kind === 'number' && other.expected.value === item.expected.value) continue;
            if (item.expected.kind === 'slots' && other.expected.kind === 'slots' && sameSlots(item, other)) continue;
            checked++;
            const r = evaluate(item.expected, { alternatives: [{ text: ans }], source: 'voice' }, ctx(item));
            if (r.verdict === 'correct') falseAccepts.push(`${item.id} aceptó «${ans}» (${r.reason})`);
          }
        }
      }
      expect(checked).toBeGreaterThan(1000);
      expect(falseAccepts).toEqual([]);
    });
  }
});

function sameSlots(a: Item, b: Item): boolean {
  // Ítems de color/acción pueden compartir respuesta (dos corazones del mismo color no existen, pero sí objeto y color en otro orden).
  return canonicalAnswer(a) === canonicalAnswer(b);
}

describe('la narración nunca dice la respuesta', () => {
  for (const game of GAMES) for (const lang of LANGS) {
    it(`${game}/${lang}`, () => {
      for (const item of getItems(game, lang)) {
        const narr = tokenize(item.narration);
        const e = item.expected;
        if (e.kind === 'number') {
          expect(extractNumbers(narr, lang as Lang).map((n) => n.value), item.id).not.toContain(e.value);
        } else if (e.kind === 'word') {
          for (const a of e.accepted) expect(` ${narr.join(' ')} `.includes(` ${basicNormalize(a)} `), `${item.id}: «${a}»`).toBe(false);
        } else if (e.kind === 'phrase') {
          expect(narr.join(' ').includes(e.words.join(' ')), item.id).toBe(false);
        } else {
          for (const s of e.slots) if ('aliases' in s) for (const a of s.aliases) expect(` ${narr.join(' ')} `.includes(` ${basicNormalize(a)} `), `${item.id}: «${a}»`).toBe(false);
        }
        for (const h of item.hints) {
          if (e.kind === 'word') for (const a of e.accepted) {
            if (basicNormalize(a).length > 2) expect(basicNormalize(h).split(' ').includes(basicNormalize(a)), `${item.id} pista «${h}»`).toBe(false);
          }
        }
      }
    });
  }
});

describe('matemática: restricciones y apoyo visual fiel', () => {
  for (const lang of LANGS) {
    it(lang, () => {
      for (const item of getItems('math', lang)) {
        const e = item.expected;
        if (e.kind !== 'number' || item.display.type !== 'math') throw new Error('tipo');
        expect(e.value, item.id).toBeGreaterThanOrEqual(1);
        expect(e.value, item.id).toBeLessThanOrEqual(99);
        expect(e.operands ?? [], item.id).not.toContain(e.value);
        for (const o of e.operands ?? []) expect(o).toBeGreaterThanOrEqual(0);
        const v = item.display.visual;
        if (!v) continue;
        switch (v.type) {
          case 'count': expect(v.n).toBe(e.value); break;
          case 'add': expect(v.a + v.b).toBe(e.value); break;
          case 'sub': expect(v.a - v.b).toBe(e.value); expect(v.b).toBeLessThan(v.a); break;
          case 'base10': expect(v.op === '+' ? v.a + v.b : v.a - v.b).toBe(e.value); break;
          case 'groups': expect(v.groups * v.per).toBe(e.value); break;
          case 'share': expect(v.total % v.groups).toBe(0); expect(v.total / v.groups).toBe(e.value); break;
          case 'steps': break;
        }
        // La expresión mostrada da el resultado esperado.
        const expr = item.display.expression.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
        if (expr !== '?') expect(Function(`return (${expr})`)(), item.id).toBe(e.value);
      }
    });
  }
});

describe('pares mínimos de lectura', () => {
  for (const lang of LANGS) {
    it(`${lang}: ningún distractor suena igual que la respuesta`, () => {
      for (const item of getItems('reading', lang)) {
        if (item.expected.kind !== 'word') continue;
        const target = item.expected.accepted[0];
        for (const d of item.expected.distractors ?? []) {
          expect(phoneticKey(d, lang), `${item.id}: ${d}`).not.toBe(phoneticKey(target, lang));
          const r = evaluate(item.expected, { alternatives: [{ text: d }], source: 'voice' }, ctx(item));
          expect(r.verdict, `${item.id}: «${d}» → ${r.reason}`).not.toBe('correct');
        }
      }
    });
  }
  it('gato/cat siguen en el banco (imágenes y lectura) y sus pares mínimos se rechazan', () => {
    const gatoPic = getStageItems('picture', 'es', 1).find((i) => i.answerLabel === 'gato')!;
    const catPic = getStageItems('picture', 'en', 1).find((i) => i.answerLabel === 'cat')!;
    expect(gatoPic).toBeTruthy(); expect(catPic).toBeTruthy();
    for (const [item, bad] of [[gatoPic, 'pato'], [catPic, 'cap'], [catPic, 'hat'], [catPic, 'cut']] as const) {
      expect(evaluate(item.expected, { alternatives: [{ text: bad }], source: 'voice' }, ctx(item)).verdict).not.toBe('correct');
    }
    expect(evaluate(catPic.expected, { alternatives: [{ text: 'Cat.' }], source: 'voice' }, ctx(catPic)).verdict).toBe('correct');
    expect(evaluate(catPic.expected, { alternatives: [{ text: 'a kitty' }], source: 'voice' }, ctx(catPic)).verdict).toBe('correct');
  });
  it('homófonos de lectura: casa/caza, vaca/baca, sun/son se aceptan', () => {
    const find = (lang: Lang, w: string) => getItems('reading', lang).find((i) => i.expected.kind === 'word' && i.expected.accepted[0] === w)!;
    for (const [lang, w, heard] of [['es', 'casa', 'caza'], ['es', 'vaca', 'baca'], ['en', 'sun', 'son']] as const) {
      const item = find(lang, w);
      expect(evaluate(item.expected, { alternatives: [{ text: heard }], source: 'voice' }, ctx(item)).verdict, `${w}/${heard}`).toBe('correct');
    }
  });
});

describe('lectura, etapa 1: palabras cortas (sin sílabas sueltas)', () => {
  it('20 palabras por idioma, todas palabras reales de 3 a 4 letras, y la palabra leída se acepta', () => {
    for (const lang of ['es', 'en'] as const) {
      const items = getStageItems('reading', lang, 1);
      expect(items).toHaveLength(20);
      for (const it of items) {
        if (it.expected.kind !== 'word') throw new Error('esperaba palabra');
        const w = it.expected.accepted[0];
        expect(w.length, w).toBeGreaterThanOrEqual(3);
        expect(w.length, w).toBeLessThanOrEqual(4);
        expect(evaluate(it.expected, { alternatives: [{ text: `${it.example}.` }], source: 'voice' }, ctx(it)).verdict, w).toBe('correct');
      }
    }
  });
});
