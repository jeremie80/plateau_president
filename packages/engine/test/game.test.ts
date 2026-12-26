import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards';
import { applyAction, createGame, endGame, startNextRound, type GameState } from '../src/game';
import { timeoutActions } from '../src/timeout';
import { NO_VARIANTS } from '../src/variants';
import { seededRng, unwrap } from './helpers';

const rules = { rounds: 2, deckCount: 1, variants: NO_VARIANTS };
const players = ['ana', 'bob', 'cleo', 'dan'];

/** Fait jouer la partie au plus simple : l'ouvreur pose sa plus petite carte, les autres passent. */
function playRoundToEnd(game: GameState): GameState {
  let current = game;
  for (let guard = 0; guard < 1000 && current.status === 'inRound'; guard += 1) {
    const [action] = timeoutActions(current);
    current = unwrap(applyAction(current, action!));
  }
  return current;
}

const holdsQueenOfHearts = (hand: readonly Card[]) =>
  hand.some((c) => c.rank === 12 && c.suit === 'hearts');

describe('création de la partie', () => {
  it('tire les places au sort parmi les joueurs', () => {
    const game = createGame(players, rules, seededRng(1));
    expect([...game.seats].sort()).toEqual([...players].sort());
    const orders = new Set(
      [1, 2, 3, 4, 5, 6].map((s) => createGame(players, rules, seededRng(s)).seats.join()),
    );
    expect(orders.size).toBeGreaterThan(1);
  });

  it('distribue toutes les cartes et commence sans échange', () => {
    const game = createGame(players, rules, seededRng(1));
    expect(Object.values(game.round.hands).flat()).toHaveLength(52);
    expect(game.round.phase).toBe('playing');
    expect(game.roundNumber).toBe(1);
    expect(game.status).toBe('inRound');
  });

  it('fait commencer le détenteur de la Dame de cœur', () => {
    for (const seed of [1, 2, 3, 4]) {
      const game = createGame(players, rules, seededRng(seed));
      expect(holdsQueenOfHearts(game.round.hands[game.round.turn!]!)).toBe(true);
    }
  });

  it('avec plusieurs jeux, tire au sort parmi les détenteurs d’une Dame de cœur', () => {
    const eight = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const starters = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      const game = createGame(eight, { ...rules, deckCount: 2 }, seededRng(seed));
      const starter = game.round.turn!;
      expect(holdsQueenOfHearts(game.round.hands[starter]!)).toBe(true);
      const holders = eight.filter((id) => holdsQueenOfHearts(game.round.hands[id]!));
      if (holders.length === 2) starters.add(holders.indexOf(starter) === 0 ? 'premier' : 'second');
    }
    expect(starters).toEqual(new Set(['premier', 'second']));
  });

  it('refuse un nombre de joueurs hors limites', () => {
    expect(() => createGame(['a', 'b', 'c'], rules, seededRng(1))).toThrow();
  });
});

