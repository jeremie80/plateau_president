import { describe, expect, it } from 'vitest';
import { titlesFromRanking } from '../src/titles';

describe('titres de fin de manche', () => {
  it('avec 4 joueurs : pas de Neutre', () => {
    expect(titlesFromRanking(['a', 'b', 'c', 'd'])).toEqual({
      a: 'president',
      b: 'vicePresident',
      c: 'viceTrouDuCul',
      d: 'trouDuCul',
    });
  });

  it('avec 6 joueurs : les deux du milieu sont Neutres', () => {
    expect(titlesFromRanking(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual({
      a: 'president',
      b: 'vicePresident',
      c: 'neutral',
      d: 'neutral',
      e: 'viceTrouDuCul',
      f: 'trouDuCul',
    });
  });
});
