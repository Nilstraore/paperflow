/** Jeton d'injection de l'horloge, remplacée par une heure fixe en test. */
export const CLOCK = Symbol('CLOCK');

/** Donne l'heure actuelle. */
export type Clock = () => Date;

/**
 * Convertit un instant en date locale.
 *
 * À 20 h à Montréal, il est déjà demain en temps universel : sans fuseau, une facture du jour
 * pourrait passer pour une facture d'hier, ou l'inverse.
 *
 * @param instant moment à convertir
 * @param timeZone fuseau, par exemple `America/Toronto`
 * @returns la date au format AAAA-MM-JJ
 */
export function localDate(instant: Date, timeZone: string): string {
  // Le format suédois est justement AAAA-MM-JJ.
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(instant);
}
