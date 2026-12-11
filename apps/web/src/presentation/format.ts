import {
  rankLabel,
  type Card,
  type Combination,
  type HistoryEntry,
  type Rank,
  type Suit,
  type Title,
  type Variants,
} from '@president/engine';

const SHORT_FACES: Partial<Record<Rank, string>> = { 11: 'V', 12: 'D', 13: 'R', 14: 'A' };
const SUIT_SYMBOLS: Record<Suit, string> = { hearts: '♥', diamonds: '♦', clubs: '♣', spades: '♠' };
const TITLE_LABELS: Record<Title, string> = {
  president: 'Président',
  vicePresident: 'Vice-Président',
  neutral: 'Neutre',
  viceTrouDuCul: 'Vice-Trou du cul',
  trouDuCul: 'Trou du cul',
};
const SET_NAMES: Record<number, string> = { 2: 'une paire', 3: 'un brelan', 4: 'un carré' };
const NUMBER_WORDS: Record<number, string> = {
  5: 'cinq',
  6: 'six',
  7: 'sept',
  8: 'huit',
  9: 'neuf',
  10: 'dix',
  11: 'onze',
  12: 'douze',
};
const VARIANT_LABELS: Record<keyof Variants, string> = {
  revolution: 'Révolution',
  forbiddenFinish: 'Interdit de finir sur la plus forte',
  squareCutsAll: 'Carré coupe tout',
  runs: 'Suites',
};

export const cardFace = (card: Card): string => SHORT_FACES[card.rank] ?? String(card.rank);
export const suitSymbol = (suit: Suit): string => SUIT_SYMBOLS[suit];
export const isRedSuit = (suit: Suit): boolean => suit === 'hearts' || suit === 'diamonds';
export const titleLabel = (title: Title): string => TITLE_LABELS[title];
export const orNothingText = (rank: Rank): string => `${rankLabel(rank)} ou rien !`;

/** « de » s'élide devant As : « une paire d'As ». */
function ofRank(rank: Rank): string {
  const label = rankLabel(rank);
  return rank === 14 ? `d’${label}` : `de ${label}`;
}

export function combinationText(combination: Combination): string {
  if (combination.kind === 'run') return `une suite ${combination.ranks.map(rankLabel).join('-')}`;
  const { size, rank } = combination;
  if (size === 1) return `un ${rankLabel(rank)}`;
  const setName = SET_NAMES[size];
  if (setName) return `${setName} ${ofRank(rank)}`;
  return `${NUMBER_WORDS[size] ?? size} ${rankLabel(rank)}`;
}

export function historyText(entry: HistoryEntry, nameOf: (id: string) => string): string {
  switch (entry.type) {
    case 'play':
      return `${nameOf(entry.playerId)} pose ${combinationText(entry.combination)}`;
    case 'pass':
      return `${nameOf(entry.playerId)} passe${entry.automatic ? ' (temps écoulé)' : ''}`;
    case 'trickEnd':
      return `Pli terminé : ${nameOf(entry.leaderId)} commence`;
    case 'revolution':
      return entry.active ? 'Révolution ! L’ordre est inversé' : 'Contre-révolution : ordre normal';
    case 'finished':
      return entry.penalized
        ? `${nameOf(entry.playerId)} finit sur la carte la plus forte : Trou du cul !`
        : `${nameOf(entry.playerId)} n’a plus de cartes`;
  }
}

export function activeVariantLabels(variants: Variants): string[] {
  return (Object.keys(VARIANT_LABELS) as (keyof Variants)[])
    .filter((key) => variants[key])
    .map((key) => VARIANT_LABELS[key]);
}

export const variantLabel = (key: keyof Variants): string => VARIANT_LABELS[key];

export function secondsLeft(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
