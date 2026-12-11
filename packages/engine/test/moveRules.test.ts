import { describe, expect, it } from 'vitest';
import type { Rank } from '../src/cards';
import type { Combination } from '../src/combination';
import { playEffects, validatePlay, type TrickContext } from '../src/moveRules';

const set = (rank: Rank, size = 1): Combination => ({ kind: 'set', rank, size });
const run = (...ranks: Rank[]): Combination => ({
  kind: 'run',
  ranks,
  length: ranks.length,
});

const base: TrickContext = {
  current: null,
  orNothingRank: null,
  revolution: false,
  variants: { revolution: false, squareCutsAll: false },
};
const ctx = (over: Partial<TrickContext>): TrickContext => ({ ...base, ...over });

describe('validation d’un coup', () => {
  it('accepte toute combinaison pour ouvrir un pli', () => {
    expect(validatePlay(base, set(2, 3)).ok).toBe(true);
    expect(validatePlay(base, run(3, 4, 5)).ok).toBe(true);
  });

  it('exige le même nombre de cartes', () => {
    expect(validatePlay(ctx({ current: set(5, 2) }), set(9, 1))).toMatchObject({
      ok: false,
      error: { code: 'WRONG_COUNT' },
    });
    expect(validatePlay(ctx({ current: set(5, 2) }), set(9, 3))).toMatchObject({ ok: false });
  });

  it('accepte une valeur égale ou supérieure', () => {
    expect(validatePlay(ctx({ current: set(9, 2) }), set(9, 2)).ok).toBe(true);
    expect(validatePlay(ctx({ current: set(9, 2) }), set(13, 2)).ok).toBe(true);
    expect(validatePlay(ctx({ current: set(14) }), set(7)).ok).toBe(true);
  });

  it('refuse une valeur inférieure', () => {
    expect(validatePlay(ctx({ current: set(9) }), set(8))).toMatchObject({
      ok: false,
      error: { code: 'TOO_WEAK' },
    });
    expect(validatePlay(ctx({ current: set(7) }), set(14))).toMatchObject({ ok: false });
  });

  it('compare selon l’ordre inversé en révolution', () => {
    const rev = ctx({ current: set(9), revolution: true });
    expect(validatePlay(rev, set(8)).ok).toBe(true);
    expect(validatePlay(rev, set(10))).toMatchObject({ ok: false, error: { code: 'TOO_WEAK' } });
  });

  it('impose la valeur sous « ou rien »', () => {
    const orNothing = ctx({ current: set(9), orNothingRank: 9 });
    expect(validatePlay(orNothing, set(9)).ok).toBe(true);
    expect(validatePlay(orNothing, set(10))).toMatchObject({
      ok: false,
      error: { code: 'MUST_MATCH_OR_PASS' },
    });
  });

  it('refuse de mélanger suite et groupe', () => {
    expect(validatePlay(ctx({ current: set(5, 3) }), run(3, 4, 5))).toMatchObject({
      ok: false,
      error: { code: 'WRONG_KIND' },
    });
    expect(validatePlay(ctx({ current: run(3, 4, 5) }), set(9, 3))).toMatchObject({
      ok: false,
      error: { code: 'WRONG_KIND' },
    });
  });

  it('recouvre une suite par une suite de même longueur dont la plus haute carte est plus forte', () => {
    const current = ctx({ current: run(3, 4, 5) });
    expect(validatePlay(current, run(4, 5, 6)).ok).toBe(true);
    expect(validatePlay(current, run(3, 4, 5))).toMatchObject({
      ok: false,
      error: { code: 'TOO_WEAK' },
    });
    expect(validatePlay(current, run(4, 5, 6, 8))).toMatchObject({
      ok: false,
      error: { code: 'WRONG_COUNT' },
    });
  });

  it('compare les suites selon l’ordre inversé en révolution', () => {
    const rev = ctx({ current: run(4, 5, 6), revolution: true });
    expect(validatePlay(rev, run(3, 4, 5)).ok).toBe(true);
    expect(validatePlay(rev, run(5, 6, 8)).ok).toBe(false);
  });

  describe('carré coupe tout', () => {
    const cutting = { revolution: false, squareCutsAll: true };

    it('activée : un carré se pose sur n’importe quoi, même sous « ou rien »', () => {
      expect(validatePlay(ctx({ current: set(14), variants: cutting }), set(3, 4)).ok).toBe(true);
      expect(validatePlay(ctx({ current: set(8, 5), variants: cutting }), set(3, 4)).ok).toBe(true);
      expect(validatePlay(ctx({ current: run(3, 4, 5), variants: cutting }), set(3, 4)).ok).toBe(
        true,
      );
      expect(
        validatePlay(ctx({ current: set(9), orNothingRank: 9, variants: cutting }), set(3, 4)).ok,
      ).toBe(true);
    });

    it('désactivée : un carré suit les règles normales', () => {
      expect(validatePlay(ctx({ current: set(14) }), set(3, 4)).ok).toBe(false);
      expect(validatePlay(ctx({ current: set(9, 4) }), set(3, 4)).ok).toBe(false);
    });
  });
});

