export interface Variants {
  readonly revolution: boolean;
  readonly forbiddenFinish: boolean;
  readonly squareCutsAll: boolean;
  readonly runs: boolean;
}

export const NO_VARIANTS: Variants = {
  revolution: false,
  forbiddenFinish: false,
  squareCutsAll: false,
  runs: false,
};
