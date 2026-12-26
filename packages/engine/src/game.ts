import { handOf } from './hands';
import { isQueenOfHearts } from './cards';
import { dealCards, shuffle } from './deal';
import { ruleError, type RuleError } from './errors';
import { confirmExchange, createExchangeRound, giveBackCards } from './exchange';
import { assertPlayerCount, type PlayerId } from './players';
import { randomIndex, type Rng } from './random';
import { err, ok, type Result } from './result';
import { applyPass, createRound, EMPTY_TRICK, passTurn, playCards, type RoundState } from './round';
import { titlesFromRanking, type Title } from './titles';
import type { Variants } from './variants';

export interface GameRules {
  readonly rounds: number;
  readonly deckCount: number;
  readonly variants: Variants;
}

export type GameStatus = 'inRound' | 'roundOver' | 'gameOver';

export interface RoundResult {
  readonly roundNumber: number;
  readonly ranking: readonly PlayerId[];
  readonly titles: Readonly<Record<PlayerId, Title>>;
}

export interface GameState {
  readonly rules: GameRules;
  readonly seats: readonly PlayerId[];
  readonly roundNumber: number;
  readonly round: RoundState;
  readonly results: readonly RoundResult[];
  readonly status: GameStatus;
  /** Partie arrêtée par l'hôte avant la dernière manche. */
  readonly endedEarly: boolean;
}

export type GameAction =
  | { readonly type: 'play'; readonly playerId: PlayerId; readonly cardIds: readonly string[] }
  | { readonly type: 'pass'; readonly playerId: PlayerId; readonly automatic?: true }
  | { readonly type: 'giveBack'; readonly playerId: PlayerId; readonly cardIds: readonly string[] }
  | { readonly type: 'ready'; readonly playerId: PlayerId };

export function createGame(playerIds: readonly PlayerId[], rules: GameRules, rng: Rng): GameState {
  assertPlayerCount(playerIds.length);
  const seats = shuffle(playerIds, rng);
  const hands = dealCards(seats, rules.deckCount, rng);
  const holders = seats.filter((id) => handOf(hands, id).some(isQueenOfHearts));
  const leader = holders[randomIndex(holders.length, rng)] as PlayerId;
  return {
    rules,
    seats,
    roundNumber: 1,
    round: createRound({ seats, hands, leader, variants: rules.variants }),
    results: [],
    status: 'inRound',
    endedEarly: false,
  };
}

export function startNextRound(game: GameState, rng: Rng): GameState {
  const previous = game.results.at(-1);
  if (game.status !== 'roundOver' || !previous) {
    throw new Error('La manche suivante ne peut commencer qu’après la fin d’une manche.');
  }
  return {
    ...game,
    roundNumber: game.roundNumber + 1,
    status: 'inRound',
    round: createExchangeRound({
      seats: game.seats,
      hands: dealCards(game.seats, game.rules.deckCount, rng),
      previousRanking: previous.ranking,
      variants: game.rules.variants,
    }),
  };
}

/** Arrête la partie : la manche en cours est abandonnée, les manches terminées sont gardées. */
export function endGame(game: GameState): GameState {
  if (game.status === 'gameOver') return game;
  return {
    ...game,
    status: 'gameOver',
    endedEarly: true,
    round: { ...game.round, phase: 'over', turn: null, trick: EMPTY_TRICK, exchange: null },
  };
}

export function applyAction(game: GameState, action: GameAction): Result<GameState, RuleError> {
  if (!game.seats.includes(action.playerId)) {
    return err(ruleError('UNKNOWN_PLAYER', 'Ce joueur ne fait pas partie de la partie.'));
  }
  if (game.status !== 'inRound') {
    return err(ruleError('WRONG_PHASE', 'Aucune manche n’est en cours.'));
  }
  const result = applyToRound(game.round, action);
  return result.ok ? ok(withRound(game, result.value)) : result;
}

function applyToRound(round: RoundState, action: GameAction): Result<RoundState, RuleError> {
  switch (action.type) {
    case 'play':
      return playCards(round, action.playerId, action.cardIds);
    case 'pass':
      return action.automatic
        ? automaticPass(round, action.playerId)
        : passTurn(round, action.playerId);
    case 'giveBack':
      return giveBackCards(round, action.playerId, action.cardIds);
    case 'ready':
      return confirmExchange(round, action.playerId);
  }
}

function automaticPass(round: RoundState, playerId: PlayerId): Result<RoundState, RuleError> {
  const check = passTurn(round, playerId);
  return check.ok ? ok(applyPass(round, playerId, true)) : check;
}

function withRound(game: GameState, round: RoundState): GameState {
  if (round.phase !== 'over' || !round.ranking) return { ...game, round };
  const result: RoundResult = {
    roundNumber: game.roundNumber,
    ranking: round.ranking,
    titles: titlesFromRanking(round.ranking),
  };
  return {
    ...game,
    round,
    results: [...game.results, result],
    status: game.roundNumber >= game.rules.rounds ? 'gameOver' : 'roundOver',
  };
}
