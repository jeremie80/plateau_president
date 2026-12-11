export type RuleErrorCode =
  | 'EMPTY_SELECTION'
  | 'INVALID_COMBINATION'
  | 'CARDS_NOT_IN_HAND'
  | 'NOT_YOUR_TURN'
  | 'WRONG_PHASE'
  | 'WRONG_COUNT'
  | 'WRONG_KIND'
  | 'TOO_WEAK'
  | 'MUST_MATCH_OR_PASS'
  | 'LEADER_CANNOT_PASS'
  | 'NOT_EXCHANGING'
  | 'WRONG_EXCHANGE_COUNT'
  | 'UNKNOWN_PLAYER';

export interface RuleError {
  readonly code: RuleErrorCode;
  readonly message: string;
}

export const ruleError = (code: RuleErrorCode, message: string): RuleError => ({ code, message });
