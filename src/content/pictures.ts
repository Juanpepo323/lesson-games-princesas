/**
 * Juego 1 «¿Qué ves?»: 8 etapas × 20 ítems por idioma.
 * Las imágenes son emojis (como en la base). Los alias son respuestas válidas declaradas por idioma.
 * El gato/cat VUELVE al banco (etapa 1) con pruebas de regresión: no se esconde el problema.
 */
import type { Lang } from '../core/normalize';

import type { Item, StageDef } from './model';

type Cat = 'animal' | 'fruta' | 'comida' | 'casa' | 'juguete' | 'naturaleza' | 'transporte' | 'instrumento' | 'objeto' | 'lugar';
const CAT_HINT: Record<Cat, Record<Lang, string>> = {
  animal: { es: 'Es un animal.', en: 'It is an animal.' },
  fruta: { es: 'Es una fruta.', en: 'It is a fruit.' },
  comida: { es: 'Es algo para comer o tomar.', en: 'It is something to eat or drink.' },
  casa: { es: 'Lo encontrás en una casa.', en: 'You can find it in a house.' },
  juguete: { es: 'Sirve para jugar.', en: 'You play with it.' },
  naturaleza: { es: 'Está en la naturaleza o en el cielo.', en: 'It is in nature or in the sky.' },
  transporte: { es: 'Sirve para viajar.', en: 'You can travel in it.' },
  instrumento: { es: 'Hace música.', en: 'It makes music.' },
  objeto: { es: 'Es un objeto que se usa.', en: 'It is a thing people use.' },
  lugar: { es: 'Es un lugar o un edificio.', en: 'It is a place or a building.' },
};

/** [emoji, alias ES, alias EN, categoría]. El primer alias es el que se muestra al final. */
type Noun = [string, string[], string[], Cat];

const STAGE1: Noun[] = [
  ['🐶', ['perro', 'perrito', 'cachorro'], ['dog', 'puppy', 'doggy'], 'animal'],
  ['🐱', ['gato', 'gatito', 'gata', 'michi'], ['cat', 'kitty', 'kitten'], 'animal'],
  ['🐮', ['vaca', 'vaquita'], ['cow'], 'animal'],
  ['🐷', ['cerdo', 'chancho', 'cerdito', 'chanchito'], ['pig', 'piggy'], 'animal'],
  ['🐴', ['caballo', 'caballito'], ['horse', 'pony'], 'animal'],
  ['🐑', ['oveja', 'ovejita'], ['sheep', 'lamb'], 'animal'],
  ['🐔', ['gallina', 'gallinita'], ['chicken', 'hen'], 'animal'],
  ['🐟', ['pez', 'pescado', 'pececito'], ['fish'], 'animal'],
  ['🐻', ['oso', 'osito'], ['bear'], 'animal'],
  ['🐵', ['mono', 'monito'], ['monkey'], 'animal'],
  ['🦁', ['leon', 'leoncito'], ['lion'], 'animal'],
  ['🐘', ['elefante', 'elefantito'], ['elephant', 'baby elephant'], 'animal'],
  ['⚽', ['pelota', 'pelota de futbol'], ['ball', 'soccer ball', 'football'], 'juguete'],
  ['🏠', ['casa', 'casita'], ['house', 'home'], 'lugar'],
  ['🚗', ['auto', 'coche', 'carro', 'autito'], ['car'], 'transporte'],
  ['🌳', ['arbol', 'arbolito'], ['tree'], 'naturaleza'],
  ['☀️', ['sol'], ['sun'], 'naturaleza'],
  ['🌙', ['luna'], ['moon'], 'naturaleza'],
  ['⭐', ['estrella', 'estrellita'], ['star'], 'naturaleza'],
  ['🍎', ['manzana'], ['apple'], 'fruta'],
];

