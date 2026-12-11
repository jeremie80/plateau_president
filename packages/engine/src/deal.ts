import { createDeck, type Card } from './cards';
import { assertPlayerCount, type PlayerId } from './players';
import { randomIndex, type Rng } from './random';

export function defaultDeckCount(playerCount: number): number {
  assertPlayerCount(playerCount);
  if (playerCount <= 6) return 1;
  if (playerCount <= 12) return 2;
  return 3;
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1, rng);
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** Distribue une carte à la fois en partant d'un joueur tiré au sort : les cartes en trop tombent au hasard. */
export function dealCards(
  playerIds: readonly PlayerId[],
  deckCount: number,
  rng: Rng,
): Record<PlayerId, Card[]> {
  const deck = shuffle(Array.from({ length: deckCount }, (_, i) => createDeck(i)).flat(), rng);
  const hands: Record<PlayerId, Card[]> = Object.fromEntries(playerIds.map((id) => [id, []]));
  const offset = randomIndex(playerIds.length, rng);
  deck.forEach((card, i) => {
    const playerId = playerIds[(offset + i) % playerIds.length] as PlayerId;
    hands[playerId]?.push(card);
  });
  return hands;
}
