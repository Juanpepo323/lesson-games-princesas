/**
 * Personajes y catálogo del vestidor. Los IDs de la base se conservan tal cual
 * (en especial `lilac` = vestido remendado inicial, `bow` y `none`).
 * Ver docs/MIGRACION.md para la tabla de IDs heredados.
 */
export type DollId = 'luna' | 'mila' | 'sol';
export type Slot = 'dress' | 'crown' | 'extra';

export interface Doll { id: DollId; name: string; skin: string; hair: string; hairStyle: 'long' | 'curly' | 'braids'; eyes: string; blurb: string }

export const DOLLS: Doll[] = [
  { id: 'luna', name: 'Luna', skin: '#f1c7a5', hair: '#3b2a4a', hairStyle: 'long', eyes: '#3d2b1f', blurb: 'Exploradora de estrellas.' },
  { id: 'mila', name: 'Mila', skin: '#c68a5e', hair: '#1f1510', hairStyle: 'curly', eyes: '#2a1a10', blurb: 'Inventora de mapas.' },
  { id: 'sol', name: 'Sol', skin: '#8d5a3b', hair: '#2b1a12', hairStyle: 'braids', eyes: '#1d120c', blurb: 'Guardiana del bosque.' },
];

export interface CatalogItem {
  id: string;
  slot: Slot;
  name: string;
  price: number;
  /** Colores principales para el dibujo SVG. */
  colors: [string, string];
  /** Viene de la base (precio y nombre heredados). */
  legacy?: boolean;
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
  { id: 'none', slot: 'extra', name: 'Sin accesorio', price: 0, colors: ['#000000', '#000000'], legacy: true, description: 'Manos libres.' },
  { id: 'wand', slot: 'extra', name: 'Varita', price: 6, colors: ['#f6d55c', '#8e6bbf'], legacy: true, description: 'Con una estrella en la punta.' },
  { id: 'flowers', slot: 'extra', name: 'Ramo de flores', price: 8, colors: ['#f28cb1', '#5fa86a'], legacy: true, description: 'Para regalar.' },
  { id: 'map', slot: 'extra', name: 'Mapa del tesoro', price: 10, colors: ['#e8d3a2', '#a6773c'], description: 'Marca dónde están las estrellas.' },
  { id: 'bag', slot: 'extra', name: 'Bolso', price: 11, colors: ['#9b6a43', '#5e3d22'], legacy: true, description: 'Para llevar libros y frutas.' },
  { id: 'lantern', slot: 'extra', name: 'Farol', price: 13, colors: ['#ffcc55', '#5b4636'], description: 'Ilumina los pasillos del castillo.' },
  { id: 'owl', slot: 'extra', name: 'Lechuza amiga', price: 18, colors: ['#b08a5a', '#6d5232'], description: 'Sabe leer de noche.' },
  { id: 'dragon', slot: 'extra', name: 'Dragoncito', price: 26, colors: ['#5fbf8f', '#2f7a56'], description: 'Pequeño, curioso y muy amable.' },
];

export const DEFAULT_OUTFIT: Record<Slot, string> = { dress: 'lilac', crown: 'bow', extra: 'none' };

export function catalogItem(id: string): CatalogItem | undefined {
  return CATALOG.find((c) => c.id === id);
}

export function isFree(id: string): boolean {
  return catalogItem(id)?.price === 0;
}
