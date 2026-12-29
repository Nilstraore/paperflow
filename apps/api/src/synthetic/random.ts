/** Suite de nombres pseudo-aléatoires entre 0 et 1. */
export type Random = () => number;

/**
 * Crée une suite reproductible (algorithme mulberry32). `Math.random` ne permet pas de choisir la
 * graine : le jeu serait différent à chaque génération.
 *
 * @param seed graine ; la même donne toujours la même suite
 */
export function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Choisit un élément. */
export function pick<T>(random: Random, items: readonly [T, ...T[]]): T {
  return items[Math.floor(random() * items.length)] ?? items[0];
}

/** Choisit un entier entre `min` et `max`, bornes comprises. */
export function integer(random: Random, min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1));
}
