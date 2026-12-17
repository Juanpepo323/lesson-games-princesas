/**
 * Personajes y catálogo del vestidor. Los IDs de la base se conservan tal cual
 * (en especial `lilac` = vestido remendado inicial, `bow` y `none`).
 * Ver docs/MIGRACION.md para la tabla de IDs heredados.
 */
export type DollId = 'luna' | 'mila' | 'sol' | 'rayo' | 'cometa' | 'volcan';
export type Slot = 'dress' | 'crown' | 'extra';
/** Mundo del vestidor: princesas (Luna, Mila, Sol) o superhéroes (Rayo, Cometa, Volcán). */
export type World = 'princesas' | 'heroes';
export type HairStyle = 'long' | 'curly' | 'braids' | 'short' | 'spiky' | 'afro';

export interface Doll { id: DollId; world: World; name: string; skin: string; hair: string; hairStyle: HairStyle; eyes: string; blurb: string }

export const DOLLS: Doll[] = [
  { id: 'luna', world: 'princesas', name: 'Luna', skin: '#f1c7a5', hair: '#3b2a4a', hairStyle: 'long', eyes: '#3d2b1f', blurb: 'Exploradora de estrellas.' },
  { id: 'mila', world: 'princesas', name: 'Mila', skin: '#c68a5e', hair: '#1f1510', hairStyle: 'curly', eyes: '#2a1a10', blurb: 'Inventora de mapas.' },
  { id: 'sol', world: 'princesas', name: 'Sol', skin: '#8d5a3b', hair: '#2b1a12', hairStyle: 'braids', eyes: '#1d120c', blurb: 'Guardiana del bosque.' },
  { id: 'rayo', world: 'heroes', name: 'Rayo', skin: '#f1c7a5', hair: '#b8662a', hairStyle: 'spiky', eyes: '#3d2b1f', blurb: 'Corre rapidísimo para ayudar a quien lo necesita.' },
  { id: 'cometa', world: 'heroes', name: 'Cometa', skin: '#c68a5e', hair: '#1f1510', hairStyle: 'short', eyes: '#2a1a10', blurb: 'Piloto de naves y cazador de estrellas fugaces.' },
  { id: 'volcan', world: 'heroes', name: 'Volcán', skin: '#8d5a3b', hair: '#2b1a12', hairStyle: 'afro', eyes: '#1d120c', blurb: 'Fuerte y tranquilo: cuida la montaña y el bosque.' },
];

export const WORLDS: Record<World, { label: string; who: string; place: string; slots: Record<Slot, string>; defaultName: string; first: DollId }> = {
  princesas: { label: 'Princesas', who: 'tu heroína', place: 'Vestidor', slots: { dress: 'Vestidos', crown: 'Coronas', extra: 'Accesorios' }, defaultName: 'Aventurera', first: 'luna' },
  heroes: { label: 'Superhéroes', who: 'tu superhéroe', place: 'Cuartel de héroes', slots: { dress: 'Trajes', crown: 'Máscaras y cascos', extra: 'Equipo' }, defaultName: 'Aventurero', first: 'rayo' },
};

export function dollInfo(id: DollId): Doll {
  return DOLLS.find((d) => d.id === id) ?? DOLLS[0];
}

export function worldOf(id: DollId): World {
  return dollInfo(id).world;
}

export function dollsOf(world: World): Doll[] {
  return DOLLS.filter((d) => d.world === world);
}

export interface CatalogItem {
  id: string;
  slot: Slot;
  name: string;
  price: number;
  /** Colores principales para el dibujo SVG. */
  colors: [string, string];
  /** Viene de la base (precio y nombre heredados). */
  legacy?: boolean;
  /** Mundo al que pertenece; sin valor = princesas. «both» = sirve para todos (p. ej. «Sin accesorio»). */
  world?: World | 'both';
  description: string;
}

