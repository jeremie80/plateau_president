/** Renvoie un nombre dans [0, 1). Injecté pour rendre le moteur déterministe en test. */
export type Rng = () => number;

export function randomIndex(length: number, rng: Rng): number {
  return Math.floor(rng() * length);
}
