import type { PlayerId } from './players';

export type Title = 'president' | 'vicePresident' | 'neutral' | 'viceTrouDuCul' | 'trouDuCul';

export function titleAt(position: number, playerCount: number): Title {
  if (position === 0) return 'president';
  if (position === 1) return 'vicePresident';
  if (position === playerCount - 1) return 'trouDuCul';
  if (position === playerCount - 2) return 'viceTrouDuCul';
  return 'neutral';
}

export function titlesFromRanking(ranking: readonly PlayerId[]): Record<PlayerId, Title> {
  return Object.fromEntries(ranking.map((id, i) => [id, titleAt(i, ranking.length)]));
}
