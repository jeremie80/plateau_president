import type { Card } from './cards';
import type { PlayerId } from './players';

export type Hands = Readonly<Record<PlayerId, readonly Card[]>>;

const NO_CARDS: readonly Card[] = [];

export function handOf(hands: Hands, playerId: PlayerId): readonly Card[] {
  return hands[playerId] ?? NO_CARDS;
}
