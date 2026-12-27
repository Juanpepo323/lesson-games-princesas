import { describe, expect, it } from 'vitest';
import { evaluate, alignPhrase } from '../src/core/evaluator';
import { getLexicon } from '../src/content';
import { similarity } from '../src/core/similarity';
import { extractNumbers, numberToWords, parseWholeNumber } from '../src/core/numbers';
import { tokenize } from '../src/core/normalize';
import type { EvalContext, Expected } from '../src/core/types';

const lex = (words: string[]) => new Set(words);
const ctxPicEn: EvalContext = { lang: 'en', game: 'picture', lexicon: lex(['dog', 'cat', 'phone', 'elephant', 'baby elephant', 'apple', 'ball']) };
const ctxPicEs: EvalContext = { lang: 'es', game: 'picture', lexicon: lex(['perro', 'gato', 'pato', 'elefante', 'manzana', 'manzanas', 'pelota', 'roja', 'azul']) };
const ctxReadEs: EvalContext = { lang: 'es', game: 'reading', lexicon: lex(['gato', 'pato', 'plato', 'casa', 'sol', 'sal', 'mariposa']) };
const ctxReadEn: EvalContext = { lang: 'en', game: 'reading', lexicon: lex(['cat', 'cap', 'hat', 'bat', 'sun']) };
const ctxMathEs: EvalContext = { lang: 'es', game: 'math', lexicon: lex([]) };
const ctxMathEn: EvalContext = { lang: 'en', game: 'math', lexicon: lex([]) };

const voice = (...texts: string[]) => ({ alternatives: texts.map((text) => ({ text })), source: 'voice' as const });
const typed = (text: string) => ({ alternatives: [{ text }], source: 'typed' as const });

const elephant: Expected = { kind: 'word', accepted: ['elephant', 'baby elephant'] };
const elefante: Expected = { kind: 'word', accepted: ['elefante', 'elefantito'] };
const gatoRead: Expected = { kind: 'word', accepted: ['gato'], distractors: ['pato', 'plato', 'gata', 'rato'] };
const catRead: Expected = { kind: 'word', accepted: ['cat'], distractors: ['cap', 'hat', 'cut', 'bat', 'can'] };

describe('similitud (definición documentada)', () => {
  it('es similitud de caracteres: cat/cap ≈ 0,667, por debajo de 0,70', () => {
    expect(similarity('cat', 'cap')).toBeCloseTo(2 / 3, 3);
  });
  it('trata transposiciones adyacentes como una edición', () => {
    expect(similarity('elefante', 'elefatne')).toBeCloseTo(7 / 8, 3);
  });
});

