import { exchangeParticipants } from './exchange';
import { handOf } from './hands';
import type { GameAction, GameState } from './game';
import { sortByStrength } from './ordering';

/**
 * Actions à appliquer quand le délai expire : rendu des cartes les plus faibles, « prêt » pour
 * tous après l'échange, coup minimal pour l'ouvreur, passe sinon.
 */
export function timeoutActions(game: GameState): GameAction[] {
  if (game.status !== 'inRound') return [];
  const { round } = game;
  if (round.phase === 'exchange' && round.exchange) {
    return round.exchange.pending.map((pending) => ({
      type: 'giveBack',
      playerId: pending.giverId,
      cardIds: sortByStrength(handOf(round.hands, pending.giverId), false)
        .slice(0, pending.count)
        .map((c) => c.id),
    }));
  }
  if (round.phase === 'reveal' && round.exchange) {
    const { ready } = round.exchange;
    return exchangeParticipants(round.exchange)
      .filter((id) => !ready.includes(id))
      .map((playerId) => ({ type: 'ready', playerId }));
  }
  const playerId = round.turn;
  if (round.phase !== 'playing' || playerId === null) return [];
  if (round.trick.current !== null) return [{ type: 'pass', playerId, automatic: true }];
  const [weakest] = sortByStrength(handOf(round.hands, playerId), round.revolution);
  return weakest ? [{ type: 'play', playerId, cardIds: [weakest.id] }] : [];
}
