import { handOf } from './hands';
import type { Card, Rank } from './cards';
import type { Combination } from './combination';
import type { GameState, GameStatus, RoundResult } from './game';
import { sortByStrength } from './ordering';
import type { PlayerId } from './players';
import { exchangeParticipants } from './exchange';
import {
  isActive,
  type CardTransfer,
  type HistoryEntry,
  type RoundPhase,
  type RoundState,
} from './round';
import { titleAt, type Title } from './titles';
import type { Variants } from './variants';

export const HISTORY_LIMIT = 15;

export interface SeatView {
  readonly id: PlayerId;
  readonly cardCount: number;
  /** Titre obtenu à la manche précédente. */
  readonly title: Title | null;
  /** Titre gagné dans la manche en cours : connu dès la sortie, sauf pour un joueur pénalisé. */
  readonly earnedTitle: Title | null;
  readonly isTurn: boolean;
  readonly hasPassed: boolean;
  readonly isOut: boolean;
}

export interface ExchangeView {
  /** Nombre de cartes que ce joueur doit encore rendre, ou null s'il n'a rien à rendre. */
  readonly mustGive: number | null;
  readonly waitingFor: readonly PlayerId[];
  readonly myTransfers: readonly CardTransfer[];
  /** Ce joueur doit confirmer avoir vu le résultat de l'échange. */
  readonly mustConfirm: boolean;
}

export interface PlayerView {
  readonly me: PlayerId;
  readonly status: GameStatus;
  readonly endedEarly: boolean;
  readonly phase: RoundPhase;
  readonly roundNumber: number;
  readonly totalRounds: number;
  readonly variants: Variants;
  readonly revolution: boolean;
  readonly seats: readonly SeatView[];
  readonly hand: readonly Card[];
  readonly trick: {
    readonly current: Combination | null;
    readonly cards: readonly Card[];
    readonly lastPlayerId: PlayerId | null;
    readonly orNothingRank: Rank | null;
  };
  readonly history: readonly HistoryEntry[];
  readonly exchange: ExchangeView | null;
  readonly results: readonly RoundResult[];
  /** Cartes reçues lors de l'échange, encore en main, tant que ce joueur n'a rien joué. */
  readonly receivedCardIds: readonly string[];
}

export function projectForPlayer(game: GameState, me: PlayerId): PlayerView {
  const { round } = game;
  const previousTitles = resultOfRound(game, game.roundNumber - 1)?.titles;
  const earnedTitles = earnedTitlesOf(game);
  return {
    me,
    status: game.status,
    endedEarly: game.endedEarly,
    phase: round.phase,
    roundNumber: game.roundNumber,
    totalRounds: game.rules.rounds,
    variants: game.rules.variants,
    revolution: round.revolution,
    seats: round.seats.map((id) => ({
      id,
      cardCount: handOf(round.hands, id).length,
      title: previousTitles?.[id] ?? null,
      earnedTitle: earnedTitles[id] ?? null,
      // Avant le premier pli, l'ouvreur est connu mais personne ne joue encore.
      isTurn: round.phase === 'playing' && round.turn === id,
      hasPassed: round.trick.passed.includes(id),
      isOut: !isActive(round, id),
    })),
    hand: sortByStrength(handOf(round.hands, me), round.revolution),
    trick: {
      current: round.trick.current,
      cards: lastPlayedCards(round.history, round.trick.current !== null),
      lastPlayerId: round.trick.lastPlayerId,
      orNothingRank: round.trick.orNothingRank,
    },
    history: round.history.slice(-HISTORY_LIMIT),
    exchange: exchangeView(game, me),
    results: game.results,
    receivedCardIds: receivedCardIds(round, me),
  };
}

function resultOfRound(game: GameState, roundNumber: number): RoundResult | undefined {
  return game.results.find((result) => result.roundNumber === roundNumber);
}

function earnedTitlesOf(game: GameState): Readonly<Record<PlayerId, Title>> {
  const result = resultOfRound(game, game.roundNumber);
  if (result) return result.titles;
  // Une manche abandonnée par l'hôte ne décerne aucun titre.
  if (game.endedEarly) return {};
  // Les pénalisés sont classés en dernier : leur titre n'est fixé qu'en fin de manche.
  const playerCount = game.round.seats.length;
  return Object.fromEntries(
    game.round.finished.map((id, position) => [id, titleAt(position, playerCount)]),
  );
}

function lastPlayedCards(
  history: readonly HistoryEntry[],
  trickInProgress: boolean,
): readonly Card[] {
  if (!trickInProgress) return [];
  const lastPlay = history.findLast((entry) => entry.type === 'play');
  return lastPlay?.type === 'play' ? lastPlay.cards : [];
}

function receivedCardIds(round: RoundState, me: PlayerId): string[] {
  if (!round.exchange) return [];
  const hasPlayed = round.history.some((e) => e.type === 'play' && e.playerId === me);
  if (hasPlayed) return [];
  const inHand = new Set(handOf(round.hands, me).map((c) => c.id));
  return round.exchange.transfers
    .filter((t) => t.toId === me)
    .flatMap((t) => t.cards.map((c) => c.id))
    .filter((id) => inHand.has(id));
}

function exchangeView(game: GameState, me: PlayerId): ExchangeView | null {
  const { exchange } = game.round;
  if (!exchange) return null;
  return {
    mustGive: exchange.pending.find((p) => p.giverId === me)?.count ?? null,
    waitingFor: exchange.pending.map((p) => p.giverId),
    myTransfers: exchange.transfers.filter((t) => t.fromId === me || t.toId === me),
    mustConfirm:
      game.round.phase === 'reveal' &&
      exchangeParticipants(exchange).includes(me) &&
      !exchange.ready.includes(me),
  };
}