const STAGE2: Noun[] = [
  ['🍌', ['banana', 'platano'], ['banana'], 'fruta'],
  ['🍇', ['uvas', 'uva', 'racimo de uvas'], ['grapes', 'grape'], 'fruta'],
  ['🍓', ['frutilla', 'fresa'], ['strawberry'], 'fruta'],
  ['🍞', ['pan'], ['bread', 'loaf of bread'], 'comida'],
  ['🧀', ['queso'], ['cheese'], 'comida'],
  ['🥛', ['leche', 'vaso de leche'], ['milk', 'glass of milk'], 'comida'],
  ['🍰', ['torta', 'pastel', 'porcion de torta'], ['cake', 'piece of cake'], 'comida'],
  ['🍕', ['pizza', 'porcion de pizza'], ['pizza', 'slice of pizza'], 'comida'],
  ['🥚', ['huevo'], ['egg'], 'comida'],
  ['🍦', ['helado'], ['ice cream'], 'comida'],
  ['🛏️', ['cama'], ['bed'], 'casa'],
  ['🪑', ['silla'], ['chair'], 'casa'],
  ['🚪', ['puerta'], ['door'], 'casa'],
  ['🔑', ['llave'], ['key'], 'objeto'],
  ['📚', ['libros', 'libro'], ['books', 'book'], 'objeto'],
  ['✏️', ['lapiz'], ['pencil'], 'objeto'],
  ['🥄', ['cuchara', 'cucharita'], ['spoon'], 'casa'],
  ['🧸', ['osito', 'oso de peluche', 'peluche'], ['teddy bear', 'teddy'], 'juguete'],
  ['👟', ['zapatilla', 'zapatillas', 'zapato'], ['shoe', 'sneaker', 'shoes', 'sneakers'], 'objeto'],
  ['⏰', ['reloj', 'despertador'], ['clock', 'alarm clock'], 'casa'],
];

const STAGE4: Noun[] = [
  ['🐙', ['pulpo'], ['octopus'], 'animal'],
  ['🦒', ['jirafa'], ['giraffe'], 'animal'],
  ['🦓', ['cebra'], ['zebra'], 'animal'],
  ['🦘', ['canguro'], ['kangaroo'], 'animal'],
  ['🦔', ['erizo'], ['hedgehog'], 'animal'],
  ['🦩', ['flamenco'], ['flamingo'], 'animal'],
  ['🐢', ['tortuga'], ['turtle', 'tortoise'], 'animal'],
  ['🦀', ['cangrejo'], ['crab'], 'animal'],
  ['🐌', ['caracol'], ['snail'], 'animal'],
  ['🦇', ['murcielago'], ['bat'], 'animal'],
  ['🎻', ['violin'], ['violin', 'fiddle'], 'instrumento'],
  ['🎺', ['trompeta'], ['trumpet'], 'instrumento'],
  ['🪁', ['barrilete', 'cometa'], ['kite'], 'juguete'],
  ['🚜', ['tractor'], ['tractor'], 'transporte'],
  ['🚁', ['helicoptero'], ['helicopter'], 'transporte'],
  ['🔭', ['telescopio'], ['telescope'], 'objeto'],
  ['🧲', ['iman'], ['magnet'], 'objeto'],
  ['⚓', ['ancla'], ['anchor'], 'objeto'],
  ['🌋', ['volcan'], ['volcano'], 'naturaleza'],
  ['🏰', ['castillo'], ['castle'], 'lugar'],
];

