import type { Rank } from './cards';
import { combinationRanks, isSquare, type Combination } from './combination';
import { ruleError, type RuleError } from './errors';
import { rankLabel } from './labels';
import { rankStrength, strongestRank } from './ordering';
import { err, ok, type Result } from './result';

export interface TrickVariants {
  readonly revolution: boolean;
  readonly squareCutsAll: boolean;
}

export interface TrickContext {
  readonly current: Combination | null;
  readonly orNothingRank: Rank | null;
  readonly revolution: boolean;
  readonly variants: TrickVariants;
}

export interface PlayEffects {
  readonly orNothingRank: Rank | null;
  readonly endsTrick: boolean;
  readonly togglesRevolution: boolean;
}

export function validatePlay(context: TrickContext, played: Combination): Result<void, RuleError> {
  const { current } = context;
  if (current === null) return ok(undefined);
  if (context.variants.squareCutsAll && isSquare(played)) return ok(undefined);
  if (current.kind !== played.kind) {
    return err(
      ruleError(
        'WRONG_KIND',
        current.kind === 'run'
          ? 'Il faut poser une suite.'
          : 'Il faut poser des cartes de même valeur.',
      ),
    );
  }
  const expectedCount = cardCount(current);
  if (cardCount(played) !== expectedCount) {
    return err(ruleError('WRONG_COUNT', `Il faut poser exactement ${expectedCount} carte(s).`));
  }
  return played.kind === 'set' && current.kind === 'set'
    ? validateSet(context, current, played)
    : validateRun(context, current, played);
}

function validateSet(
  context: TrickContext,
  current: Combination & { kind: 'set' },
  played: Combination & { kind: 'set' },
): Result<void, RuleError> {
  if (context.orNothingRank !== null && played.rank !== context.orNothingRank) {
    return err(
      ruleError(
        'MUST_MATCH_OR_PASS',
        `${rankLabel(context.orNothingRank)} ou rien : pose cette valeur ou passe.`,
      ),
    );
  }
  if (
    rankStrength(played.rank, context.revolution) < rankStrength(current.rank, context.revolution)
  ) {
    return err(
      ruleError('TOO_WEAK', `Il faut une valeur égale ou supérieure à ${rankLabel(current.rank)}.`),
    );
  }
  return ok(undefined);
}

function validateRun(
  context: TrickContext,
  current: Combination,
  played: Combination,
): Result<void, RuleError> {
  if (topStrength(played, context.revolution) <= topStrength(current, context.revolution)) {
    return err(ruleError('TOO_WEAK', 'Il faut une suite dont la plus haute carte est plus forte.'));
  }
  return ok(undefined);
}

/** Les effets se calculent avec l'ordre en vigueur AVANT une éventuelle révolution déclenchée par ce coup. */
export function playEffects(context: TrickContext, played: Combination): PlayEffects {
  const square = isSquare(played);
  return {
    orNothingRank: nextOrNothingRank(context, played),
    endsTrick:
      containsStrongest(played, context.revolution) || (context.variants.squareCutsAll && square),
    togglesRevolution: context.variants.revolution && square,
  };
}

function nextOrNothingRank(context: TrickContext, played: Combination): Rank | null {
  if (context.orNothingRank !== null) return context.orNothingRank;
  const { current } = context;
  const sameValue =
    current?.kind === 'set' && played.kind === 'set' && current.rank === played.rank;
  return sameValue ? played.rank : null;
}

export function containsStrongest(combination: Combination, revolution: boolean): boolean {
  return combinationRanks(combination).includes(strongestRank(revolution));
}

function topStrength(combination: Combination, revolution: boolean): number {
  return Math.max(...combinationRanks(combination).map((r) => rankStrength(r, revolution)));
}

export function cardCount(combination: Combination): number {
  return combination.kind === 'set' ? combination.size : combination.length;
}
