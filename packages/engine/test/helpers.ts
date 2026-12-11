import type { Card, Rank, Suit } from '../src/cards';

let counter = 0;

export function card(rank: Rank, suit: Suit = 'clubs'): Card {
  counter += 1;
  return { id: `t${counter}`, rank, suit };
}

export function cards(...ranks: Rank[]): Card[] {
  return ranks.map((rank) => card(rank));
}

/** Générateur pseudo-aléatoire déterministe (mulberry32) pour des tests reproductibles. */
export function seededRng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { createRound, playCards, passTurn, type RoundState } from '../src/round';
import { NO_VARIANTS, type Variants } from '../src/variants';
import type { Result } from '../src/result';
import type { RuleError } from '../src/errors';

export function roundWith(
  hands: Record<string, Rank[]>,
  options: { leader?: string; variants?: Partial<Variants> } = {},
): RoundState {
  const seats = Object.keys(hands);
  return createRound({
    seats,
    hands: Object.fromEntries(seats.map((id) => [id, cards(...(hands[id] ?? []))])),
    leader: options.leader ?? (seats[0] as string),
    variants: { ...NO_VARIANTS, ...options.variants },
  });
}

/** Joue les cartes des valeurs indiquées prises dans la main du joueur. */
export function tryPlay(
  round: RoundState,
  playerId: string,
  ...ranks: Rank[]
): Result<RoundState, RuleError> {
  const remaining = [...(round.hands[playerId] ?? [])];
  const ids = ranks.map((rank) => {
    const index = remaining.findIndex((c) => c.rank === rank);
    if (index < 0) throw new Error(`${playerId} n'a pas de ${rank}`);
    return remaining.splice(index, 1)[0]!.id;
  });
  return playCards(round, playerId, ids);
}

export function play(round: RoundState, playerId: string, ...ranks: Rank[]): RoundState {
  return unwrap(tryPlay(round, playerId, ...ranks));
}

export function pass(round: RoundState, playerId: string): RoundState {
  return unwrap(passTurn(round, playerId));
}

export function unwrap<T>(result: Result<T, RuleError>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}
