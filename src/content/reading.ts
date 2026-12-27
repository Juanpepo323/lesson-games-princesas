/**
 * Juego 2 «Leé en voz alta»: 8 etapas × 20 ítems por idioma.
 * Mayúsculas al principio; minúsculas aparecen como habilidad propia (etapas 5, 7 y 8).
 * La narración NUNCA lee la palabra: el ejemplo de pronunciación es un botón voluntario que marca ayuda.
 */
import type { Lang } from '../core/normalize';
import { basicNormalize } from '../core/normalize';
import type { Item, StageDef } from './model';
import { syllabifyEs } from './syllables';

type CaseKind = 'upper' | 'lower' | 'sentence';
interface StageContent { kind: 'word' | 'phrase'; case: CaseKind; items: Record<Lang, string[]> }

const CONTENT: Record<number, StageContent> = {
  1: {
    kind: 'word', case: 'upper', items: {
      // Palabras muy cortas, comunes y concretas (no sílabas sueltas: el reconocedor las confunde).
      es: ['sol', 'pan', 'mar', 'luz', 'pez', 'oso', 'uva', 'ojo', 'pie', 'miel', 'mamá', 'papá', 'bebé', 'mapa', 'mono', 'puma', 'lupa', 'pala', 'auto', 'loro'],
      // Sin homófonos (bee/be, eye/I, nose/knows) para que una lectura correcta no se rechace.
      en: ['mom', 'dad', 'baby', 'boy', 'car', 'toy', 'ball', 'egg', 'cow', 'owl', 'sock', 'pie', 'zoo', 'duck', 'bird', 'hand', 'foot', 'door', 'lion', 'goat'],
    },
  },
  2: {
    kind: 'word', case: 'upper', items: {
      es: ['casa', 'mesa', 'gato', 'pato', 'luna', 'sopa', 'mano', 'pelo', 'dedo', 'taza', 'lobo', 'nene', 'palo', 'rana', 'vaca', 'foca', 'sapo', 'moto', 'cama', 'pera'],
      en: ['cat', 'dog', 'sun', 'hat', 'pig', 'bed', 'cup', 'bus', 'box', 'fox', 'hen', 'map', 'rug', 'pen', 'net', 'log', 'bat', 'fan', 'jam', 'bug'],
    },
  },
  3: {
    kind: 'word', case: 'upper', items: {
      es: ['mariposa', 'elefante', 'pelota', 'zapato', 'camisa', 'tomate', 'paloma', 'caballo', 'conejo', 'muñeca', 'ventana', 'gallina', 'cebolla', 'camión', 'sandía', 'paleta', 'banana', 'pirata', 'chocolate', 'teléfono'],
      en: ['elephant', 'butterfly', 'banana', 'tomato', 'pencil', 'rabbit', 'monkey', 'chicken', 'window', 'garden', 'dinosaur', 'pumpkin', 'teacher', 'birthday', 'rainbow', 'umbrella', 'kitchen', 'princess', 'castle', 'dragon'],
    },
  },
  4: {
    kind: 'word', case: 'upper', items: {
      es: ['plato', 'brazo', 'tren', 'flor', 'clavo', 'globo', 'primo', 'blusa', 'fruta', 'cruz', 'dragón', 'grillo', 'trigo', 'pluma', 'bruja', 'fresa', 'clase', 'grande', 'plaza', 'piedra'],
      en: ['frog', 'tree', 'star', 'flag', 'drum', 'snake', 'plant', 'crab', 'glass', 'bread', 'clock', 'spoon', 'train', 'slide', 'block', 'grass', 'swing', 'plum', 'smile', 'brush'],
    },
  },
  5: {
    kind: 'word', case: 'lower', items: {
      es: ['sol', 'mar', 'pan', 'luz', 'oso', 'uva', 'ojo', 'papá', 'mamá', 'nido', 'gato', 'perro', 'queso', 'silla', 'llave', 'rueda', 'nube', 'hoja', 'pato', 'dado'],
      en: ['sun', 'cat', 'dog', 'fish', 'ship', 'shop', 'chin', 'moon', 'book', 'cake', 'kite', 'bike', 'rose', 'boat', 'rain', 'seed', 'leaf', 'milk', 'nest', 'ring'],
    },
  },
  6: {
    kind: 'phrase', case: 'upper', items: {
      es: ['mi gato', 'la casa', 'un sol', 'mi mamá', 'el perro', 'la luna', 'una flor', 'mi oso', 'el tren', 'la mesa roja', 'un pato', 'mi papá', 'la nube', 'el mar azul', 'una pera', 'mi cama', 'el sapo verde', 'la rana', 'un globo', 'el pan'],
      en: ['my cat', 'a red hat', 'the sun', 'big dog', 'my mom', 'a blue cup', 'the moon', 'a pink pig', 'my dad', 'a fast car', 'the big bus', 'a hot day', 'my bed', 'a sad frog', 'the tall tree', 'a little fish', 'my toy', 'a green bug', 'the old book', 'a wet dog'],
    },
  },
  7: {
    kind: 'phrase', case: 'lower', items: {
      es: ['el gato es grande', 'mi perro corre', 'la luna sale', 'yo como pan', 'el sol es amarillo', 'la vaca da leche', 'mi mamá canta', 'el tren va rápido', 'la flor es roja', 'me gusta jugar', 'el pez nada', 'la nena salta', 'papá lee un libro', 'el oso come miel', 'la casa es azul', 'tengo un globo', 'mi abuela cocina', 'la rana salta', 'vamos a la plaza', 'el pato come pan'],
      en: ['the cat is big', 'i like cake', 'a bird can fly', 'we play ball', 'my dog runs', 'the sun is hot', 'i see a frog', 'the fish swims', 'mom has a hat', 'we read books', 'the cup is red', 'i can jump', 'the bus is yellow', 'dad likes milk', 'my bike is new', 'a cow says moo', 'i love my cat', 'the kite is high', 'we go home', 'the duck can swim'],
    },
  },
  8: {
    kind: 'phrase', case: 'sentence', items: {
      es: ['El sol sale por la mañana.', 'Mi gato duerme en la cama.', 'La mariposa vuela sobre las flores.', 'Los chicos juegan en la plaza.', 'Mañana vamos a visitar a la abuela.', 'El perro corre detrás de la pelota.', 'La luna brilla en el cielo.', 'Mi hermana lee un cuento largo.', 'El tren llega a la estación.', 'Las estrellas salen de noche.', 'La princesa vive en un castillo.', 'El pájaro canta en el árbol.', 'Hoy hace mucho frío afuera.', 'Me gusta comer frutillas con crema.', 'El caracol camina muy despacio.', 'La maestra escribe en el pizarrón.', 'Mi papá cocina fideos ricos.', 'El barco navega por el mar.', 'Los peces nadan en el río.', 'La nena dibuja una casa grande.'],
      en: ['The little bird sings in the tree.', 'My cat sleeps on the bed.', 'The sun comes up in the morning.', 'We play in the park after school.', 'The dog runs after the red ball.', 'The moon shines in the dark sky.', 'My sister reads a long story.', 'The train stops at the station.', 'Stars come out at night.', 'The princess lives in a castle.', 'It is very cold outside today.', 'I like to eat strawberries.', 'The snail moves very slowly.', 'The teacher writes on the board.', 'My dad cooks pasta for dinner.', 'The boat sails on the sea.', 'Fish swim in the river.', 'The girl draws a big house.', 'We visit grandma on Sunday.', 'The butterfly flies over the flowers.'],
    },
  },
};