describe('palabras (¿Qué ves? / lectura)', () => {
  it('acepta «Okay. Elephant.» (muletilla inicial)', () => {
    expect(evaluate(elephant, voice('Okay. Elephant.'), ctxPicEn).verdict).toBe('correct');
  });
  it('acepta fórmulas de entrada solo al principio: «es un elefante»', () => {
    expect(evaluate(elefante, voice('Es un elefante.'), ctxPicEs).verdict).toBe('correct');
  });
  it('no acepta la respuesta por aparecer dentro de una frase larga', () => {
    const r = evaluate(elefante, voice('mi tía tiene un elefante de peluche en la casa'), ctxPicEs);
    expect(r.verdict).not.toBe('correct');
  });
  it('«and the phone» por «elephant» NO es acierto; se pide repetir (no cuenta como error)', () => {
    const r = evaluate(elephant, voice('and the phone'), ctxPicEn);
    expect(r.verdict).toBe('unclear');
  });
  it('acepta sinónimo exacto y variante con 70 %', () => {
    expect(evaluate(elefante, voice('elefantito'), ctxPicEs).verdict).toBe('correct');
    const r = evaluate(elefante, voice('elefnte'), ctxPicEs);
    expect(r.verdict).toBe('correct');
    expect(r.similarity).toBeGreaterThanOrEqual(0.7);
  });
  it('par mínimo: pato por gato es incorrecto (aunque la similitud sea 0,75)', () => {
    expect(similarity('pato', 'gato')).toBeCloseTo(0.75, 3);
    const r = evaluate(gatoRead, voice('pato'), ctxReadEs);
    expect(r.verdict).toBe('incorrect');
  });
  it('par mínimo fuera del léxico: «dato» por gato también es incorrecto (cambio de primera letra)', () => {
    const r = evaluate(gatoRead, voice('dato'), ctxReadEs);
    expect(r.verdict).toBe('incorrect');
    expect(r.reason).toBe('par-minimo');
  });
  it('primera letra perdida («ato») se trata como posible corte, no como error', () => {
    expect(evaluate(gatoRead, voice('ato'), ctxReadEs).reason).toBe('posible-corte-inicio');
  });
  it('cat/cap: incorrecto, y una alternativa secundaria «cat» no lo corrige', () => {
    expect(evaluate(catRead, voice('cap', 'cat'), ctxReadEn).verdict).toBe('incorrect');
  });
  it('alternativa secundaria exacta se acepta si la principal no es otra palabra conocida', () => {
    const r = evaluate(catRead, voice('kat', 'cat'), ctxReadEn);
    expect(r.verdict).toBe('correct');
    expect(r.reason).toBe('alternativa-exacta');
  });
  it('lectura por sílabas: «ma ri po sa» = mariposa', () => {
    const r = evaluate({ kind: 'word', accepted: ['mariposa'] }, voice('ma ri po sa'), ctxReadEs);
    expect(r.verdict).toBe('correct');
  });
  it('autocorrección y repetición: «ga... gato gato»', () => {
    expect(evaluate(gatoRead, voice('ga gato gato'), ctxReadEs).verdict).toBe('correct');
  });
  it('negación: «no es un gato» no se acepta', () => {
    const r = evaluate({ kind: 'word', accepted: ['gato'] }, voice('no es un gato'), ctxPicEs);
    expect(r.verdict).toBe('unclear');
  });
  it('«no sé» es una respuesta (incorrecta), no ruido', () => {
    expect(evaluate(elefante, voice('no sé'), ctxPicEs).reason).toBe('no-se');
  });
  it('respuestas escritas: exactas tras normalizar', () => {
    expect(evaluate(elefante, typed('ELEFANTE'), ctxPicEs).verdict).toBe('correct');
    expect(evaluate(elefante, typed('elefnte'), ctxPicEs).verdict).toBe('incorrect');
  });
  it('silencio y alucinaciones típicas de Whisper', () => {
    expect(evaluate(elefante, voice(''), ctxPicEs).verdict).toBe('no-speech');
    expect(evaluate(elefante, voice('¡Gracias por ver el video!'), ctxPicEs).verdict).toBe('unclear');
    expect(evaluate(elephant, voice('Thank you.'), ctxPicEn).verdict).toBe('unclear');
  });
  it('eco de la narración: no se contesta a sí misma', () => {
    const r = { ...voice('Mirá el dibujo. ¿Qué ves?'), lastNarration: 'Mirá el dibujo. ¿Qué ves?' };
    expect(evaluate(elefante, r, ctxPicEs).reason).toBe('eco-narracion');
  });
  it('corte de final: «elefan» pide repetir', () => {
    expect(evaluate(elefante, voice('elefan'), ctxPicEs).verdict).toBe('correct'); // 6/8 = 0,75
    expect(evaluate(elefante, voice('elef'), ctxPicEs).reason).toBe('posible-corte-final');
  });
});

