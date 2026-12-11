import type { Card, Rank } from './cards';

export const RANKS_BY_STRENGTH: readonly Rank[] = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 7];

const MAX_STRENGTH = RANKS_BY_STRENGTH.length - 1;

/** Position dans l'ordre de jeu, indépendamment de la révolution (sert à détecter les suites). */
export function basePosition(rank: Rank): number {
  return RANKS_BY_STRENGTH.indexOf(rank);
}

export function rankStrength(rank: Rank, revolution: boolean): number {
  const position = basePosition(rank);
  return revolution ? MAX_STRENGTH - position : position;
}

export function compareRanks(a: Rank, b: Rank, revolution: boolean): number {
  return rankStrength(a, revolution) - rankStrength(b, revolution);
}

export function strongestRank(revolution: boolean): Rank {
  return revolution ? 2 : 7;
}

export function sortByStrength(cards: readonly Card[], revolution: boolean): Card[] {
  return [...cards].sort((a, b) => compareRanks(a.rank, b.rank, revolution));
}
