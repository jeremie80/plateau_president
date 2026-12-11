import type { Card, Rank } from './cards';
import { ruleError, type RuleError } from './errors';
import { basePosition } from './ordering';
import { err, ok, type Result } from './result';

export const MIN_RUN_LENGTH = 3;
export const SQUARE_SIZE = 4;

export type Combination =
  | { readonly kind: 'set'; readonly rank: Rank; readonly size: number }
  /** `ranks` est trié dans l'ordre de jeu normal, de la plus faible à la plus forte. */
  | { readonly kind: 'run'; readonly ranks: readonly Rank[]; readonly length: number };

export interface CombinationOptions {
  readonly runs: boolean;
}

export function analyzeCombination(
  cards: readonly Card[],
  options: CombinationOptions,
): Result<Combination, RuleError> {
  const [first] = cards;
  if (!first) return err(ruleError('EMPTY_SELECTION', 'Sélectionne au moins une carte.'));
  if (cards.every((c) => c.rank === first.rank)) {
    return ok({ kind: 'set', rank: first.rank, size: cards.length });
  }
  if (options.runs && isRun(cards)) {
    const ranks = cards.map((c) => c.rank).sort((a, b) => basePosition(a) - basePosition(b));
    return ok({ kind: 'run', ranks, length: ranks.length });
  }
  return err(
    ruleError(
      'INVALID_COMBINATION',
      options.runs
        ? 'Les cartes doivent avoir la même valeur, ou former une suite d’au moins 3 valeurs.'
        : 'Les cartes doivent toutes avoir la même valeur.',
    ),
  );
}

function isRun(cards: readonly Card[]): boolean {
  if (cards.length < MIN_RUN_LENGTH) return false;
  const positions = cards.map((c) => basePosition(c.rank)).sort((a, b) => a - b);
  return positions.every((p, i) => i === 0 || p === (positions[i - 1] as number) + 1);
}

export function isSquare(combination: Combination): boolean {
  return combination.kind === 'set' && combination.size === SQUARE_SIZE;
}

export function combinationRanks(combination: Combination): readonly Rank[] {
  return combination.kind === 'set' ? [combination.rank] : combination.ranks;
}
