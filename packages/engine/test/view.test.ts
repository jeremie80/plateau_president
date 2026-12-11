import { describe, expect, it } from 'vitest';
import { applyAction, createGame, endGame, startNextRound, type GameState } from '../src/game';
import { timeoutActions } from '../src/timeout';
import { HISTORY_LIMIT, projectForPlayer } from '../src/view';
import { NO_VARIANTS } from '../src/variants';
import { seededRng, unwrap } from './helpers';

const rules = { rounds: 3, deckCount: 1, variants: { ...NO_VARIANTS, runs: true } };
const players = ['ana', 'bob', 'cleo', 'dan'];

function step(game: GameState): GameState {
  return unwrap(applyAction(game, timeoutActions(game)[0]!));
}

describe('vue d’un joueur', () => {
  it('contient sa main triée, et seulement le nombre de cartes des autres', () => {
    const game = createGame(players, rules, seededRng(3));
    const view = projectForPlayer(game, 'ana');
    expect(view.hand.map((c) => c.id).sort()).toEqual(
      game.round.hands.ana!.map((c) => c.id).sort(),
    );
    const order = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 7];
    const strengths = view.hand.map((c) => order.indexOf(c.rank));
    expect(strengths).toEqual([...strengths].sort((a, b) => a - b));
    for (const seat of view.seats) expect(seat.cardCount).toBe(game.round.hands[seat.id]!.length);
  });

  it('ne divulgue aucune carte non jouée d’un autre joueur', () => {
    const game = step(step(createGame(players, rules, seededRng(3))));
    const serialized = JSON.stringify(projectForPlayer(game, 'ana'));
    for (const id of players.filter((p) => p !== 'ana')) {
      for (const card of game.round.hands[id]!) expect(serialized).not.toContain(`"${card.id}"`);
    }
  });

  it('indique le tour, les passes, l’ouvreur et le « ou rien »', () => {
    let game = createGame(players, rules, seededRng(3));
    game = step(step(game));
    const view = projectForPlayer(game, 'ana');
    const passer = game.round.trick.passed[0];
    expect(view.seats.find((s) => s.id === passer)?.hasPassed).toBe(true);
    expect(view.seats.find((s) => s.id === game.round.turn)?.isTurn).toBe(true);
    expect(view.trick.current).toEqual(game.round.trick.current);
    expect(view.trick.lastPlayerId).toBe(game.round.trick.lastPlayerId);
    expect(view.trick.cards).toHaveLength(1);
    expect(view.trick.orNothingRank).toBeNull();
    expect(view.revolution).toBe(false);
    expect(view.variants.runs).toBe(true);
  });

  it('limite l’historique aux derniers coups', () => {
    let game = createGame(players, rules, seededRng(3));
    for (let i = 0; i < 40 && game.status === 'inRound'; i += 1) game = step(game);
    expect(projectForPlayer(game, 'ana').history.length).toBeLessThanOrEqual(HISTORY_LIMIT);
  });

  it('affiche les titres de la manche précédente, puis les résultats', () => {
    let game = createGame(players, rules, seededRng(3));
    expect(projectForPlayer(game, 'ana').seats.every((s) => s.title === null)).toBe(true);
    while (game.status === 'inRound') game = step(game);
    game = startNextRound(game, seededRng(4));
    const view = projectForPlayer(game, 'ana');
    const president = game.results[0]!.ranking[0];
    expect(view.seats.find((s) => s.id === president)?.title).toBe('president');
    expect(view.results).toHaveLength(1);
    expect(view.roundNumber).toBe(2);
    expect(view.totalRounds).toBe(3);
  });

  it('pendant l’échange : seul le donneur voit ce qu’il doit rendre, seuls les concernés voient les cartes échangées', () => {
    let game = createGame(players, rules, seededRng(3));
    while (game.status === 'inRound') game = step(game);
    game = startNextRound(game, seededRng(4));
    const [president, vice, viceTdc, tdc] = game.results[0]!.ranking as [
      string,
      string,
      string,
      string,
    ];
    const presidentView = projectForPlayer(game, president);
    expect(presidentView.exchange?.mustGive).toBe(2);
    expect(presidentView.exchange?.myTransfers).toEqual([
      expect.objectContaining({ fromId: tdc, toId: president }),
    ]);
    expect(projectForPlayer(game, vice).exchange?.mustGive).toBe(1);
    expect(projectForPlayer(game, tdc).exchange?.mustGive).toBeNull();
    expect(projectForPlayer(game, viceTdc).exchange?.myTransfers).toHaveLength(1);
    expect(projectForPlayer(game, tdc).exchange?.waitingFor).toEqual([president, vice]);
  });

  it('indique une partie arrêtée par l’hôte', () => {
    const game = createGame(players, rules, seededRng(3));
    expect(projectForPlayer(game, 'ana').endedEarly).toBe(false);
    expect(projectForPlayer(endGame(game), 'ana').endedEarly).toBe(true);
  });

  it('donne une main vide à un identifiant inconnu', () => {
    expect(projectForPlayer(createGame(players, rules, seededRng(3)), 'zoe').hand).toEqual([]);
  });

  it('n’a pas d’état d’échange en première manche', () => {
    expect(projectForPlayer(createGame(players, rules, seededRng(3)), 'ana').exchange).toBeNull();
  });
});