export const CATALOG: CatalogItem[] = [
  // Vestidos
  { id: 'lilac', slot: 'dress', name: 'Vestido remendado', price: 0, colors: ['#a99bb8', '#7e6f8e'], legacy: true, description: 'El de siempre: gastado, con parches. Todo viaje empieza así.' },
  { id: 'pink', slot: 'dress', name: 'Vestido rosa', price: 4, colors: ['#e58fb0', '#b9587f'], legacy: true, description: 'Rosa suave con cinta.' },
  { id: 'sky', slot: 'dress', name: 'Vestido celeste', price: 8, colors: ['#8ec5e8', '#4c8fbf'], legacy: true, description: 'Como el cielo de la mañana.' },
  { id: 'forest', slot: 'dress', name: 'Túnica del bosque', price: 12, colors: ['#5f9e6e', '#2f6b45'], description: 'Para caminar entre árboles altos.' },
  { id: 'midnight', slot: 'dress', name: 'Vestido medianoche', price: 16, colors: ['#2d3570', '#151a42'], legacy: true, description: 'Azul profundo con estrellas bordadas.' },
  { id: 'explorer', slot: 'dress', name: 'Capa de aventurera', price: 20, colors: ['#b5652f', '#6e3a1b'], description: 'Bolsillos para mapas y brújulas.' },
  { id: 'sunset', slot: 'dress', name: 'Vestido atardecer', price: 24, colors: ['#f2a65a', '#c4513d'], description: 'Naranja y coral, como el cielo al caer el sol.' },
  { id: 'aurora', slot: 'dress', name: 'Manto aurora', price: 32, colors: ['#7fd6c2', '#7a5cc9'], description: 'Brilla con los colores del sur.' },
  // Coronas
  { id: 'bow', slot: 'crown', name: 'Moño', price: 0, colors: ['#d9534f', '#a33a37'], legacy: true, description: 'Un moño sencillo.' },
  { id: 'tiara', slot: 'crown', name: 'Tiara', price: 4, colors: ['#e6e6ef', '#a9abc4'], legacy: true, description: 'Plateada y liviana.' },
  { id: 'flowers-crown', slot: 'crown', name: 'Corona de flores', price: 7, colors: ['#f6c945', '#e27396'], description: 'Flores del jardín del castillo.' },
  { id: 'ruby', slot: 'crown', name: 'Corona de rubí', price: 9, colors: ['#f0c94a', '#c0233a'], legacy: true, description: 'Dorada con una piedra roja.' },
  { id: 'helmet', slot: 'crown', name: 'Casco de exploradora', price: 12, colors: ['#c9a86a', '#7d6234'], description: 'Con una pluma para la suerte.' },
  { id: 'moon', slot: 'crown', name: 'Corona de luna', price: 14, colors: ['#f4e7a1', '#c4b35a'], legacy: true, description: 'Una media luna que brilla.' },
  { id: 'star', slot: 'crown', name: 'Corona estelar', price: 22, colors: ['#ffd84d', '#e09b00'], description: 'Hecha con estrellas ganadas.' },
  // Accesorios
  { id: 'none', slot: 'extra', name: 'Sin accesorio', price: 0, colors: ['#000000', '#000000'], legacy: true, world: 'both', description: 'Manos libres.' },
  { id: 'wand', slot: 'extra', name: 'Varita', price: 6, colors: ['#f6d55c', '#8e6bbf'], legacy: true, description: 'Con una estrella en la punta.' },
  { id: 'flowers', slot: 'extra', name: 'Ramo de flores', price: 8, colors: ['#f28cb1', '#5fa86a'], legacy: true, description: 'Para regalar.' },
  { id: 'map', slot: 'extra', name: 'Mapa del tesoro', price: 10, colors: ['#e8d3a2', '#a6773c'], description: 'Marca dónde están las estrellas.' },
  { id: 'bag', slot: 'extra', name: 'Bolso', price: 11, colors: ['#9b6a43', '#5e3d22'], legacy: true, description: 'Para llevar libros y frutas.' },
  { id: 'lantern', slot: 'extra', name: 'Farol', price: 13, colors: ['#ffcc55', '#5b4636'], description: 'Ilumina los pasillos del castillo.' },
  { id: 'owl', slot: 'extra', name: 'Lechuza amiga', price: 18, colors: ['#b08a5a', '#6d5232'], description: 'Sabe leer de noche.' },
  { id: 'dragon', slot: 'extra', name: 'Dragoncito', price: 26, colors: ['#5fbf8f', '#2f7a56'], description: 'Pequeño, curioso y muy amable.' },

  // ── Superhéroes: mismos precios que el mundo princesas, nada violento ──
  // Trajes
  { id: 'pijama-capa', slot: 'dress', world: 'heroes', name: 'Pijama con capa de toalla', price: 0, colors: ['#9fb3c8', '#e0883a'], description: 'El primero de todos: pijama y una toalla de capa. Todo héroe empieza así.' },
  { id: 'traje-rojo', slot: 'dress', world: 'heroes', name: 'Traje rojo', price: 4, colors: ['#d9453b', '#2d4f9e'], description: 'Rojo valiente con capa azul.' },
  { id: 'traje-azul', slot: 'dress', world: 'heroes', name: 'Traje eléctrico', price: 8, colors: ['#3f7fe0', '#f2c230'], description: 'Azul con un rayo en el pecho.' },
  { id: 'traje-selva', slot: 'dress', world: 'heroes', name: 'Traje de la selva', price: 12, colors: ['#4fa765', '#a8763e'], description: 'Para trepar árboles y hablar con los monos.' },
  { id: 'traje-noche', slot: 'dress', world: 'heroes', name: 'Traje de la noche', price: 16, colors: ['#2d3570', '#151a42'], description: 'Azul profundo con estrellas: para patrullar de noche.' },
  { id: 'traje-explorador', slot: 'dress', world: 'heroes', name: 'Traje de explorador', price: 20, colors: ['#b5652f', '#5e7d3a'], description: 'Bolsillos para mapas, linternas y galletitas.' },
  { id: 'traje-volcan', slot: 'dress', world: 'heroes', name: 'Traje volcánico', price: 24, colors: ['#f2a65a', '#c4513d'], description: 'Naranja y coral, como la lava que se enfría.' },
  { id: 'traje-galaxia', slot: 'dress', world: 'heroes', name: 'Traje galaxia', price: 32, colors: ['#7fd6c2', '#7a5cc9'], description: 'Brilla con los colores del espacio.' },
  // Máscaras y cascos
  { id: 'antifaz-carton', slot: 'crown', world: 'heroes', name: 'Antifaz de cartón', price: 0, colors: ['#d8b98a', '#8f6b3e'], description: 'Hecho en casa, con tijera y elástico.' },
  { id: 'antifaz', slot: 'crown', world: 'heroes', name: 'Antifaz de tela', price: 4, colors: ['#2b2b3a', '#d9453b'], description: 'Con tiras que flamean al correr.' },
  { id: 'vincha-rayo', slot: 'crown', world: 'heroes', name: 'Vincha con rayo', price: 7, colors: ['#f6c945', '#c48a00'], description: 'Para pensar rápido.' },
  { id: 'casco-piloto', slot: 'crown', world: 'heroes', name: 'Casco de piloto', price: 9, colors: ['#8a5f3a', '#9fd3e8'], description: 'Con antiparras para volar entre nubes.' },
  { id: 'mascara', slot: 'crown', world: 'heroes', name: 'Máscara de héroe', price: 12, colors: ['#3f7fe0', '#1d3f80'], description: 'Nadie sabe quién está detrás.' },
  { id: 'casco-espacial', slot: 'crown', world: 'heroes', name: 'Casco espacial', price: 14, colors: ['#bfe3ff', '#8fa7bf'], description: 'Una burbuja para respirar en la Luna.' },
  { id: 'casco-estelar', slot: 'crown', world: 'heroes', name: 'Casco estelar', price: 22, colors: ['#ffd84d', '#e09b00'], description: 'Dorado, con alas y una estrella ganada.' },
  // Equipo
  { id: 'escudo', slot: 'extra', world: 'heroes', name: 'Escudo estrella', price: 6, colors: ['#d9453b', '#f6c945'], description: 'Para proteger a los amigos.' },
  { id: 'comunicador', slot: 'extra', world: 'heroes', name: 'Reloj comunicador', price: 8, colors: ['#56c2e0', '#2a3d4f'], description: 'Para avisar al equipo dónde hace falta ayuda.' },
  { id: 'brujula', slot: 'extra', world: 'heroes', name: 'Brújula', price: 10, colors: ['#e8d3a2', '#a6773c'], description: 'Siempre sabe dónde queda el norte.' },
  { id: 'mochila-cohete', slot: 'extra', world: 'heroes', name: 'Mochila cohete', price: 11, colors: ['#c0c8d4', '#e85d3b'], description: 'Un empujoncito para saltar más alto.' },
  { id: 'perro-capa', slot: 'extra', world: 'heroes', name: 'Perrito con capa', price: 13, colors: ['#c89b6a', '#d9453b'], description: 'El compañero más fiel del cuartel.' },
  { id: 'robot', slot: 'extra', world: 'heroes', name: 'Robot ayudante', price: 18, colors: ['#9fb4c7', '#4c6a85'], description: 'Sabe contar hasta un millón.' },
  { id: 'aguila', slot: 'extra', world: 'heroes', name: 'Águila amiga', price: 26, colors: ['#8a5a32', '#f0e2c8'], description: 'Ve todo desde el cielo.' },
];

/** Conjunto inicial de las princesas (vestido remendado, moño, nada). */
export const DEFAULT_OUTFIT: Record<Slot, string> = { dress: 'lilac', crown: 'bow', extra: 'none' };
export const DEFAULT_OUTFITS: Record<World, Record<Slot, string>> = {
  princesas: DEFAULT_OUTFIT,
  heroes: { dress: 'pijama-capa', crown: 'antifaz-carton', extra: 'none' },
};

export function itemWorld(item: CatalogItem): World | 'both' {
  return item.world ?? 'princesas';
}

/** ¿Este objeto se puede usar en este mundo? */
export function fitsWorld(item: CatalogItem, world: World): boolean {
  const w = itemWorld(item);
  return w === 'both' || w === world;
}

export function catalogItem(id: string): CatalogItem | undefined {
  return CATALOG.find((c) => c.id === id);
}

export function isFree(id: string): boolean {
  return catalogItem(id)?.price === 0;
}