/** Pares mínimos y confusiones de lectura frecuentes (nunca se aceptan). */
const MINIMAL_PAIRS: Record<Lang, Record<string, string[]>> = {
  es: {
    gato: ['pato', 'plato', 'rato', 'gata', 'dato', 'gallo', 'gajo'], pato: ['gato', 'plato', 'pata', 'palo', 'rato'], casa: ['taza', 'cama', 'masa', 'pasa', 'cosa'],
    mesa: ['misa', 'pesa', 'meta', 'masa'], luna: ['cuna', 'lana'], sopa: ['ropa', 'copa', 'sapo'], mano: ['mono', 'mago', 'malo'], pelo: ['palo', 'polo', 'velo'],
    dedo: ['dado', 'dedos'], taza: ['casa', 'tapa'], lobo: ['loro', 'bobo'], nene: ['nena', 'nieve'], palo: ['pelo', 'pato', 'pala'], rana: ['lana', 'ramo', 'rama'],
    vaca: ['vaso', 'saca'], foca: ['boca', 'roca', 'poca'], sapo: ['sopa', 'paso'], moto: ['foto', 'mota'], cama: ['casa', 'rama', 'dama'], pera: ['pena', 'peca', 'perra'],
    sol: ['sal', 'col'], mar: ['par', 'bar', 'mal'], pan: ['pon', 'pin', 'plan'], luz: ['cruz', 'tus'], oso: ['uso', 'ojo', 'osa'], uva: ['una', 'uña'], ojo: ['oso', 'rojo', 'hoja'],
    nido: ['nudo', 'nada'], perro: ['pero', 'cerro', 'pera'], dado: ['dedo', 'nado'], hoja: ['ojo', 'roja', 'hora'], nube: ['sube', 'nabo'],
    plato: ['pato', 'plata', 'gato'], tren: ['tres', 'ten'], flor: ['for', 'olor'], cruz: ['luz', 'cruce'], clavo: ['clava', 'lavo'],
    pez: ['pie', 'mes', 'vez'], pie: ['pez', 'pío'], miel: ['mil', 'mía'], mama: ['papa', 'cama', 'mapa'], papa: ['mama', 'pala', 'mapa'],
    mapa: ['papa', 'mama', 'nada'], mono: ['mano', 'moño', 'mozo'], puma: ['pluma', 'pura'], lupa: ['luna', 'lima', 'sopa'], pala: ['palo', 'bala', 'sala'],
    auto: ['alto', 'acto'], loro: ['lobo', 'oro', 'toro'],
  },
  en: {
    cat: ['cap', 'cut', 'hat', 'bat', 'can', 'cot', 'kit', 'car', 'cats'], dog: ['dig', 'dot', 'log', 'fog', 'duck'], sun: ['run', 'fun', 'bun', 'sum'], hat: ['cat', 'hot', 'hut', 'ham', 'had'],
    pig: ['big', 'peg', 'dig', 'pit'], bed: ['bad', 'red', 'bud', 'bet'], cup: ['cap', 'pup', 'cut'], bus: ['bass', 'buzz', 'boss'], box: ['fox', 'bucks', 'books'], fox: ['box', 'fax', 'socks'],
    hen: ['pen', 'ten', 'hand', 'when'], map: ['mop', 'cap', 'nap'], rug: ['bug', 'mug', 'rag'], pen: ['pin', 'pan', 'hen', 'ten'], net: ['nut', 'not', 'nest'], log: ['dog', 'leg', 'lock'],
    bat: ['cat', 'bad', 'but', 'pat', 'bet'], fan: ['van', 'fun', 'pan', 'fin'], jam: ['ham', 'gem'], bug: ['big', 'bag', 'rug', 'mug'],
    fish: ['dish', 'wish', 'fist'], ship: ['sheep', 'chip', 'shop'], shop: ['ship', 'chop'], chin: ['shin', 'chip'], moon: ['noon', 'moan'], book: ['look', 'cook'], cake: ['lake', 'make'], kite: ['bite', 'kit'],
    frog: ['fog', 'from'], tree: ['three', 'free'], star: ['stair', 'car'], flag: ['flak', 'bag'], drum: ['dumb', 'from'], crab: ['grab', 'cab'], plum: ['plump', 'bum'],
    mom: ['mop', 'map'], dad: ['bad', 'did', 'dead'], boy: ['toy', 'buy'], car: ['cat', 'far', 'jar'], toy: ['boy', 'tie'], egg: ['leg', 'bag'],
    cow: ['how', 'car'], owl: ['all', 'bowl'], sock: ['sack', 'rock'], duck: ['dock', 'luck'], bird: ['bed', 'bud'], hand: ['sand', 'band'],
    foot: ['food', 'boot'], door: ['floor', 'poor'], goat: ['coat', 'boat'], ball: ['bowl', 'bell', 'doll'],
  },
};