/** Etapa 3: categorías. [emojis, alias ES, alias EN]. */
const CATEGORIES: Array<[string[], string[], string[]]> = [
  [['🍎', '🍌', '🍇'], ['frutas', 'fruta'], ['fruit', 'fruits']],
  [['🍓', '🍐', '🍊'], ['frutas', 'fruta'], ['fruit', 'fruits']],
  [['🥕', '🥦', '🌽'], ['verduras', 'verdura', 'vegetales', 'hortalizas'], ['vegetables', 'veggies', 'vegetable']],
  [['🍅', '🥒', '🥬'], ['verduras', 'verdura', 'vegetales', 'hortalizas'], ['vegetables', 'veggies', 'vegetable']],
  [['🐶', '🐮', '🐷'], ['animales', 'animal', 'animales de granja'], ['animals', 'animal', 'farm animals']],
  [['🦁', '🐘', '🦒'], ['animales', 'animal', 'animales salvajes'], ['animals', 'animal', 'wild animals']],
  [['🚗', '🚌', '🚲'], ['transportes', 'vehiculos', 'medios de transporte'], ['vehicles', 'transport', 'transportation']],
  [['✈️', '🚂', '🚢'], ['transportes', 'vehiculos', 'medios de transporte'], ['vehicles', 'transport', 'transportation']],
  [['👕', '👖', '👗'], ['ropa', 'prendas'], ['clothes', 'clothing']],
  [['🧦', '🧢', '🧥'], ['ropa', 'prendas'], ['clothes', 'clothing']],
  [['🎸', '🥁', '🎺'], ['instrumentos', 'instrumentos musicales', 'instrumentos de musica'], ['instruments', 'musical instruments']],
  [['🎹', '🎻', '🪇'], ['instrumentos', 'instrumentos musicales', 'instrumentos de musica'], ['instruments', 'musical instruments']],
  [['🧸', '🪀', '🪁'], ['juguetes', 'juguete'], ['toys', 'toy']],
  [['🎲', '🧩', '🪆'], ['juguetes', 'juguete', 'juegos'], ['toys', 'toy', 'games']],
  [['🌷', '🌻', '🌹'], ['flores', 'flor'], ['flowers', 'flower']],
  [['🌸', '🌼', '💐'], ['flores', 'flor'], ['flowers', 'flower']],
  [['🐦', '🦜', '🦉'], ['pajaros', 'aves', 'pajaritos'], ['birds', 'bird']],
  [['🦅', '🐧', '🦆'], ['pajaros', 'aves', 'pajaritos'], ['birds', 'bird']],
  [['🐝', '🐞', '🦋'], ['insectos', 'bichos', 'bichitos'], ['insects', 'bugs', 'insect']],
  [['🔨', '🪛', '🔧'], ['herramientas', 'herramienta'], ['tools', 'tool']],
];

/** Etapa 5: atributo color. [emoji, objeto ES, objeto EN, color]. */
type Color = 'rojo' | 'azul' | 'verde' | 'amarillo' | 'violeta' | 'naranja';
const COLOR_ALIASES: Record<Color, { es: { m: string[]; f: string[] }; en: string[] }> = {
  rojo: { es: { m: ['rojo', 'colorado'], f: ['roja', 'colorada'] }, en: ['red'] },
  azul: { es: { m: ['azul'], f: ['azul'] }, en: ['blue'] },
  verde: { es: { m: ['verde'], f: ['verde'] }, en: ['green'] },
  amarillo: { es: { m: ['amarillo'], f: ['amarilla'] }, en: ['yellow'] },
  violeta: { es: { m: ['violeta', 'morado', 'lila', 'purpura'], f: ['violeta', 'morada', 'lila', 'purpura'] }, en: ['purple', 'violet'] },
  naranja: { es: { m: ['naranja', 'anaranjado'], f: ['naranja', 'anaranjada'] }, en: ['orange'] },
};
const ALL_COLOR_WORDS = { es: ['rojo', 'roja', 'colorado', 'colorada', 'azul', 'verde', 'amarillo', 'amarilla', 'violeta', 'morado', 'morada', 'lila', 'naranja', 'anaranjado', 'anaranjada', 'rosa', 'rosado', 'rosada', 'blanco', 'blanca', 'negro', 'negra', 'marron', 'celeste', 'gris'], en: ['red', 'blue', 'green', 'yellow', 'purple', 'violet', 'orange', 'pink', 'white', 'black', 'brown', 'gray', 'grey'] };

