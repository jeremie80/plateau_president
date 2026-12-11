import { describe, expect, it } from 'vitest';
import { analyzeCombination } from '../src/combination';
import { cards } from './helpers';

const noRuns = { runs: false };
const withRuns = { runs: true };

describe('combinaisons de même valeur', () => {
  it.each([1, 2, 3, 4, 5, 8])('reconnaît un groupe de %i carte(s)', (size) => {
    const result = analyzeCombination(cards(...Array<9>(size).fill(9)), noRuns);
    expect(result).toEqual({ ok: true, value: { kind: 'set', rank: 9, size } });
  });

  it('refuse une sélection vide', () => {
    expect(analyzeCombination([], noRuns)).toMatchObject({
      ok: false,
      error: { code: 'EMPTY_SELECTION' },
    });
  });

  it('refuse des valeurs différentes hors suite', () => {
    expect(analyzeCombination(cards(9, 10), noRuns)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_COMBINATION' },
    });
  });
});

describe('suites', () => {
  it('sont refusées quand la variante est désactivée', () => {
    expect(analyzeCombination(cards(3, 4, 5), noRuns)).toMatchObject({ ok: false });
  });

  it('reconnaît une suite de 3 valeurs consécutives, peu importe l’ordre de sélection', () => {
    expect(analyzeCombination(cards(5, 3, 4), withRuns)).toEqual({
      ok: true,
      value: { kind: 'run', ranks: [3, 4, 5], length: 3 },
    });
  });

  it('saute le 7 : 5-6-8 est une suite', () => {
    expect(analyzeCombination(cards(5, 6, 8), withRuns)).toMatchObject({
      ok: true,
      value: { kind: 'run' },
    });
  });

  it('place le 7 en haut : Roi-As-7 est une suite', () => {
    expect(analyzeCombination(cards(13, 14, 7), withRuns)).toMatchObject({
      ok: true,
      value: { kind: 'run', ranks: [13, 14, 7] },
    });
  });

  it('refuse 6-7-8 (le 7 n’est pas entre le 6 et le 8)', () => {
    expect(analyzeCombination(cards(6, 7, 8), withRuns)).toMatchObject({ ok: false });
  });

  it('refuse une suite de moins de 3 cartes', () => {
    expect(analyzeCombination(cards(3, 4), withRuns)).toMatchObject({ ok: false });
  });

  it('refuse une suite avec un trou ou un doublon', () => {
    expect(analyzeCombination(cards(3, 4, 6), withRuns)).toMatchObject({ ok: false });
    expect(analyzeCombination(cards(3, 4, 4, 5), withRuns)).toMatchObject({ ok: false });
  });

  it('accepte une longue suite', () => {
    expect(analyzeCombination(cards(9, 10, 11, 12, 13, 14, 7), withRuns)).toMatchObject({
      ok: true,
      value: { kind: 'run', length: 7 },
    });
  });
});
