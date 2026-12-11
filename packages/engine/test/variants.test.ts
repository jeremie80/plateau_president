import { describe, expect, it } from 'vitest';
import type { Rank } from '../src/cards';
import { pass, play, roundWith, tryPlay } from './helpers';

describe('variante Révolution', () => {
  const hands = (): Record<string, Rank[]> => ({
    a: [9, 9, 9, 9, 3],
    b: [8, 10, 4],
    c: [5, 6, 12],
    d: [11, 13, 14],
  });

  it('activée : un carré inverse l’ordre jusqu’à la fin de la manche', () => {
    let round = roundWith(hands(), { variants: { revolution: true } });
    round = play(round, 'a', 9, 9, 9, 9);
    expect(round.revolution).toBe(true);
    expect(round.history).toContainEqual({ type: 'revolution', active: true });
    round = pass(pass(pass(round, 'b'), 'c'), 'd');
    round = play(round, 'a', 3);
    expect(tryPlay(round, 'b', 4)).toMatchObject({ ok: false, error: { code: 'TOO_WEAK' } });
    expect(tryPlay(round, 'b', 8).ok).toBe(false);
  });

  it('activée : en révolution, un 2 termine le pli et plus un 7', () => {
    let round = roundWith(
      { a: [9, 9, 9, 9, 3], b: [2, 4], c: [7, 6], d: [11, 13] },
      { variants: { revolution: true } },
    );
    round = play(round, 'a', 9, 9, 9, 9);
    round = pass(pass(pass(round, 'b'), 'c'), 'd');
    round = play(round, 'a', 3);
    round = play(round, 'b', 2);
    expect(round.trick.current).toBeNull();
    expect(round.turn).toBe('b');
  });

  it('activée : le carré suivant rétablit l’ordre normal', () => {
    let round = roundWith(
      { a: [9, 9, 9, 9, 3], b: [8, 8, 8, 8, 4], c: [5, 6], d: [11, 13] },
      { variants: { revolution: true } },
    );
    round = play(round, 'a', 9, 9, 9, 9);
    round = play(round, 'b', 8, 8, 8, 8);
    expect(round.revolution).toBe(false);
  });

  it('désactivée : un carré ne change pas l’ordre', () => {
    const round = play(roundWith(hands()), 'a', 9, 9, 9, 9);
    expect(round.revolution).toBe(false);
  });
});