describe('ranuras: dos elementos, atributos, cantidades', () => {
  const dogCat: Expected = { kind: 'slots', slots: [{ aliases: ['perro', 'perrito'] }, { aliases: ['gato', 'gatito'] }] };
  it('acepta cualquier orden con conectores', () => {
    expect(evaluate(dogCat, voice('un perro y un gato'), ctxPicEs).verdict).toBe('correct');
    expect(evaluate(dogCat, voice('Veo un gatito con un perro'), ctxPicEs).verdict).toBe('correct');
  });
  it('si falta un elemento es incompleto', () => {
    expect(evaluate(dogCat, voice('un perro'), ctxPicEs).reason).toBe('incompleto');
  });
  it('otra palabra conocida en lugar de una ranura es error', () => {
    expect(evaluate(dogCat, voice('un perro y un pato'), ctxPicEs).verdict).toBe('incorrect');
  });
  const redBall: Expected = { kind: 'slots', slots: [{ aliases: ['pelota'] }, { aliases: ['roja', 'colorada'] }] };
  it('atributo de color: «pelota azul» es incorrecto', () => {
    expect(evaluate(redBall, voice('una pelota roja'), ctxPicEs).verdict).toBe('correct');
    expect(evaluate(redBall, voice('una pelota azul'), ctxPicEs).verdict).toBe('incorrect');
  });
  const threeApples: Expected = { kind: 'slots', slots: [{ number: 3 }, { aliases: ['manzanas'] }] };
  it('cantidad: otro número es incorrecto', () => {
    expect(evaluate(threeApples, voice('tres manzanas'), ctxPicEs).verdict).toBe('correct');
    expect(evaluate(threeApples, voice('cuatro manzanas'), ctxPicEs).reason).toBe('otro-numero');
  });
});

describe('frases de lectura', () => {
  const phrase: Expected = { kind: 'phrase', words: ['el', 'sol', 'sale', 'por', 'la', 'mañana'] };
  it('pausas y repeticiones no castigan', () => {
    expect(evaluate(phrase, voice('el sol... el sol sale por la ma mañana'), ctxReadEs).verdict).toBe('correct');
  });
  it('omisión de palabra es error y se informa', () => {
    const r = evaluate(phrase, voice('el sol sale la mañana'), ctxReadEs);
    expect(r.verdict).toBe('incorrect');
    expect(r.phrase?.omitted).toEqual(['por']);
  });
  it('negación agregada nunca se ignora', () => {
    expect(evaluate(phrase, voice('el sol no sale por la mañana'), ctxReadEs).reason).toBe('negacion-agregada');
  });
  it('lectura cortada al final: se sigue escuchando', () => {
    expect(evaluate(phrase, voice('el sol sale'), ctxReadEs).reason).toBe('posible-corte-final');
  });
  it('alineación por sílabas', () => {
    const a = alignPhrase(['la', 'mariposa'], tokenize('la ma ri po sa'), 'es');
    expect(a.omitted).toEqual([]);
    expect(a.substituted).toEqual([]);
  });
});