describe('effets d’un coup', () => {
  it('déclenche « ou rien » quand on pose la même valeur', () => {
    expect(playEffects(ctx({ current: set(9) }), set(9)).orNothingRank).toBe(9);
    expect(playEffects(ctx({ current: set(9) }), set(10)).orNothingRank).toBeNull();
    expect(playEffects(base, set(9)).orNothingRank).toBeNull();
  });

  it('conserve « ou rien » jusqu’à la fin du pli', () => {
    expect(playEffects(ctx({ current: set(9), orNothingRank: 9 }), set(9)).orNothingRank).toBe(9);
  });

  it('termine le pli quand on pose un 7, quel que soit leur nombre', () => {
    expect(playEffects(base, set(7)).endsTrick).toBe(true);
    expect(playEffects(ctx({ current: set(14, 3) }), set(7, 3)).endsTrick).toBe(true);
    expect(playEffects(base, set(14)).endsTrick).toBe(false);
  });

  it('termine le pli sur un 2 en révolution, plus sur un 7', () => {
    expect(playEffects(ctx({ revolution: true }), set(2)).endsTrick).toBe(true);
    expect(playEffects(ctx({ revolution: true }), set(7)).endsTrick).toBe(false);
  });

  it('termine le pli sur une suite qui finit par la carte la plus forte', () => {
    expect(playEffects(base, run(13, 14, 7)).endsTrick).toBe(true);
    expect(playEffects(base, run(12, 13, 14)).endsTrick).toBe(false);
    expect(playEffects(ctx({ revolution: true }), run(2, 3, 4)).endsTrick).toBe(true);
  });

  it('révolution activée : un carré exact inverse l’ordre, un groupe de 5 non', () => {
    const variants = { revolution: true, squareCutsAll: false };
    expect(playEffects(ctx({ variants }), set(9, 4)).togglesRevolution).toBe(true);
    expect(playEffects(ctx({ variants }), set(9, 5)).togglesRevolution).toBe(false);
    expect(playEffects(ctx({ variants }), set(9, 3)).togglesRevolution).toBe(false);
  });

  it('révolution désactivée : un carré n’inverse rien', () => {
    expect(playEffects(base, set(9, 4)).togglesRevolution).toBe(false);
  });

  it('carré coupe tout activée : un carré termine le pli', () => {
    const variants = { revolution: false, squareCutsAll: true };
    expect(playEffects(ctx({ variants }), set(3, 4)).endsTrick).toBe(true);
    expect(playEffects(ctx({ variants }), set(3, 5)).endsTrick).toBe(false);
  });

  it('carré coupe tout désactivée : un carré ne termine pas le pli', () => {
    expect(playEffects(base, set(3, 4)).endsTrick).toBe(false);
  });

  it('cumule révolution et carré coupe tout', () => {
    const effects = playEffects(
      ctx({ variants: { revolution: true, squareCutsAll: true } }),
      set(5, 4),
    );
    expect(effects).toMatchObject({ endsTrick: true, togglesRevolution: true });
  });

  it('évalue la fin de pli avant l’inversion : un carré de 7 termine le pli', () => {
    const effects = playEffects(
      ctx({ variants: { revolution: true, squareCutsAll: false } }),
      set(7, 4),
    );
    expect(effects).toMatchObject({ endsTrick: true, togglesRevolution: true });
  });
});