describe('déroulement de la partie', () => {
  it('enregistre le classement et les titres à la fin d’une manche', () => {
    const game = playRoundToEnd(createGame(players, rules, seededRng(5)));
    expect(game.status).toBe('roundOver');
    expect(game.results).toHaveLength(1);
    const [result] = game.results;
    expect(result!.ranking).toHaveLength(4);
    expect(result!.titles[result!.ranking[0]!]).toBe('president');
    expect(result!.titles[result!.ranking[3]!]).toBe('trouDuCul');
  });

  it('commence la manche suivante par l’échange puis par le Trou du cul', () => {
    let game = playRoundToEnd(createGame(players, rules, seededRng(5)));
    const ranking = game.results[0]!.ranking;
    game = startNextRound(game, seededRng(6));
    expect(game.roundNumber).toBe(2);
    expect(game.status).toBe('inRound');
    expect(game.round.phase).toBe('exchange');
    for (const action of timeoutActions(game)) game = unwrap(applyAction(game, action));
    expect(game.round.phase).toBe('reveal');
    expect(timeoutActions(game).map((a) => a.type)).toEqual(['ready', 'ready', 'ready', 'ready']);
    for (const action of timeoutActions(game)) game = unwrap(applyAction(game, action));
    expect(game.round.phase).toBe('playing');
    expect(game.round.turn).toBe(ranking[3]);
  });

  it('se termine après la dernière manche', () => {
    let game = playRoundToEnd(createGame(players, rules, seededRng(5)));
    game = startNextRound(game, seededRng(6));
    for (let i = 0; i < 2; i += 1) {
      for (const action of timeoutActions(game)) game = unwrap(applyAction(game, action));
    }
    game = playRoundToEnd(game);
    expect(game.status).toBe('gameOver');
    expect(game.results).toHaveLength(2);
    expect(() => startNextRound(game, seededRng(7))).toThrow();
  });

  it('refuse de lancer une manche suivante pendant une manche', () => {
    expect(() => startNextRound(createGame(players, rules, seededRng(5)), seededRng(1))).toThrow();
  });

  it('refuse un joueur inconnu', () => {
    const game = createGame(players, rules, seededRng(5));
    expect(applyAction(game, { type: 'pass', playerId: 'zoe' })).toMatchObject({
      ok: false,
      error: { code: 'UNKNOWN_PLAYER' },
    });
  });

  it('propage le refus d’un coup invalide avec son explication', () => {
    const game = createGame(players, rules, seededRng(5));
    const other = game.seats.find((id) => id !== game.round.turn)!;
    expect(
      applyAction(game, {
        type: 'play',
        playerId: other,
        cardIds: [game.round.hands[other]![0]!.id],
      }),
    ).toMatchObject({
      ok: false,
      error: { code: 'NOT_YOUR_TURN' },
    });
    expect(
      applyAction(game, { type: 'pass', playerId: game.round.turn!, automatic: true }),
    ).toMatchObject({
      ok: false,
      error: { code: 'LEADER_CANNOT_PASS' },
    });
    expect(applyAction(game, { type: 'giveBack', playerId: other, cardIds: [] })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
  });

  it('refuse toute action quand la manche est finie', () => {
    const game = playRoundToEnd(createGame(players, rules, seededRng(5)));
    expect(applyAction(game, { type: 'pass', playerId: 'ana' })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
  });
});

describe('délai de jeu dépassé', () => {
  it('l’ouvreur pose automatiquement sa carte la plus faible', () => {
    const game = createGame(players, rules, seededRng(5));
    const leader = game.round.turn!;
    const [action] = timeoutActions(game);
    expect(action).toMatchObject({ type: 'play', playerId: leader });
    const played = game.round.hands[leader]!.find(
      (c) => c.id === (action as { cardIds: readonly string[] }).cardIds[0],
    );
    const weakest = Math.min(
      ...game.round.hands[leader]!.map((c) =>
        [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 7].indexOf(c.rank),
      ),
    );
    expect([2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 7].indexOf(played!.rank)).toBe(weakest);
  });

  it('les autres joueurs passent automatiquement, et l’historique le signale', () => {
    let game = createGame(players, rules, seededRng(5));
    game = unwrap(applyAction(game, timeoutActions(game)[0]!));
    const [action] = timeoutActions(game);
    expect(action).toEqual({ type: 'pass', playerId: game.round.turn, automatic: true });
    game = unwrap(applyAction(game, action!));
    expect(game.round.history.at(-1)).toMatchObject({ type: 'pass', automatic: true });
  });

  it('pendant l’échange, chaque donneur rend ses cartes les plus faibles', () => {
    let game = playRoundToEnd(createGame(players, rules, seededRng(5)));
    game = startNextRound(game, seededRng(6));
    const actions = timeoutActions(game);
    expect(actions).toEqual([
      expect.objectContaining({ type: 'giveBack', playerId: game.results[0]!.ranking[0] }),
      expect.objectContaining({ type: 'giveBack', playerId: game.results[0]!.ranking[1] }),
    ]);
    expect((actions[0] as { cardIds: readonly string[] }).cardIds).toHaveLength(2);
  });

  it('ne propose rien hors d’une manche en cours', () => {
    expect(timeoutActions(playRoundToEnd(createGame(players, rules, seededRng(5))))).toEqual([]);
  });
});

describe('arrêt anticipé de la partie', () => {
  it('abandonne la manche en cours et termine la partie avec les manches déjà jouées', () => {
    let game = playRoundToEnd(createGame(players, { ...rules, rounds: 3 }, seededRng(5)));
    game = startNextRound(game, seededRng(6));
    const ended = endGame(game);
    expect(ended.status).toBe('gameOver');
    expect(ended.endedEarly).toBe(true);
    expect(ended.results).toEqual(game.results);
    expect(ended.round.phase).toBe('over');
    expect(ended.round.turn).toBeNull();
  });

  it('refuse ensuite toute action de jeu', () => {
    const ended = endGame(createGame(players, rules, seededRng(5)));
    expect(applyAction(ended, { type: 'pass', playerId: 'ana' })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
  });

  it('peut intervenir entre deux manches', () => {
    const game = playRoundToEnd(createGame(players, { ...rules, rounds: 3 }, seededRng(5)));
    expect(endGame(game)).toMatchObject({ status: 'gameOver', endedEarly: true });
  });

  it('ne change rien à une partie déjà terminée normalement', () => {
    let game = playRoundToEnd(createGame(players, { ...rules, rounds: 1 }, seededRng(5)));
    expect(game.endedEarly).toBe(false);
    game = endGame(game);
    expect(game.endedEarly).toBe(false);
  });
});
