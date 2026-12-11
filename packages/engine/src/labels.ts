import type { Rank } from './cards';

const FACE_LABELS: Partial<Record<Rank, string>> = { 11: 'Valet', 12: 'Dame', 13: 'Roi', 14: 'As' };

export function rankLabel(rank: Rank): string {
  return FACE_LABELS[rank] ?? String(rank);
}
