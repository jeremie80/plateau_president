import { describe, expect, it } from 'vitest';
import { passTurn, playCards } from '../src/round';
import { pass, play, roundWith, tryPlay } from './helpers';

const four = { a: [3, 9, 13], b: [4, 10, 13], c: [5, 11, 14], d: [6, 12, 14] } as const;
const fourHands = () =>
  roundWith({ a: [...four.a], b: [...four.b], c: [...four.c], d: [...four.d] });

describe('tour de jeu', () => {
  it('commence par le joueur désigné', () => {
    expect(fourHands().turn).toBe('a');
  });

  it('refuse un joueur dont ce n’est pas le tour', () => {
    expect(tryPlay(fourHands(), 'b', 4)).toMatchObject({
      ok: false,
      error: { code: 'NOT_YOUR_TURN' },
    });
    expect(passTurn(fourHands(), 'b')).toMatchObject({
      ok: false,
      error: { code: 'NOT_YOUR_TURN' },
    });
  });

  it('refuse des cartes que le joueur n’a pas, ou en double', () => {
    const round = fourHands();
    expect(playCards(round, 'a', ['inconnue'])).toMatchObject({
      ok: false,
      error: { code: 'CARDS_NOT_IN_HAND' },
    });
    const id = round.hands.a![0]!.id;
    expect(playCards(round, 'a', [id, id])).toMatchObject({
      ok: false,
      error: { code: 'CARDS_NOT_IN_HAND' },
    });
  });

  it('refuse une combinaison invalide', () => {
    expect(tryPlay(fourHands(), 'a', 3, 9)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_COMBINATION' },
    });
  });

  it('interdit au joueur qui ouvre le pli de passer', () => {
    expect(passTurn(fourHands(), 'a')).toMatchObject({
      ok: false,
      error: { code: 'LEADER_CANNOT_PASS' },
    });
  });

  it('retire les cartes jouées, pose la combinaison et passe au joueur suivant', () => {
    const round = play(fourHands(), 'a', 3);
    expect(round.hands.a!.map((c) => c.rank)).toEqual([9, 13]);
    expect(round.trick.current).toEqual({ kind: 'set', rank: 3, size: 1 });
    expect(round.trick.lastPlayerId).toBe('a');
    expect(round.turn).toBe('b');
  });

  it('refuse un coup plus faible avec une explication', () => {
    const round = play(fourHands(), 'a', 9);
    const result = tryPlay(round, 'b', 4);
    expect(result).toMatchObject({ ok: false, error: { code: 'TOO_WEAK' } });
    expect(result.ok ? '' : result.error.message).toContain('9');
  });

  it('autorise un joueur qui a passé à rejouer quand son tour revient', () => {
    let round = play(fourHands(), 'a', 3);
    round = pass(round, 'b');
    round = play(round, 'c', 5);
    round = play(round, 'd', 6);
    round = play(round, 'a', 9);
    expect(round.turn).toBe('b');
    round = play(round, 'b', 10);
    expect(round.trick.current).toMatchObject({ rank: 10 });
  });

  it('autorise à passer même quand on pourrait jouer', () => {
    expect(pass(play(fourHands(), 'a', 3), 'b').turn).toBe('c');
  });
});

describe('« ou rien »', () => {
  it('s’active sur une valeur égale et dure jusqu’à la fin du pli', () => {
    let round = roundWith({ a: [9, 2], b: [9, 3], c: [10, 4], d: [9, 5] });
    round = play(round, 'a', 9);
    round = play(round, 'b', 9);
    expect(round.trick.orNothingRank).toBe(9);
    expect(tryPlay(round, 'c', 10)).toMatchObject({
      ok: false,
      error: { code: 'MUST_MATCH_OR_PASS' },
    });
    round = pass(round, 'c');
    round = play(round, 'd', 9);
    expect(round.trick.orNothingRank).toBe(9);
  });

  it('disparaît au pli suivant', () => {
    let round = roundWith({ a: [9, 2], b: [9, 3], c: [10, 4], d: [6, 5] });
    round = play(round, 'a', 9);
    round = play(round, 'b', 9);
    round = pass(pass(pass(round, 'c'), 'd'), 'a');
    expect(round.trick.orNothingRank).toBeNull();
    expect(round.turn).toBe('b');
  });
});