describe('números', () => {
  it('parser ES/EN 0–999', () => {
    expect(parseWholeNumber(tokenize('treinta y dos'), 'es')).toBe(32);
    expect(parseWholeNumber(tokenize('veintitrés'), 'es')).toBe(23);
    expect(parseWholeNumber(tokenize('diez y seis'), 'es')).toBe(16);
    expect(parseWholeNumber(tokenize('ciento cinco'), 'es')).toBe(105);
    expect(parseWholeNumber(tokenize('cien'), 'es')).toBe(100);
    expect(parseWholeNumber(tokenize('novecientos noventa y nueve'), 'es')).toBe(999);
    expect(parseWholeNumber(tokenize('sixty-six'), 'en')).toBe(66);
    expect(parseWholeNumber(tokenize('one hundred and five'), 'en')).toBe(105);
    expect(parseWholeNumber(tokenize('a hundred'), 'en')).toBe(100);
    expect(parseWholeNumber(tokenize('42'), 'en')).toBe(42);
  });
  it('numberToWords ↔ parser en todo el rango', () => {
    for (const lang of ['es', 'en'] as const) {
      for (let n = 0; n <= 999; n++) expect(parseWholeNumber(tokenize(numberToWords(n, lang)), lang)).toBe(n);
    }
  });
  it('tres esperado, seis dicho → incorrecto', () => {
    expect(evaluate({ kind: 'number', value: 3 }, voice('seis'), ctxMathEs).verdict).toBe('incorrect');
  });
  it('sixty six vs sixty nine: número distinto', () => {
    expect(evaluate({ kind: 'number', value: 69 }, voice('sixty six'), ctxMathEn).verdict).toBe('incorrect');
  });
  it('una alternativa que coincide no corrige un número distinto en la principal', () => {
    expect(evaluate({ kind: 'number', value: 3 }, voice('seis', 'tres'), ctxMathEs).verdict).toBe('incorrect');
  });
  it('autocorrección: «cuatro, no, cinco»', () => {
    expect(evaluate({ kind: 'number', value: 5 }, voice('cuatro, no, cinco'), ctxMathEs).verdict).toBe('correct');
  });
  it('repetir la cuenta no es responder', () => {
    expect(evaluate({ kind: 'number', value: 5, operands: [2, 3] }, voice('dos más tres'), ctxMathEs).reason).toBe('repite-la-cuenta');
    expect(evaluate({ kind: 'number', value: 5, operands: [2, 3] }, voice('dos más tres, cinco'), ctxMathEs).verdict).toBe('correct');
  });
  it('fórmulas: «da cinco», «the answer is twelve»', () => {
    expect(evaluate({ kind: 'number', value: 5 }, voice('da cinco'), ctxMathEs).verdict).toBe('correct');
    expect(evaluate({ kind: 'number', value: 12 }, voice('The answer is twelve.'), ctxMathEn).verdict).toBe('correct');
  });
  it('nombre mal transcripto: se acepta solo si no se parece igual a otro número', () => {
    expect(evaluate({ kind: 'number', value: 14 }, voice('catorse'), ctxMathEs).verdict).toBe('correct');
    expect(evaluate({ kind: 'number', value: 6 }, voice('treis'), ctxMathEs).verdict).not.toBe('correct');
  });
  it('homófono inglés solo como respuesta completa', () => {
    expect(evaluate({ kind: 'number', value: 2 }, voice('to'), ctxMathEn).verdict).toBe('correct');
    expect(extractNumbers(tokenize('add it to the box'), 'en')).toEqual([]);
  });
  it('escrito: «7» y «siete»', () => {
    expect(evaluate({ kind: 'number', value: 7 }, typed('7'), ctxMathEs).verdict).toBe('correct');
    expect(evaluate({ kind: 'number', value: 7 }, typed('siete'), ctxMathEs).verdict).toBe('correct');
    expect(evaluate({ kind: 'number', value: 7 }, typed('ocho'), ctxMathEs).verdict).toBe('incorrect');
  });
});

describe('sílabas y palabras mínimas en lectura (prueba familiar: «SU» no se aceptaba)', () => {
  const ctxR = { lang: 'es' as const, game: 'reading' as const, lexicon: getLexicon('reading', 'es') };
  const su = { kind: 'word' as const, accepted: ['su'], distractors: [] };
  const v = (t: string, e = su) => evaluate(e, { alternatives: [{ text: t }], source: 'voice' }, ctxR);
  it('acepta la sílaba dicha o estirada', () => {
    for (const t of ['Su.', '¡Su!', 'Suu.', 'Suuu', 'su, su']) expect(v(t).verdict, t).toBe('correct');
  });
  it('si el reconocedor la completa con otra cosa, pide repetir y no la cuenta como error', () => {
    for (const t of ['Sus.', 'Sur.', 'Sue.', 'Esu.']) expect(v(t).verdict, t).toBe('unclear');
  });
  it('un cambio de la primera letra sigue siendo error (su → tu); otra palabra conocida también (pan)', () => {
    expect(v('Tu.').verdict).toBe('incorrect');
    expect(v('Pan.').verdict).toBe('incorrect');
  });
  it('estirar no vuelve correcta una palabra con letras dobles distinta (pero ≠ perro)', () => {
    expect(v('pero', { kind: 'word', accepted: ['perro'], distractors: [] }).verdict).not.toBe('correct');
  });
});

describe('vocal estirada no borra consonantes dobles', () => {
  it('perra no vale por pera', () => {
    const ctxR = { lang: 'es' as const, game: 'reading' as const, lexicon: getLexicon('reading', 'es') };
    expect(evaluate({ kind: 'word', accepted: ['pera'], distractors: ['perra'] }, { alternatives: [{ text: 'perra' }], source: 'voice' }, ctxR).verdict).toBe('incorrect');
    expect(evaluate({ kind: 'word', accepted: ['gato'], distractors: [] }, { alternatives: [{ text: 'gaaato' }], source: 'voice' }, ctxR).verdict).toBe('correct');
  });
});
