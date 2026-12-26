import { handOf, type Hands } from './hands';
import type { Card, Rank } from './cards';
import { analyzeCombination, type Combination } from './combination';
import { ruleError, type RuleError } from './errors';
import { containsStrongest, playEffects, validatePlay, type TrickContext } from './moveRules';
import type { PlayerId } from './players';
import { err, ok, type Result } from './result';
import type { Variants } from './variants';

/** `reveal` : échange terminé, chacun voit ce qu'il a donné et reçu avant le premier pli. */
export type RoundPhase = 'exchange' | 'reveal' | 'playing' | 'over';

export interface TrickState {
  readonly current: Combination | null;
  readonly lastPlayerId: PlayerId | null;
  /** Joueurs ayant passé depuis la dernière combinaison posée. */
  readonly passed: readonly PlayerId[];
  readonly orNothingRank: Rank | null;
}

export type HistoryEntry =
  | {
      readonly type: 'play';
      readonly playerId: PlayerId;
      readonly cards: readonly Card[];
      readonly combination: Combination;
    }
  | { readonly type: 'pass'; readonly playerId: PlayerId; readonly automatic?: true }
  | { readonly type: 'trickEnd'; readonly leaderId: PlayerId }
  | { readonly type: 'revolution'; readonly active: boolean }
  | { readonly type: 'finished'; readonly playerId: PlayerId; readonly penalized: boolean };

export interface RoundState {
  /** Ordre des places, dans le sens des aiguilles d'une montre. */
  readonly seats: readonly PlayerId[];
  readonly hands: Hands;
  readonly variants: Variants;
  readonly phase: RoundPhase;
  readonly turn: PlayerId | null;
  readonly trick: TrickState;
  readonly revolution: boolean;
  /** Joueurs sortis normalement, dans l'ordre de sortie. */
  readonly finished: readonly PlayerId[];
  /** Joueurs sortis sur la carte la plus forte (variante « interdit de finir »), dans l'ordre. */
  readonly penalized: readonly PlayerId[];
  readonly ranking: readonly PlayerId[] | null;
  readonly history: readonly HistoryEntry[];
  readonly exchange: ExchangeState | null;
}

export interface PendingReturn {
  readonly giverId: PlayerId;
  readonly receiverId: PlayerId;
  readonly count: number;
}

export interface CardTransfer {
  readonly fromId: PlayerId;
  readonly toId: PlayerId;
  readonly cards: readonly Card[];
}

export interface ExchangeState {
  readonly pending: readonly PendingReturn[];
  readonly transfers: readonly CardTransfer[];
  /** Joueurs de l'échange ayant confirmé avoir vu le résultat. */
  readonly ready: readonly PlayerId[];
}

export interface NewRound {
  readonly seats: readonly PlayerId[];
  readonly hands: Hands;
  readonly leader: PlayerId;
  readonly variants: Variants;
}

export const EMPTY_TRICK: TrickState = {
  current: null,
  lastPlayerId: null,
  passed: [],
  orNothingRank: null,
};

export function createRound({ seats, hands, leader, variants }: NewRound): RoundState {
  return {
    seats,
    hands,
    variants,
    phase: 'playing',
    turn: leader,
    trick: EMPTY_TRICK,
    revolution: false,
    finished: [],
    penalized: [],
    ranking: null,
    history: [],
    exchange: null,
  };
}

export function playCards(
  round: RoundState,
  playerId: PlayerId,
  cardIds: readonly string[],
): Result<RoundState, RuleError> {
  const turnCheck = checkTurn(round, playerId);
  if (!turnCheck.ok) return turnCheck;
  const hand = handOf(round.hands, playerId);
  const picked = pickCards(hand, cardIds);
  if (!picked) return err(ruleError('CARDS_NOT_IN_HAND', 'Ces cartes ne sont pas dans ta main.'));
  const analysis = analyzeCombination(picked, round.variants);
  if (!analysis.ok) return analysis;
  const context = trickContext(round);
  const validation = validatePlay(context, analysis.value);
  if (!validation.ok) return validation;
  return ok(applyPlay(round, playerId, picked, analysis.value, context));
}

export function passTurn(round: RoundState, playerId: PlayerId): Result<RoundState, RuleError> {
  const turnCheck = checkTurn(round, playerId);
  if (!turnCheck.ok) return turnCheck;
  if (round.trick.current === null) {
    return err(
      ruleError('LEADER_CANNOT_PASS', 'Tu ouvres le pli : tu dois poser une combinaison.'),
    );
  }
  return ok(applyPass(round, playerId, false));
}