describe('variante Interdit de finir sur la carte la plus forte', () => {
  it('activée : finir sur un 7 classe directement Trou du cul', () => {
    let round = roundWith(
      { a: [3, 4], b: [7], c: [5, 6], d: [8, 9] },
      { variants: { forbiddenFinish: true } },
    );
    round = play(round, 'a', 3);
    round = play(round, 'b', 7);
    expect(round.penalized).toEqual(['b']);
    expect(round.finished).toEqual([]);
    expect(round.history).toContainEqual({ type: 'finished', playerId: 'b', penalized: true });
    expect(round.turn).toBe('c');
    round = play(round, 'c', 5);
    round = play(round, 'd', 8);
    round = pass(pass(round, 'a'), 'c');
    round = play(round, 'd', 9);
    round = pass(pass(round, 'a'), 'c');
    round = play(round, 'a', 4);
    // c garde des cartes mais passe avant le Trou du cul pénalisé
    expect(round.ranking).toEqual(['d', 'a', 'c', 'b']);
  });

  it('activée : avec plusieurs pénalisés, le dernier à avoir fini ainsi est le plus mal classé', () => {
    let round = roundWith(
      { a: [3, 13], b: [7], c: [7], d: [8, 9], e: [10, 11] },
      { variants: { forbiddenFinish: true } },
    );
    round = play(round, 'a', 3);
    round = play(round, 'b', 7);
    round = play(round, 'c', 7);
    expect(round.penalized).toEqual(['b', 'c']);
    round = play(round, 'd', 8);
    round = play(round, 'e', 10);
    round = play(round, 'a', 13);
    round = pass(pass(round, 'd'), 'e');
    round = play(round, 'd', 9);
    expect(round.ranking).toEqual(['a', 'd', 'e', 'b', 'c']);
  });

  it('activée : finir avec une combinaison sans la carte la plus forte reste normal', () => {
    let round = roundWith(
      { a: [3, 4], b: [14], c: [5, 6], d: [8, 9] },
      { variants: { forbiddenFinish: true } },
    );
    round = play(round, 'a', 3);
    round = play(round, 'b', 14);
    expect(round.finished).toEqual(['b']);
    expect(round.penalized).toEqual([]);
  });

  it('activée : en révolution, c’est finir sur un 2 qui est interdit', () => {
    let round = roundWith(
      { a: [9, 9, 9, 9, 13], b: [2], c: [7, 6], d: [8, 11] },
      { variants: { forbiddenFinish: true, revolution: true } },
    );
    round = play(round, 'a', 9, 9, 9, 9);
    round = pass(pass(pass(round, 'b'), 'c'), 'd');
    round = play(round, 'a', 13);
    round = play(round, 'b', 2);
    expect(round.penalized).toEqual(['b']);
  });

  it('activée : finir sur un 7 en révolution est permis', () => {
    const base = roundWith(
      { a: [3, 4], b: [7], c: [2, 6], d: [8, 11] },
      { leader: 'b', variants: { forbiddenFinish: true, revolution: true } },
    );
    const round = play({ ...base, revolution: true }, 'b', 7);
    expect(round.finished).toEqual(['b']);
    expect(round.penalized).toEqual([]);
  });

  it('désactivée : finir sur un 7 est permis', () => {
    let round = roundWith({ a: [3, 4], b: [7], c: [5, 6], d: [8, 9] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 7);
    expect(round.finished).toEqual(['b']);
    expect(round.penalized).toEqual([]);
  });
});

describe('variante Carré coupe tout', () => {
  it('activée : un carré se pose sur n’importe quoi et termine le pli', () => {
    let round = roundWith(
      { a: [14, 2], b: [3, 3, 3, 3, 4], c: [5, 6], d: [8, 9] },
      { variants: { squareCutsAll: true } },
    );
    round = play(round, 'a', 14);
    round = play(round, 'b', 3, 3, 3, 3);
    expect(round.trick.current).toBeNull();
    expect(round.turn).toBe('b');
  });

  it('désactivée : un carré ne peut pas couper un As seul', () => {
    let round = roundWith({ a: [14, 2], b: [3, 3, 3, 3, 4], c: [5, 6], d: [8, 9] });
    round = play(round, 'a', 14);
    expect(tryPlay(round, 'b', 3, 3, 3, 3).ok).toBe(false);
  });
});

describe('variante Suites', () => {
  it('activée : on ouvre avec une suite et on la recouvre par une suite plus forte', () => {
    let round = roundWith(
      { a: [3, 4, 5, 13], b: [4, 5, 6, 2], c: [8, 9, 10], d: [11, 12, 14] },
      { variants: { runs: true } },
    );
    round = play(round, 'a', 3, 4, 5);
    round = play(round, 'b', 4, 5, 6);
    expect(round.trick.current).toMatchObject({ kind: 'run', length: 3 });
    expect(tryPlay(round, 'c', 8, 9, 10).ok).toBe(true);
  });

  it('activée : une suite qui finit par le 7 termine le pli', () => {
    let round = roundWith(
      { a: [3, 4, 5, 2], b: [13, 14, 7, 6], c: [8, 9, 10], d: [11, 12, 14] },
      { variants: { runs: true } },
    );
    round = play(round, 'a', 3, 4, 5);
    round = play(round, 'b', 13, 14, 7);
    expect(round.trick.current).toBeNull();
    expect(round.turn).toBe('b');
  });

  it('désactivée : une suite est refusée', () => {
    const round = roundWith({ a: [3, 4, 5, 2], b: [4], c: [8], d: [11] });
    expect(tryPlay(round, 'a', 3, 4, 5)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_COMBINATION' },
    });
  });
});