export const READING_STAGES: StageDef[] = [
  { game: 'reading', stage: 1, skill: 'palabras-cortas', title: { es: 'Palabras cortas', en: 'First words' }, description: 'Palabras muy cortas y fáciles, en mayúsculas.', prerequisites: [] },
  { game: 'reading', stage: 2, skill: 'palabras-simples', title: { es: 'Palabras simples', en: 'Simple words' }, description: 'Dos sílabas / CVC. Incluye GATO/CAT con pares mínimos.', prerequisites: [1] },
  { game: 'reading', stage: 3, skill: 'palabras-largas', title: { es: 'Palabras largas', en: 'Long words' }, description: 'Tres o más sílabas.', prerequisites: [2] },
  { game: 'reading', stage: 4, skill: 'grupos-consonanticos', title: { es: 'Grupos PL, TR, BR…', en: 'Blends' }, description: 'Grupos consonánticos.', prerequisites: [2] },
  { game: 'reading', stage: 5, skill: 'minusculas', title: { es: 'Minúsculas', en: 'Lowercase' }, description: 'Palabras en minúscula.', prerequisites: [3, 4] },
  { game: 'reading', stage: 6, skill: 'frases-cortas', title: { es: 'Frases cortas', en: 'Short phrases' }, description: 'Dos o tres palabras en mayúscula.', prerequisites: [3] },
  { game: 'reading', stage: 7, skill: 'frases-minuscula', title: { es: 'Frases', en: 'Phrases' }, description: 'Tres o cuatro palabras en minúscula.', prerequisites: [5, 6] },
  { game: 'reading', stage: 8, skill: 'oraciones', title: { es: 'Oraciones', en: 'Sentences' }, description: 'Oraciones de cinco a siete palabras.', prerequisites: [7] },
];

