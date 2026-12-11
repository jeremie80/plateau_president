import { handOf, type Hands } from './hands';
import type { Card } from './cards';
import { ruleError, type RuleError } from './errors';
import { sortByStrength } from './ordering';
import type { PlayerId } from './players';
import { err, ok, type Result } from './result';
import { createRound, type CardTransfer, type PendingReturn, type RoundState } from './round';
import type { Variants } from './variants';

const PRESIDENT_EXCHANGE = 2;
const VICE_EXCHANGE = 1;

export interface NewExchangeRound {
  readonly seats: readonly PlayerId[];
  readonly hands: Hands;
  readonly previousRanking: readonly PlayerId[];
  readonly variants: Variants;
}

/** Démarre une manche par l'échange : les cartes données par le bas du classement partent tout de suite. */
export function createExchangeRound({
  seats,
  hands,
  previousRanking,
  variants,
}: NewExchangeRound): RoundState {
  const count = previousRanking.length;
  const pairs: PendingReturn[] = [
    pendingReturn(previousRanking, 0, count - 1, PRESIDENT_EXCHANGE),
    pendingReturn(previousRanking, 1, count - 2, VICE_EXCHANGE),
  ];
  let currentHands = hands;
  const transfers: CardTransfer[] = [];
  for (const pair of pairs) {
    const giverHand = handOf(currentHands, pair.receiverId);
    const best = sortByStrength(giverHand, false).slice(-pair.count);
    currentHands = moveCards(currentHands, pair.receiverId, pair.giverId, best);
    transfers.push({ fromId: pair.receiverId, toId: pair.giverId, cards: best });
  }
  const trouDuCul = previousRanking[count - 1] as PlayerId;
  return {
    ...createRound({ seats, hands: currentHands, leader: trouDuCul, variants }),
    phase: 'exchange',
    exchange: { pending: pairs, transfers },
  };
}

function pendingReturn(
  ranking: readonly PlayerId[],
  winnerIndex: number,
  loserIndex: number,
  count: number,
): PendingReturn {
  return {
    giverId: ranking[winnerIndex] as PlayerId,
    receiverId: ranking[loserIndex] as PlayerId,
    count,
  };
}

export function giveBackCards(
  round: RoundState,
  playerId: PlayerId,
  cardIds: readonly string[],
): Result<RoundState, RuleError> {
  if (round.phase !== 'exchange' || !round.exchange) {
    return err(ruleError('WRONG_PHASE', 'Ce n’est pas le moment d’échanger.'));
  }
  const pending = round.exchange.pending.find((p) => p.giverId === playerId);
  if (!pending) return err(ruleError('NOT_EXCHANGING', 'Tu n’as aucune carte à rendre.'));
  if (cardIds.length !== pending.count || new Set(cardIds).size !== cardIds.length) {
    return err(
      ruleError('WRONG_EXCHANGE_COUNT', `Choisis exactement ${pending.count} carte(s) à rendre.`),
    );
  }
  const hand = handOf(round.hands, playerId);
  const given = cardIds.map((id) => hand.find((c) => c.id === id));
  if (!given.every((c): c is Card => c !== undefined)) {
    return err(ruleError('CARDS_NOT_IN_HAND', 'Ces cartes ne sont pas dans ta main.'));
  }
  return ok(completeReturn(round, pending, given));
}

function completeReturn(
  round: RoundState,
  pending: PendingReturn,
  given: readonly Card[],
): RoundState {
  const exchange = round.exchange as NonNullable<RoundState['exchange']>;
  const remaining = exchange.pending.filter((p) => p !== pending);
  return {
    ...round,
    hands: moveCards(round.hands, pending.giverId, pending.receiverId, given),
    phase: remaining.length === 0 ? 'playing' : 'exchange',
    exchange: {
      pending: remaining,
      transfers: [
        ...exchange.transfers,
        { fromId: pending.giverId, toId: pending.receiverId, cards: given },
      ],
    },
  };
}

function moveCards(hands: Hands, fromId: PlayerId, toId: PlayerId, moved: readonly Card[]): Hands {
  const movedIds = new Set(moved.map((c) => c.id));
  return {
    ...hands,
    [fromId]: handOf(hands, fromId).filter((c) => !movedIds.has(c.id)),
    [toId]: [...handOf(hands, toId), ...moved],
  };
}
