import { describe, expect, it } from 'vitest';
import { applyAction, createGame, endGame, startNextRound, type GameState } from '../src/game';
import { timeoutActions } from '../src/timeout';
import { HISTORY_LIMIT, projectForPlayer } from '../src/view';
import { NO_VARIANTS } from '../src/variants';
import { play, roundWith, seededRng, unwrap } from './helpers';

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

  describe('rôle gagné dans la manche en cours', () => {
    it('est inconnu tant que personne n’est sorti', () => {
      const game = createGame(players, rules, seededRng(3));
      expect(projectForPlayer(game, 'ana').seats.every((s) => s.earnedTitle === null)).toBe(true);
    });

    it('est connu dès qu’un joueur sort normalement, selon son rang de sortie', () => {
      let game = createGame(players, rules, seededRng(3));
      while (game.round.finished.length < 2 && game.status === 'inRound') game = step(game);
      const [first, second] = game.round.finished;
      const seats = projectForPlayer(game, 'ana').seats;
      expect(seats.find((s) => s.id === first)?.earnedTitle).toBe('president');
      expect(seats.find((s) => s.id === second)?.earnedTitle).toBe('vicePresident');
      const stillPlaying = seats.filter((s) => !game.round.finished.includes(s.id));
      expect(stillPlaying.every((s) => s.earnedTitle === null)).toBe(true);
    });

    it('reste inconnu pour un pénalisé, sans décaler le rang des sortis normaux', () => {
      const base = createGame(players, rules, seededRng(3));
      let round = roundWith(
        { ana: [3, 4], bob: [7], cleo: [5], dan: [8, 9] },
        { variants: { forbiddenFinish: true } },
      );
      round = play(round, 'ana', 3);
      round = play(round, 'bob', 7);
      expect(round.penalized).toEqual(['bob']);
      expect(round.turn).toBe('cleo');
      round = play(round, 'cleo', 5);
      const seats = projectForPlayer({ ...base, round }, 'ana').seats;
      expect(seats.find((s) => s.id === 'bob')?.earnedTitle).toBeNull();
      expect(seats.find((s) => s.id === 'cleo')?.earnedTitle).toBe('president');
    });

    it('reprend les rôles du résultat une fois la manche finie', () => {
      let game = createGame(players, rules, seededRng(3));
      while (game.status === 'inRound') game = step(game);
      const { titles } = game.results.at(-1)!;
      for (const seat of projectForPlayer(game, 'ana').seats) {
        expect(seat.earnedTitle).toBe(titles[seat.id]);
        expect(seat.title).toBeNull();
      }
    });

    it('ne donne aucun rôle pour une manche abandonnée, et garde celui de la précédente', () => {
      let game = createGame(players, rules, seededRng(3));
      while (game.status === 'inRound') game = step(game);
      game = startNextRound(game, seededRng(4));
      while (game.round.finished.length < 1) game = step(game);
      const previous = game.results[0]!.titles;
      for (const seat of projectForPlayer(endGame(game), 'ana').seats) {
        expect(seat.earnedTitle).toBeNull();
        expect(seat.title).toBe(previous[seat.id]);
      }
    });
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

  describe('après l’échange', () => {
    function inReveal(seated: string[] = players): GameState {
      let game = createGame(seated, rules, seededRng(3));
      while (game.status === 'inRound') game = step(game);
      game = startNextRound(game, seededRng(4));
      while (game.round.phase === 'exchange') game = step(game);
      return game;
    }
    const rankingOf = (game: GameState) => game.results[0]!.ranking as string[];

    it('demande « prêt » aux seuls joueurs de l’échange qui ne l’ont pas encore dit', () => {
      let game = inReveal([...players, 'eve']);
      const [president, , neutral] = rankingOf(game);
      expect(game.round.phase).toBe('reveal');
      expect(projectForPlayer(game, president!).exchange?.mustConfirm).toBe(true);
      game = unwrap(applyAction(game, { type: 'ready', playerId: president! }));
      expect(projectForPlayer(game, president!).exchange?.mustConfirm).toBe(false);
      expect(projectForPlayer(game, neutral!).exchange?.mustConfirm).toBe(false);
    });

    it('ne demande pas « prêt » pendant que les cartes sont encore à rendre', () => {
      let game = createGame(players, rules, seededRng(3));
      while (game.status === 'inRound') game = step(game);
      game = startNextRound(game, seededRng(4));
      const tdc = game.results[0]!.ranking[3]!;
      expect(projectForPlayer(game, tdc).exchange?.mustConfirm).toBe(false);
    });

    it('signale les cartes reçues encore en main, jusqu’au premier coup du joueur', () => {
      let game = inReveal();
      const tdc = rankingOf(game)[3]!;
      const received = game.round.exchange!.transfers.find((t) => t.toId === tdc)!.cards;
      expect([...projectForPlayer(game, tdc).receivedCardIds].sort()).toEqual(
        received.map((c) => c.id).sort(),
      );
      while (game.round.phase === 'reveal') game = step(game);
      expect(projectForPlayer(game, tdc).receivedCardIds).toHaveLength(2);
      game = step(game);
      expect(game.round.history[0]).toMatchObject({ type: 'play', playerId: tdc });
      expect(projectForPlayer(game, tdc).receivedCardIds).toEqual([]);
    });

    it('ne montre personne en train de jouer avant le premier pli', () => {
      const game = inReveal();
      expect(projectForPlayer(game, 'ana').seats.some((s) => s.isTurn)).toBe(false);
    });

    it('n’a plus rien à confirmer ni à repérer si l’hôte arrête la partie', () => {
      const game = endGame(inReveal());
      const tdc = game.results[0]!.ranking[3]!;
      expect(projectForPlayer(game, tdc).exchange).toBeNull();
      expect(projectForPlayer(game, tdc).receivedCardIds).toEqual([]);
    });

    it('ne signale aucune carte reçue à un Neutre, ni sans échange', () => {
      const game = inReveal([...players, 'eve']);
      expect(projectForPlayer(game, rankingOf(game)[2]!).receivedCardIds).toEqual([]);
      const first = createGame(players, rules, seededRng(3));
      expect(projectForPlayer(first, 'ana').receivedCardIds).toEqual([]);
    });

    it('ne signale plus une carte reçue puis rendue', () => {
      let game = createGame(players, rules, seededRng(3));
      while (game.status === 'inRound') game = step(game);
      game = startNextRound(game, seededRng(4));
      const president = game.results[0]!.ranking[0]!;
      const received = game.round.exchange!.transfers.find((t) => t.toId === president)!.cards;
      const cardIds = received.map((c) => c.id);
      game = unwrap(applyAction(game, { type: 'giveBack', playerId: president, cardIds }));
      expect(projectForPlayer(game, president).receivedCardIds).toEqual([]);
    });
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