/** Passe sans vérifier les règles de l'ouvreur : réservé au délai de jeu dépassé. */
export function applyPass(round: RoundState, playerId: PlayerId, automatic: boolean): RoundState {
  const passed = [...round.trick.passed, playerId];
  const entry: HistoryEntry = automatic
    ? { type: 'pass', playerId, automatic: true }
    : { type: 'pass', playerId };
  const next: RoundState = {
    ...round,
    trick: { ...round.trick, passed },
    history: [...round.history, entry],
  };
  const lastPlayerId = round.trick.lastPlayerId;
  const everyoneElsePassed = activePlayers(next)
    .filter((id) => id !== lastPlayerId)
    .every((id) => passed.includes(id));
  if (everyoneElsePassed && lastPlayerId !== null) {
    return endTrick(next, leaderAfterTrick(next, lastPlayerId));
  }
  return { ...next, turn: nextActiveAfter(next, playerId) };
}

function checkTurn(round: RoundState, playerId: PlayerId): Result<void, RuleError> {
  if (round.phase !== 'playing') {
    return err(ruleError('WRONG_PHASE', 'Ce n’est pas le moment de jouer.'));
  }
  if (round.turn !== playerId) return err(ruleError('NOT_YOUR_TURN', 'Ce n’est pas ton tour.'));
  return ok(undefined);
}

function pickCards(hand: readonly Card[], cardIds: readonly string[]): Card[] | null {
  if (new Set(cardIds).size !== cardIds.length) return null;
  const picked = cardIds.map((id) => hand.find((c) => c.id === id));
  return picked.every((c): c is Card => c !== undefined) ? picked : null;
}

export function trickContext(round: RoundState): TrickContext {
  return {
    current: round.trick.current,
    orNothingRank: round.trick.orNothingRank,
    revolution: round.revolution,
    variants: round.variants,
  };
}

function applyPlay(
  round: RoundState,
  playerId: PlayerId,
  cards: readonly Card[],
  combination: Combination,
  context: TrickContext,
): RoundState {
  const effects = playEffects(context, combination);
  const playedIds = new Set(cards.map((c) => c.id));
  const remaining = handOf(round.hands, playerId).filter((c) => !playedIds.has(c.id));
  let next: RoundState = {
    ...round,
    hands: { ...round.hands, [playerId]: remaining },
    trick: {
      current: combination,
      lastPlayerId: playerId,
      passed: [],
      orNothingRank: effects.orNothingRank,
    },
    history: [...round.history, { type: 'play', playerId, cards, combination }],
  };
  if (effects.togglesRevolution) next = toggleRevolution(next);
  if (remaining.length === 0) {
    const penalized =
      round.variants.forbiddenFinish && containsStrongest(combination, context.revolution);
    next = finishPlayer(next, playerId, penalized);
  }
  if (activePlayers(next).length <= 1) return endRound(next);
  if (effects.endsTrick) return endTrick(next, leaderAfterTrick(next, playerId));
  return { ...next, turn: nextActiveAfter(next, playerId) };
}

function toggleRevolution(round: RoundState): RoundState {
  const active = !round.revolution;
  return {
    ...round,
    revolution: active,
    history: [...round.history, { type: 'revolution', active }],
  };
}

function finishPlayer(round: RoundState, playerId: PlayerId, penalized: boolean): RoundState {
  return {
    ...round,
    finished: penalized ? round.finished : [...round.finished, playerId],
    penalized: penalized ? [...round.penalized, playerId] : round.penalized,
    history: [...round.history, { type: 'finished', playerId, penalized }],
  };
}

function endTrick(round: RoundState, leaderId: PlayerId): RoundState {
  return {
    ...round,
    trick: EMPTY_TRICK,
    turn: leaderId,
    history: [...round.history, { type: 'trickEnd', leaderId }],
  };
}

function endRound(round: RoundState): RoundState {
  const remaining = activePlayers(round);
  return {
    ...round,
    phase: 'over',
    turn: null,
    trick: EMPTY_TRICK,
    ranking: [...round.finished, ...remaining, ...round.penalized],
  };
}

export function activePlayers(round: RoundState): PlayerId[] {
  return round.seats.filter((id) => isActive(round, id));
}

export function isActive(round: RoundState, playerId: PlayerId): boolean {
  return handOf(round.hands, playerId).length > 0;
}

/** Le joueur qui a remporté le pli recommence ; s'il est sorti, c'est le suivant encore en jeu à sa gauche. */
function leaderAfterTrick(round: RoundState, winnerId: PlayerId): PlayerId {
  return isActive(round, winnerId) ? winnerId : nextActiveAfter(round, winnerId);
}

export function nextActiveAfter(round: RoundState, playerId: PlayerId): PlayerId {
  const start = round.seats.indexOf(playerId);
  for (let step = 1; step <= round.seats.length; step += 1) {
    const candidate = round.seats[(start + step) % round.seats.length] as PlayerId;
    if (isActive(round, candidate)) return candidate;
  }
  throw new Error('Aucun joueur encore en jeu.');
}