describe('fin d’un pli', () => {
  it('par tour de passes : le dernier à avoir posé recommence', () => {
    let round = play(fourHands(), 'a', 3);
    round = play(round, 'b', 4);
    round = pass(pass(pass(round, 'c'), 'd'), 'a');
    expect(round.trick.current).toBeNull();
    expect(round.turn).toBe('b');
    expect(round.history.at(-1)).toEqual({ type: 'trickEnd', leaderId: 'b' });
  });

  it('ne se termine pas tant qu’un joueur n’a pas passé depuis la dernière pose', () => {
    let round = play(fourHands(), 'a', 3);
    round = pass(round, 'b');
    round = play(round, 'c', 5);
    round = pass(pass(round, 'd'), 'a');
    expect(round.trick.current).not.toBeNull();
    expect(round.turn).toBe('b');
  });

  it('immédiatement sur un 7 : le poseur recommence', () => {
    let round = roundWith({ a: [3, 4], b: [7, 5], c: [8, 9], d: [10, 11] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 7);
    expect(round.trick.current).toBeNull();
    expect(round.turn).toBe('b');
  });

  it('immédiatement sur plusieurs 7', () => {
    let round = roundWith({ a: [3, 3, 4], b: [7, 7, 5], c: [8, 9], d: [10, 11] });
    round = play(round, 'a', 3, 3);
    round = play(round, 'b', 7, 7);
    expect(round.turn).toBe('b');
    expect(round.trick.current).toBeNull();
  });
});

describe('sortie d’un joueur', () => {
  it('le retire du jeu : les tours le sautent', () => {
    let round = roundWith({ a: [3, 4], b: [5], c: [8, 9], d: [10, 11] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 5);
    expect(round.finished).toEqual(['b']);
    round = pass(round, 'c');
    round = pass(round, 'd');
    round = pass(round, 'a');
    // b est sorti : le joueur encore en jeu à sa gauche commence
    expect(round.turn).toBe('c');
  });

  it('transmet le droit de commencer à sa gauche quand il sort sur un 7', () => {
    let round = roundWith({ a: [3, 4], b: [7], c: [8, 9], d: [10, 11] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 7);
    expect(round.turn).toBe('c');
    expect(round.trick.current).toBeNull();
  });

  it('saute aussi les joueurs sortis pour trouver le suivant à gauche', () => {
    let round = roundWith({ a: [3, 4, 4], b: [5], c: [6], d: [10, 11] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 5);
    round = play(round, 'c', 6);
    round = pass(pass(round, 'd'), 'a');
    expect(round.turn).toBe('d');
  });
});

describe('fin de manche et classement', () => {
  it('se termine quand un seul joueur a encore des cartes, classé dernier', () => {
    let round = roundWith({ a: [3], b: [4], c: [5], d: [6, 2] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 4);
    round = play(round, 'c', 5);
    expect(round.phase).toBe('over');
    expect(round.ranking).toEqual(['a', 'b', 'c', 'd']);
    expect(round.turn).toBeNull();
  });

  it('classe dans l’ordre de sortie, sur plusieurs plis', () => {
    let round = roundWith({ a: [3, 13], b: [4, 14], c: [5, 8], d: [6, 9] });
    round = play(round, 'a', 3);
    round = play(round, 'b', 4);
    round = play(round, 'c', 5);
    round = play(round, 'd', 6);
    round = pass(round, 'a');
    round = play(round, 'b', 14);
    round = pass(pass(pass(round, 'c'), 'd'), 'a');
    // b est sorti, le pli passe à c
    expect(round.turn).toBe('c');
    round = play(round, 'c', 8);
    round = play(round, 'd', 9);
    expect(round.ranking).toEqual(['b', 'c', 'd', 'a']);
  });

  it('refuse toute action une fois la manche terminée', () => {
    let round = roundWith({ a: [3], b: [4], c: [5], d: [6, 2] });
    round = play(play(play(round, 'a', 3), 'b', 4), 'c', 5);
    expect(tryPlay(round, 'd', 6)).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
    expect(passTurn(round, 'd')).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
  });
});

describe('historique', () => {
  it('enregistre les coups et les passes', () => {
    const round = pass(play(fourHands(), 'a', 3), 'b');
    expect(round.history).toEqual([
      expect.objectContaining({
        type: 'play',
        playerId: 'a',
        combination: { kind: 'set', rank: 3, size: 1 },
      }),
      { type: 'pass', playerId: 'b' },
    ]);
  });
});