const COLORED: Array<[string, { es: string[]; g: 'm' | 'f' }, string[], Color]> = [
  ['❤️', { es: ['corazon', 'corazoncito'], g: 'm' }, ['heart'], 'rojo'],
  ['💙', { es: ['corazon', 'corazoncito'], g: 'm' }, ['heart'], 'azul'],
  ['💚', { es: ['corazon', 'corazoncito'], g: 'm' }, ['heart'], 'verde'],
  ['💛', { es: ['corazon', 'corazoncito'], g: 'm' }, ['heart'], 'amarillo'],
  ['💜', { es: ['corazon', 'corazoncito'], g: 'm' }, ['heart'], 'violeta'],
  ['🧡', { es: ['corazon', 'corazoncito'], g: 'm' }, ['heart'], 'naranja'],
  ['🍎', { es: ['manzana'], g: 'f' }, ['apple'], 'rojo'],
  ['🍏', { es: ['manzana'], g: 'f' }, ['apple'], 'verde'],
  ['📕', { es: ['libro', 'cuaderno'], g: 'm' }, ['book', 'notebook'], 'rojo'],
  ['📘', { es: ['libro', 'cuaderno'], g: 'm' }, ['book', 'notebook'], 'azul'],
  ['📗', { es: ['libro', 'cuaderno'], g: 'm' }, ['book', 'notebook'], 'verde'],
  ['📙', { es: ['libro', 'cuaderno'], g: 'm' }, ['book', 'notebook'], 'naranja'],
  ['🔴', { es: ['circulo', 'redondel', 'punto', 'bola'], g: 'm' }, ['circle', 'dot', 'ball'], 'rojo'],
  ['🔵', { es: ['circulo', 'redondel', 'punto', 'bola'], g: 'm' }, ['circle', 'dot', 'ball'], 'azul'],
  ['🟡', { es: ['circulo', 'redondel', 'punto', 'bola'], g: 'm' }, ['circle', 'dot', 'ball'], 'amarillo'],
  ['🟢', { es: ['circulo', 'redondel', 'punto', 'bola'], g: 'm' }, ['circle', 'dot', 'ball'], 'verde'],
  ['🟥', { es: ['cuadrado', 'cuadradito'], g: 'm' }, ['square'], 'rojo'],
  ['🟦', { es: ['cuadrado', 'cuadradito'], g: 'm' }, ['square'], 'azul'],
  ['🟨', { es: ['cuadrado', 'cuadradito'], g: 'm' }, ['square'], 'amarillo'],
  ['🟩', { es: ['cuadrado', 'cuadradito'], g: 'm' }, ['square'], 'verde'],
];

/** Etapa 6: cantidad + objeto. [emoji, plural ES, plural EN]. */
const COUNTABLE: Array<[string, string[], string[]]> = [
  ['🍎', ['manzanas'], ['apples']],
  ['⭐', ['estrellas', 'estrellitas'], ['stars']],
  ['⚽', ['pelotas'], ['balls', 'soccer balls']],
  ['🐶', ['perros', 'perritos'], ['dogs', 'puppies']],
  ['🌸', ['flores', 'florcitas'], ['flowers']],
  ['🚗', ['autos', 'coches', 'autitos'], ['cars']],
  ['🐟', ['peces', 'pescados', 'pececitos'], ['fish', 'fishes']],
  ['🎈', ['globos', 'globitos'], ['balloons']],
  ['🐱', ['gatos', 'gatitos'], ['cats', 'kittens']],
  ['🦆', ['patos', 'patitos'], ['ducks', 'ducklings']],
];
const COUNTS = [2, 3, 4, 5, 6, 3, 2, 4, 5, 6, 4, 2, 6, 3, 5, 2, 3, 5, 6, 2];

/** Etapa 7: dos elementos (índices de STAGE1/STAGE2). */
const PAIRS: Array<[Noun, Noun]> = [
  [STAGE1[0], STAGE1[1]], [STAGE1[2], STAGE1[4]], [STAGE1[10], STAGE1[11]], [STAGE1[16], STAGE1[17]], [STAGE1[13], STAGE1[15]],
  [STAGE1[19], STAGE2[0]], [STAGE2[3], STAGE2[4]], [STAGE1[12], STAGE1[14]], [STAGE1[5], STAGE1[6]], [STAGE2[10], STAGE2[11]],
  [STAGE1[7], STAGE1[8]], [STAGE2[13], STAGE2[12]], [STAGE2[1], STAGE2[2]], [STAGE1[3], STAGE1[9]], [STAGE2[14], STAGE2[15]],
  [STAGE2[7], STAGE2[9]], [STAGE1[18], STAGE1[17]], [STAGE2[17], STAGE1[12]], [STAGE2[16], STAGE2[5]], [STAGE2[8], STAGE1[6]],
];

