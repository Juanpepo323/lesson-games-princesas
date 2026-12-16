import { describe, expect, it } from 'vitest';
import { syllabifyEs } from '../src/content/syllables';

describe('sílabas (pista visual)', () => {
  it.each([
    ['casa', 'ca-sa'], ['mariposa', 'ma-ri-po-sa'], ['plato', 'pla-to'], ['perro', 'pe-rro'], ['gallina', 'ga-lli-na'],
    ['chocolate', 'cho-co-la-te'], ['elefante', 'e-le-fan-te'], ['ventana', 'ven-ta-na'], ['cuatro', 'cua-tro'],
    ['queso', 'que-so'], ['instrumento', 'ins-tru-men-to'], ['leon', 'le-on'], ['tren', 'tren'], ['flor', 'flor'],
  ])('%s → %s', (w, exp) => {
    expect(syllabifyEs(w).join('-')).toBe(exp);
  });
});
