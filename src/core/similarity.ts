/**
 * Similitud de texto usada para respuestas habladas.
 *
 *   distancia = Damerau-Levenshtein restringida (OSA): inserción, borrado,
 *               sustitución y transposición de dos caracteres adyacentes, costo 1.
 *   similitud = (longitud_máxima − distancia) / longitud_máxima
 *
 * Es similitud de CARACTERES sobre la transcripción normalizada.
 * No es parecido acústico, ni probabilidad, ni nota de pronunciación.
 */
export const SPOKEN_THRESHOLD = 0.7;

export function osaDistance(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2][j - 2] + 1);
      }
      d[i][j] = v;
    }
  }
  return d[n][m];
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  if (max === 0) return 1;
  return (max - osaDistance(a, b)) / max;
}

export type EditKind = 'none' | 'onset-substitution' | 'onset-deletion' | 'other';

/**
 * Clasifica una diferencia de UNA edición en palabras cortas para la regla de pares mínimos:
 *  - cambio de la primera letra (gato→pato, cat→hat): par mínimo → incorrecto;
 *  - primera letra perdida (gato→ato): posible corte de inicio → «no entendido».
 */
export function classifySingleEdit(heard: string, target: string): EditKind {
  if (heard === target) return 'none';
  // Misma longitud y distinta primera letra: sustitución o transposición en el inicio (anda/nada).
  if (heard.length === target.length && heard[0] !== target[0]) return 'onset-substitution';
  if (heard.length === target.length - 1 && heard === target.slice(1)) return 'onset-deletion';
  return 'other';
}