/** Etapa 8: acciones. [emoji, verbos ES, verbos EN, extras opcionales ES, EN]. */
const ACTIONS: Array<[string, string[], string[], string[], string[]]> = [
  ['🏊', ['nada', 'nadando', 'nadar', 'nadan'], ['swim', 'swims', 'swimming'], ['pileta', 'agua'], ['pool', 'water']],
  ['🚴', ['anda en bici', 'andando en bici', 'anda en bicicleta', 'andando en bicicleta', 'pedalea', 'pedaleando', 'bici', 'bicicleta'], ['ride a bike', 'riding a bike', 'rides a bike', 'cycling', 'biking', 'bike'], [], []],
  ['🏃', ['corre', 'corriendo', 'correr', 'corren'], ['run', 'runs', 'running'], ['rapido'], ['fast']],
  ['😴', ['duerme', 'durmiendo', 'dormir', 'esta dormido', 'dormido', 'dormida'], ['sleep', 'sleeps', 'sleeping', 'asleep'], [], []],
  ['🧗', ['escala', 'escalando', 'escalar', 'trepa', 'trepando', 'trepar'], ['climb', 'climbs', 'climbing'], ['pared', 'montaña'], ['wall', 'rock']],
  ['⛷️', ['esquia', 'esquiando', 'esquiar'], ['ski', 'skis', 'skiing'], ['nieve'], ['snow']],
  ['🏄', ['surfea', 'surfeando', 'surfear', 'hace surf', 'haciendo surf'], ['surf', 'surfs', 'surfing'], ['ola', 'mar'], ['wave', 'sea']],
  ['🚣', ['rema', 'remando', 'remar'], ['row', 'rows', 'rowing', 'paddling', 'paddle'], ['bote', 'canoa', 'barco'], ['boat', 'canoe']],
  ['💃', ['baila', 'bailando', 'bailar', 'bailan'], ['dance', 'dances', 'dancing'], [], []],
  ['🎤', ['canta', 'cantando', 'cantar', 'cantan'], ['sing', 'sings', 'singing'], ['microfono'], ['microphone']],
  ['🧑‍🍳', ['cocina', 'cocinando', 'cocinar'], ['cook', 'cooks', 'cooking'], ['cocinero', 'cocinera', 'chef'], ['chef']],
  ['🧑‍🎨', ['pinta', 'pintando', 'pintar', 'dibuja', 'dibujando'], ['paint', 'paints', 'painting', 'draw', 'drawing'], ['cuadro', 'pintor', 'pintora'], ['picture', 'painter', 'artist']],
  ['📖', ['lee', 'leyendo', 'leer'], ['read', 'reads', 'reading'], ['libro', 'cuento'], ['book', 'story']],
  ['✍️', ['escribe', 'escribiendo', 'escribir'], ['write', 'writes', 'writing'], ['mano', 'papel'], ['hand', 'paper']],
  ['⛹️', ['juega al basquet', 'jugando al basquet', 'basquet', 'basquetbol', 'pica la pelota', 'picando la pelota'], ['play basketball', 'playing basketball', 'basketball', 'bouncing the ball', 'dribbling'], ['pelota'], ['ball']],
  ['🛹', ['anda en skate', 'andando en skate', 'patineta', 'skate', 'patina', 'patinando'], ['skateboard', 'skateboarding', 'skating', 'riding a skateboard'], [], []],
  ['😋', ['come', 'comiendo', 'comer', 'esta rico', 'rico'], ['eat', 'eats', 'eating', 'yummy', 'tasty'], ['comida'], ['food']],
  ['🚿', ['se baña', 'bañandose', 'se ducha', 'duchandose', 'ducha', 'baño'], ['shower', 'showering', 'taking a shower', 'having a shower', 'bath'], ['agua'], ['water']],
  ['😭', ['llora', 'llorando', 'llorar'], ['cry', 'cries', 'crying'], ['triste'], ['sad']],
  ['😂', ['se rie', 'riendose', 'rie', 'riendo', 'reir', 'se esta riendo'], ['laugh', 'laughs', 'laughing'], ['contento', 'contenta', 'feliz'], ['happy']],
];
const SUBJECT_WORDS = {
  es: ['nene', 'nena', 'chico', 'chica', 'niño', 'niña', 'persona', 'hombre', 'mujer', 'señor', 'señora', 'alguien', 'el', 'ella', 'esta', 'estan', 'en', 'se', 'un', 'una', 'que', 'muy', 'lo', 'le'],
  en: ['boy', 'girl', 'man', 'woman', 'person', 'someone', 'kid', 'he', 's', 'she', 'is', 'they', 'are', 'in', 'on', 'the', 'a', 'it', 'very', 'person s'],
};

