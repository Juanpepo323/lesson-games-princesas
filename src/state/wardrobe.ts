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
  { id: 'sol', world: 'princesas', name: 'Sol', skin: '#f3cfb3', hair: '#e2b54f', hairStyle: 'long', eyes: '#4a2f1f', blurb: 'Guardiana del bosque.' },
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
  { id: 'aurora', slot: 'dress', name: 'Vestido aurora', price: 12, colors: ['#7fd6c2', '#7a5cc9'], description: 'Tornasolado, con estrellitas y cintas de luz.' },
  { id: 'rosa-brillo', slot: 'dress', name: 'Vestido rosa con moño', price: 12, colors: ['#f29cc2', '#d4558c'], description: 'Rosa con brillitos, corazones y un moño grande.' },
  { id: 'celeste-estrellas', slot: 'dress', name: 'Vestido celeste estrellado', price: 12, colors: ['#a9d4f2', '#c9d2dc'], description: 'Celeste con estrellas plateadas y zapatos que brillan.' },
  { id: 'exploradora', slot: 'dress', name: 'Vestido de exploradora', price: 12, colors: ['#9c7a4f', '#6b4a2b'], description: 'Capa con capucha, botas altas y brújula en el cinturón.' },
  // Coronas
  { id: 'head-none', slot: 'crown', name: 'Nada en la cabeza', price: 0, colors: ['#000000', '#000000'], world: 'both', description: 'Así, al natural.' },
  { id: 'bow', slot: 'crown', name: 'Moño', price: 2, colors: ['#d9534f', '#a33a37'], legacy: true, description: 'Un moño sencillo.' },
  { id: 'tiara', slot: 'crown', name: 'Tiara', price: 4, colors: ['#e6e6ef', '#a9abc4'], legacy: true, description: 'Plateada y liviana.' },
  { id: 'flowers-crown', slot: 'crown', name: 'Corona de flores', price: 7, colors: ['#f6c945', '#e27396'], description: 'Flores del jardín del castillo.' },
  { id: 'ruby', slot: 'crown', name: 'Corona de rubí', price: 9, colors: ['#f0c94a', '#c0233a'], legacy: true, description: 'Dorada con una piedra roja.' },
  { id: 'moon', slot: 'crown', name: 'Corona de luna', price: 14, colors: ['#f4e7a1', '#c4b35a'], legacy: true, description: 'Una media luna que brilla.' },
  { id: 'star', slot: 'crown', name: 'Corona estelar', price: 22, colors: ['#ffd84d', '#e09b00'], description: 'Hecha con estrellas ganadas.' },
  { id: 'sombrero-safari', slot: 'crown', world: 'both', name: 'Sombrero de safari', price: 6, colors: ['#e6d3a8', '#8a5a33'], description: 'Con cinturón de cuero y una pluma roja.' },
  { id: 'casco-piloto', slot: 'crown', world: 'both', name: 'Gorro de aviador', price: 10, colors: ['#a8683a', '#8fc3e0'], description: 'De cuero, con antiparras para volar.' },
  // Accesorios
  { id: 'none', slot: 'extra', name: 'Sin accesorio', price: 0, colors: ['#000000', '#000000'], legacy: true, world: 'both', description: 'Manos libres.' },
  { id: 'wand', slot: 'extra', name: 'Varita', price: 6, colors: ['#f6d55c', '#8e6bbf'], legacy: true, description: 'Con una estrella en la punta.' },
  { id: 'flowers', slot: 'extra', name: 'Ramo de flores', price: 8, colors: ['#f28cb1', '#5fa86a'], legacy: true, description: 'Para regalar.' },
  { id: 'bolso', slot: 'extra', world: 'both', name: 'Bolso de cuero', price: 5, colors: ['#a8683a', '#d9a83a'], description: 'Para guardar los tesoros del camino.' },
  { id: 'brujula', slot: 'extra', world: 'both', name: 'Brújula dorada', price: 7, colors: ['#d9a83a', '#2f6f8f'], description: 'Siempre sabe dónde queda el norte.' },
  { id: 'map', slot: 'extra', world: 'both', name: 'Mapa del tesoro', price: 10, colors: ['#e8d3a2', '#a6773c'], description: 'Marca dónde están las estrellas.' },
  { id: 'lantern', slot: 'extra', world: 'both', name: 'Farol', price: 13, colors: ['#ffcc55', '#5b4636'], description: 'Ilumina los pasillos del castillo y las cuevas.' },
  { id: 'buho', slot: 'extra', world: 'both', name: 'Buhito', price: 15, colors: ['#9a6b45', '#efe2c8'], description: 'Se posa en el hombro y mira todo con ojos grandes.' },
  { id: 'perro-capa', slot: 'extra', world: 'both', name: 'Perrito con capa', price: 20, colors: ['#d9a86a', '#d9453b'], description: 'Mueve la cola y tiene capa de héroe.' },
  { id: 'dragon', slot: 'extra', world: 'both', name: 'Dragoncito', price: 26, colors: ['#5fbf8f', '#2f7a56'], description: 'Pequeño, curioso y muy amable.' },

  // ── Superhéroes: nada violento. Mapa, farol y dragoncito sirven en los dos mundos ──
  // Trajes
  { id: 'pijama-capa', slot: 'dress', world: 'heroes', name: 'Pijama con capa de toalla', price: 0, colors: ['#9fb3c8', '#e0883a'], description: 'El primero de todos: pijama y una toalla de capa. Todo héroe empieza así.' },
  { id: 'traje-noche', slot: 'dress', world: 'heroes', name: 'Traje de la noche', price: 12, colors: ['#2d3570', '#151a42'], description: 'Azul profundo con estrellas: para patrullar de noche.' },
  { id: 'traje-rojo', slot: 'dress', world: 'heroes', name: 'Traje estrella', price: 12, colors: ['#d9453b', '#2d4f9e'], description: 'Rojo con una estrella dorada y capa azul.' },
  { id: 'traje-azul', slot: 'dress', world: 'heroes', name: 'Traje eléctrico', price: 12, colors: ['#3f7fe0', '#f2c230'], description: 'Azul con rayos dorados que chispean.' },
  { id: 'traje-volcan', slot: 'dress', world: 'heroes', name: 'Armadura volcánica', price: 12, colors: ['#3a3536', '#f2792e'], description: 'Roca negra con lava que brilla, y capa naranja.' },
  { id: 'traje-explorador', slot: 'dress', world: 'heroes', name: 'Traje de explorador', price: 12, colors: ['#c9b48a', '#6f7a45'], description: 'Hombreras, rodilleras y cinturón con herramientas.' },
  // Máscaras y cascos
  { id: 'antifaz', slot: 'crown', world: 'heroes', name: 'Antifaz de tela', price: 4, colors: ['#2b2b3a', '#d9453b'], description: 'Con tiras que flamean al correr.' },
  { id: 'antifaz-carton', slot: 'crown', world: 'heroes', name: 'Antifaz de cartón', price: 3, colors: ['#c9a273', '#f2c230'], description: 'Hecho a mano, con estrellas y rayos pintados.' },
  { id: 'vincha-rayo', slot: 'crown', world: 'heroes', name: 'Vincha del rayo', price: 5, colors: ['#f2c230', '#d99a1a'], description: 'Amarilla, con un rayo que chispea.' },
  { id: 'casco-estelar', slot: 'crown', world: 'heroes', name: 'Casco alado', price: 22, colors: ['#ffd84d', '#e09b00'], description: 'Dorado, con alas y una estrella.' },
  // Equipo
  { id: 'robot', slot: 'extra', world: 'heroes', name: 'Robot ayudante', price: 18, colors: ['#9fb4c7', '#4c6a85'], description: 'Sabe contar hasta un millón.' },
  { id: 'comunicador', slot: 'extra', world: 'heroes', name: 'Comunicador de muñeca', price: 9, colors: ['#9fb4c7', '#5ec8f0'], description: 'Muestra un mapa de luz para la misión.' },
];

/** Conjunto inicial de las princesas: solo el vestido remendado. */
export const DEFAULT_OUTFIT: Record<Slot, string> = { dress: 'lilac', crown: 'head-none', extra: 'none' };
export const DEFAULT_OUTFITS: Record<World, Record<Slot, string>> = {
  princesas: DEFAULT_OUTFIT,
  heroes: { dress: 'pijama-capa', crown: 'head-none', extra: 'none' },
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
