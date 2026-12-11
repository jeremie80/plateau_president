/** 11 = Valet, 12 = Dame, 13 = Roi, 14 = As. */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades';

export interface Card {
  readonly id: string;
  readonly rank: Rank;
  readonly suit: Suit;
}

export const SUITS: readonly Suit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const QUEEN: Rank = 12;

export function createDeck(deckIndex: number): Card[] {
  return SUITS.flatMap((suit) =>
    RANKS.map((rank) => ({ id: `${rank}-${suit}-${deckIndex}`, rank, suit })),
  );
}

export function isQueenOfHearts(card: Card): boolean {
  return card.rank === QUEEN && card.suit === 'hearts';
}