export const PICTURE_STAGES: StageDef[] = [
  { game: 'picture', stage: 1, skill: 'objetos-y-animales', title: { es: 'Animales y objetos', en: 'Animals & things' }, description: 'Objetos frecuentes y animales (incluye gato/cat).', prerequisites: [] },
  { game: 'picture', stage: 2, skill: 'comida-y-casa', title: { es: 'Comida y casa', en: 'Food & home' }, description: 'Alimentos y objetos de la casa.', prerequisites: [1] },
  { game: 'picture', stage: 3, skill: 'categorias', title: { es: 'Categorías', en: 'Groups' }, description: 'Nombrar el grupo de tres imágenes.', prerequisites: [2] },
  { game: 'picture', stage: 4, skill: 'vocabulario-especifico', title: { es: 'Palabras difíciles', en: 'Tricky words' }, description: 'Vocabulario menos frecuente.', prerequisites: [2] },
  { game: 'picture', stage: 5, skill: 'atributos-color', title: { es: 'Colores', en: 'Colors' }, description: 'Objeto + color.', prerequisites: [3] },
  { game: 'picture', stage: 6, skill: 'cantidades', title: { es: '¿Cuántos?', en: 'How many?' }, description: 'Cantidad + objeto en plural.', prerequisites: [5] },
  { game: 'picture', stage: 7, skill: 'dos-elementos', title: { es: 'Dos cosas', en: 'Two things' }, description: 'Nombrar dos elementos en cualquier orden.', prerequisites: [4, 6] },
  { game: 'picture', stage: 8, skill: 'acciones', title: { es: '¿Qué hace?', en: 'What is happening?' }, description: 'Descripción breve de una acción.', prerequisites: [7] },
];

const NARRATION: Record<number, Record<Lang, string>> = {
  1: { es: 'Mirá el dibujo. ¿Qué ves?', en: 'Look at the picture. What do you see?' },
  2: { es: 'Mirá el dibujo. ¿Qué ves?', en: 'Look at the picture. What do you see?' },
  3: { es: '¿Qué son todos? Decí el nombre del grupo.', en: 'What are they all? Say the name of the group.' },
  4: { es: 'Mirá bien. ¿Cómo se llama?', en: 'Look closely. What is it called?' },
  5: { es: '¿Qué es y de qué color es?', en: 'What is it, and what color is it?' },
  6: { es: '¿Cuántos hay y qué son?', en: 'How many are there, and what are they?' },
  7: { es: 'Hay dos cosas. ¿Qué ves?', en: 'There are two things. What do you see?' },
  8: { es: '¿Qué está haciendo?', en: 'What is happening in the picture?' },
};

function letterHints(word: string, lang: Lang): string[] {
  const w = word.toUpperCase();
  return lang === 'es'
    ? [`Empieza con «${w[0]}».`, `Tiene ${w.replace(/\s/g, '').length} letras y empieza con «${w.slice(0, 2)}».`]
    : [`It starts with «${w[0]}».`, `It has ${w.replace(/\s/g, '').length} letters and starts with «${w.slice(0, 2)}».`];
}

