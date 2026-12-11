import { describe, expect, it } from 'vitest';
import {
  RANKS_BY_STRENGTH,
  compareRanks,
  rankStrength,
  strongestRank,
  sortByStrength,
} from '../src/ordering';
import { card } from './helpers';

describe('ordre des valeurs', () => {
  it('va du 2 au 7 en ordre normal', () => {
    expect(RANKS_BY_STRENGTH).toEqual([2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 7]);
  });

  it('place le 7 au-dessus de l’As et le 2 tout en bas en ordre normal', () => {
    expect(compareRanks(7, 14, false)).toBeGreaterThan(0);
    expect(compareRanks(2, 3, false)).toBeLessThan(0);
    expect(compareRanks(8, 6, false)).toBeGreaterThan(0);
    expect(compareRanks(9, 9, false)).toBe(0);
  });

  it('inverse entièrement l’ordre en révolution', () => {
    expect(compareRanks(2, 3, true)).toBeGreaterThan(0);
    expect(compareRanks(7, 2, true)).toBeLessThan(0);
    expect(compareRanks(6, 8, true)).toBeGreaterThan(0);
  });

  it('désigne la carte la plus forte du moment', () => {
    expect(strongestRank(false)).toBe(7);
    expect(strongestRank(true)).toBe(2);
  });

  it('donne une force croissante de 0 à 12', () => {
    expect(rankStrength(2, false)).toBe(0);
    expect(rankStrength(7, false)).toBe(12);
    expect(rankStrength(7, true)).toBe(0);
  });

  it('trie une main de la plus faible à la plus forte', () => {
    const hand = [card(7), card(2), card(14), card(8, 'spades'), card(6)];
    expect(sortByStrength(hand, false).map((c) => c.rank)).toEqual([2, 6, 8, 14, 7]);
    expect(sortByStrength(hand, true).map((c) => c.rank)).toEqual([7, 14, 8, 6, 2]);
  });
});
