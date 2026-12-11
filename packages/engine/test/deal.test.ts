import { describe, expect, it } from 'vitest';
import { defaultDeckCount, dealCards, shuffle } from '../src/deal';
import { seededRng } from './helpers';

const players = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe('nombre de jeux par défaut', () => {
  it.each([
    [4, 1],
    [6, 1],
    [7, 2],
    [12, 2],
    [13, 3],
    [15, 3],
  ])('%i joueurs → %i jeu(x)', (count, decks) => {
    expect(defaultDeckCount(count)).toBe(decks);
  });

  it('refuse un nombre de joueurs hors de 4 à 15', () => {
    expect(() => defaultDeckCount(3)).toThrow();
    expect(() => defaultDeckCount(16)).toThrow();
  });
});

describe('distribution', () => {
  it.each([
    [1, 5, 52],
    [2, 9, 104],
    [3, 14, 156],
  ])('avec %i jeu(x) et %i joueurs distribue les %i cartes', (decks, playerCount, total) => {
    const hands = dealCards(players(playerCount), decks, seededRng(1));
    const all = Object.values(hands).flat();
    expect(all).toHaveLength(total);
    expect(new Set(all.map((c) => c.id)).size).toBe(total);
  });

  it.each([
    [1, 5],
    [2, 9],
    [3, 14],
  ])('avec %i jeu(x) et %i joueurs, les mains diffèrent d’au plus une carte', (decks, n) => {
    const sizes = Object.values(dealCards(players(n), decks, seededRng(7))).map((h) => h.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it('contient chaque carte autant de fois qu’il y a de jeux', () => {
    const all = Object.values(dealCards(players(4), 2, seededRng(3))).flat();
    const queensOfHearts = all.filter((c) => c.rank === 12 && c.suit === 'hearts');
    expect(queensOfHearts).toHaveLength(2);
  });

  it('donne une main à chaque joueur', () => {
    expect(Object.keys(dealCards(players(4), 1, seededRng(2))).sort()).toEqual(players(4));
  });

  it('dépend du générateur aléatoire (déterministe pour une même graine)', () => {
    const a = dealCards(players(4), 1, seededRng(42));
    const b = dealCards(players(4), 1, seededRng(42));
    const c = dealCards(players(4), 1, seededRng(43));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });
});

describe('mélange', () => {
  it('conserve tous les éléments sans modifier l’entrée', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const result = shuffle(input, seededRng(9));
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...result].sort()).toEqual(input);
  });
});