function display(word: string): string {
  // Restituye tildes frecuentes para mostrar la respuesta.
  const map: Record<string, string> = { leon: 'león', arbol: 'árbol', lapiz: 'lápiz', murcielago: 'murciélago', violin: 'violín', helicoptero: 'helicóptero', iman: 'imán', volcan: 'volcán', circulo: 'círculo', corazon: 'corazón', pajaros: 'pájaros', vehiculos: 'vehículos' };
  return word.split(' ').map((w) => map[w] ?? w).join(' ');
}

function nounItems(stage: number, nouns: Noun[], lang: Lang): Item[] {
  return nouns.map(([emoji, es, en, cat], i) => {
    const accepted = lang === 'es' ? es : en;
    return {
      id: `picture-${lang}-${stage}-${i + 1}`,
      game: 'picture', lang, stage,
      difficulty: (i % 3 + 1) as 1 | 2 | 3,
      display: { type: 'picture', emojis: [emoji], layout: 'single' },
      narration: NARRATION[stage][lang],
      expected: { kind: 'word', accepted },
      answerLabel: display(accepted[0]),
      hints: [CAT_HINT[cat][lang], ...letterHints(accepted[0], lang)],
    };
  });
}

function categoryItems(lang: Lang): Item[] {
  return CATEGORIES.map(([emojis, es, en], i) => {
    const accepted = lang === 'es' ? es : en;
    return {
      id: `picture-${lang}-3-${i + 1}`, game: 'picture', lang, stage: 3, difficulty: (i % 3 + 1) as 1 | 2 | 3,
      display: { type: 'picture', emojis, layout: 'group' },
      narration: NARRATION[3][lang], expected: { kind: 'word', accepted }, answerLabel: display(accepted[0]),
      hints: [lang === 'es' ? 'Pensá en qué se parecen.' : 'Think about how they are alike.', ...letterHints(accepted[0], lang)],
    };
  });
}

function colorItems(lang: Lang): Item[] {
  return COLORED.map(([emoji, esObj, enObj, color], i) => {
    const colorAliases = lang === 'es' ? COLOR_ALIASES[color].es[esObj.g] : COLOR_ALIASES[color].en;
    const objAliases = lang === 'es' ? esObj.es : enObj;
    const label = lang === 'es' ? `${display(objAliases[0])} ${colorAliases[0]}` : `${colorAliases[0]} ${objAliases[0]}`;
    // Ambos géneros del color se aceptan en español («manzana rojo» muestra que conoce el color).
    const extra = lang === 'es' ? [...COLOR_ALIASES[color].es.m, ...COLOR_ALIASES[color].es.f] : [];
    return {
      id: `picture-${lang}-5-${i + 1}`, game: 'picture', lang, stage: 5, difficulty: (i % 3 + 1) as 1 | 2 | 3,
      display: { type: 'picture', emojis: [emoji], layout: 'single' },
      narration: NARRATION[5][lang],
      expected: {
        kind: 'slots',
        slots: [{ aliases: objAliases }, { aliases: [...new Set([...colorAliases, ...extra])] }],
        distractors: ALL_COLOR_WORDS[lang].filter((c) => !colorAliases.includes(c) && !extra.includes(c)),
      },
      answerLabel: label,
      hints: lang === 'es' ? ['Decí qué es y de qué color es.', `El color empieza con «${colorAliases[0][0].toUpperCase()}».`] : ['Say what it is and its color.', `The color starts with «${colorAliases[0][0].toUpperCase()}».`],
    };
  });
}

function countItems(lang: Lang): Item[] {
  return COUNTS.map((n, i) => {
    const [emoji, es, en] = COUNTABLE[i % COUNTABLE.length];
    const plural = lang === 'es' ? es : en;
    return {
      id: `picture-${lang}-6-${i + 1}`, game: 'picture', lang, stage: 6, difficulty: (n <= 3 ? 1 : n <= 5 ? 2 : 3) as 1 | 2 | 3,
      display: { type: 'picture', emojis: new Array(n).fill(emoji), layout: 'group' },
      narration: NARRATION[6][lang],
      expected: { kind: 'slots', slots: [{ number: n }, { aliases: plural }] },
      answerLabel: `${n} ${plural[0]}`,
      hints: lang === 'es' ? ['Contá con el dedo, despacio.', 'Decí el número y después qué son.'] : ['Count slowly with your finger.', 'Say the number, then what they are.'],
    };
  });
}