const NARRATION = {
  word: { es: 'Leé esta palabra en voz alta. No hay apuro.', en: 'Read this word out loud. Take your time.' },
  phrase: { es: 'Leé la frase en voz alta, despacito.', en: 'Read the sentence out loud, nice and slow.' },
};

function caseText(text: string, c: CaseKind): string {
  if (c === 'upper') return text.toUpperCase();
  if (c === 'lower') return text.toLowerCase();
  return text;
}

function wordHints(word: string, lang: Lang, c: CaseKind): string[] {
  if (lang === 'es') {
    const syl = syllabifyEs(word).map((s) => caseText(s, c));
    return syl.length > 1
      ? [`Separala en sílabas: ${syl.join(' · ')}`, 'Decí cada sílaba y después juntalas.']
      : ['Mirá cada letra y juntá los sonidos.', `Empieza con «${caseText(word[0], c)}».`];
  }
  return [`Sound it out: ${caseText(word, c).split('').join(' - ')}`, `It starts with «${caseText(word.slice(0, 2), c)}».`];
}

export function readingItems(lang: Lang): Item[] {
  const out: Item[] = [];
  for (const [stageStr, content] of Object.entries(CONTENT)) {
    const stage = Number(stageStr);
    content.items[lang].forEach((text, i) => {
      const shown = caseText(text, content.case);
      const norm = basicNormalize(text);
      const words = norm.split(' ');
      const base = {
        id: `reading-${lang}-${stage}-${i + 1}`, game: 'reading' as const, lang, stage,
        difficulty: (words.length <= 2 && norm.length <= 4 ? 1 : norm.length <= 8 ? 2 : 3) as 1 | 2 | 3,
        display: { type: 'text' as const, text: shown, case: content.case },
        answerLabel: shown,
        example: text,
      };
      if (content.kind === 'word') {
        out.push({
          ...base,
          narration: NARRATION.word[lang],
          expected: { kind: 'word', accepted: [norm], distractors: MINIMAL_PAIRS[lang][norm] ?? [] },
          hints: wordHints(norm, lang, content.case),
        });
      } else {
        out.push({
          ...base,
          narration: NARRATION.phrase[lang],
          expected: { kind: 'phrase', words },
          hints: lang === 'es'
            ? ['Leé palabra por palabra; podés hacer pausas.', `La primera palabra es «${caseText(text.split(' ')[0], content.case)}».`]
            : ['Read one word at a time; pauses are fine.', `The first word is «${caseText(text.split(' ')[0], content.case)}».`],
        });
      }
    });
  }
  return out;
}

export function readingLexicon(lang: Lang): string[] {
  const s = new Set<string>();
  for (const c of Object.values(CONTENT)) for (const t of c.items[lang]) basicNormalize(t).split(' ').forEach((w) => s.add(w));
  for (const list of Object.values(MINIMAL_PAIRS[lang])) list.forEach((w) => s.add(w));
  return [...s];
}