function pairItems(lang: Lang): Item[] {
  return PAIRS.map(([a, b], i) => {
    const A = lang === 'es' ? a[1] : a[2];
    const B = lang === 'es' ? b[1] : b[2];
    return {
      id: `picture-${lang}-7-${i + 1}`, game: 'picture', lang, stage: 7, difficulty: (i % 3 + 1) as 1 | 2 | 3,
      display: { type: 'picture', emojis: [a[0], b[0]], layout: 'pair' },
      narration: NARRATION[7][lang],
      expected: { kind: 'slots', slots: [{ aliases: A }, { aliases: B }] },
      answerLabel: lang === 'es' ? `${display(A[0])} y ${display(B[0])}` : `${A[0]} and ${B[0]}`,
      hints: lang === 'es' ? ['Nombrá las dos cosas, una y después la otra.', `Una empieza con «${A[0][0].toUpperCase()}».`] : ['Name both things, one and then the other.', `One starts with «${A[0][0].toUpperCase()}».`],
    };
  });
}

function actionItems(lang: Lang): Item[] {
  return ACTIONS.map(([emoji, es, en, optEs, optEn], i) => {
    const verbs = lang === 'es' ? es : en;
    return {
      id: `picture-${lang}-8-${i + 1}`, game: 'picture', lang, stage: 8, difficulty: (i % 3 + 1) as 1 | 2 | 3,
      display: { type: 'picture', emojis: [emoji], layout: 'single' },
      narration: NARRATION[8][lang],
      expected: { kind: 'slots', slots: [{ aliases: verbs }], optional: [...SUBJECT_WORDS[lang], ...(lang === 'es' ? optEs : optEn)] },
      answerLabel: verbs[0],
      hints: lang === 'es' ? ['Decí qué hace, por ejemplo: «está saltando».', `La acción empieza con «${verbs[0][0].toUpperCase()}».`] : ['Say what is happening, for example: «jumping».', `The action starts with «${verbs[0][0].toUpperCase()}».`],
    };
  });
}

export function pictureItems(lang: Lang): Item[] {
  return [
    ...nounItems(1, STAGE1, lang),
    ...nounItems(2, STAGE2, lang),
    ...categoryItems(lang),
    ...nounItems(4, STAGE4, lang),
    ...colorItems(lang),
    ...countItems(lang),
    ...pairItems(lang),
    ...actionItems(lang),
  ];
}

/** Palabras conocidas del juego (para detectar «otra palabra» clara). */
export function pictureLexicon(lang: Lang): string[] {
  const words = new Set<string>();
  const add = (s: string) => s.split(' ').forEach((w) => w && words.add(w));
  for (const n of [...STAGE1, ...STAGE2, ...STAGE4]) (lang === 'es' ? n[1] : n[2]).forEach((a) => { words.add(a); add(a); });
  for (const c of CATEGORIES) (lang === 'es' ? c[1] : c[2]).forEach((a) => words.add(a));
  for (const c of COUNTABLE) (lang === 'es' ? c[1] : c[2]).forEach((a) => words.add(a));
  ALL_COLOR_WORDS[lang].forEach((c) => words.add(c));
  for (const a of ACTIONS) (lang === 'es' ? a[1] : a[2]).forEach((v) => { words.add(v); add(v); });
  for (const o of COLORED) (lang === 'es' ? o[1].es : o[2]).forEach((a) => words.add(a));
  // Palabras sueltas de conectores/sujetos no deben contar como «otra palabra».
  for (const w of [...SUBJECT_WORDS[lang], 'de', 'of', 'a', 'baby']) words.delete(w);
  return [...words];
}

