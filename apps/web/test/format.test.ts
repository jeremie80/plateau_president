import { describe, expect, it } from 'vitest';
import {
  activeVariantLabels,
  cardFace,
  combinationText,
  historyText,
  isRedSuit,
  orNothingText,
  secondsLeft,
  suitSymbol,
  titleLabel,
} from '../src/presentation/format';

const names = (id: string) => ({ a: 'Ana', b: 'Bob' })[id] ?? '?';

describe('cartes', () => {
  it('affichent une valeur courte et un symbole', () => {
    expect(cardFace({ id: 'x', rank: 11, suit: 'hearts' })).toBe('V');
    expect(cardFace({ id: 'x', rank: 12, suit: 'hearts' })).toBe('D');
    expect(cardFace({ id: 'x', rank: 13, suit: 'hearts' })).toBe('R');
    expect(cardFace({ id: 'x', rank: 14, suit: 'hearts' })).toBe('A');
    expect(cardFace({ id: 'x', rank: 10, suit: 'hearts' })).toBe('10');
    expect(suitSymbol('hearts')).toBe('♥');
    expect(suitSymbol('spades')).toBe('♠');
    expect(suitSymbol('diamonds')).toBe('♦');
    expect(suitSymbol('clubs')).toBe('♣');
    expect(isRedSuit('diamonds')).toBe(true);
    expect(isRedSuit('clubs')).toBe(false);
  });
});

describe('titres', () => {
  it('sont en toutes lettres', () => {
    expect(titleLabel('president')).toBe('Président');
    expect(titleLabel('vicePresident')).toBe('Vice-Président');
    expect(titleLabel('neutral')).toBe('Neutre');
    expect(titleLabel('viceTrouDuCul')).toBe('Vice-Trou du cul');
    expect(titleLabel('trouDuCul')).toBe('Trou du cul');
  });
});

describe('combinaisons', () => {
  it('sont nommées selon leur taille', () => {
    expect(combinationText({ kind: 'set', rank: 9, size: 1 })).toBe('un 9');
    expect(combinationText({ kind: 'set', rank: 12, size: 2 })).toBe('une paire de Dame');
    expect(combinationText({ kind: 'set', rank: 14, size: 3 })).toBe('un brelan d’As');
    expect(combinationText({ kind: 'set', rank: 8, size: 4 })).toBe('un carré de 8');
    expect(combinationText({ kind: 'set', rank: 5, size: 6 })).toBe('six 5');
    expect(combinationText({ kind: 'run', ranks: [13, 14, 7], length: 3 })).toBe(
      'une suite Roi-As-7',
    );
  });

  it('« ou rien » se lit clairement', () => {
    expect(orNothingText(9)).toBe('9 ou rien !');
    expect(orNothingText(11)).toBe('Valet ou rien !');
  });
});

describe('historique', () => {
  it('raconte chaque événement', () => {
    expect(
      historyText(
        { type: 'play', playerId: 'a', cards: [], combination: { kind: 'set', rank: 9, size: 2 } },
        names,
      ),
    ).toBe('Ana pose une paire de 9');
    expect(historyText({ type: 'pass', playerId: 'b' }, names)).toBe('Bob passe');
    expect(historyText({ type: 'pass', playerId: 'b', automatic: true }, names)).toBe(
      'Bob passe (temps écoulé)',
    );
    expect(historyText({ type: 'trickEnd', leaderId: 'a' }, names)).toBe(
      'Pli terminé : Ana commence',
    );
    expect(historyText({ type: 'revolution', active: true }, names)).toBe(
      'Révolution ! L’ordre est inversé',
    );
    expect(historyText({ type: 'revolution', active: false }, names)).toBe(
      'Contre-révolution : ordre normal',
    );
    expect(historyText({ type: 'finished', playerId: 'a', penalized: false }, names)).toBe(
      'Ana n’a plus de cartes',
    );
    expect(historyText({ type: 'finished', playerId: 'b', penalized: true }, names)).toBe(
      'Bob finit sur la carte la plus forte : Trou du cul !',
    );
  });
});

describe('variantes', () => {
  it('liste les variantes actives', () => {
    expect(
      activeVariantLabels({
        revolution: true,
        forbiddenFinish: false,
        squareCutsAll: true,
        runs: false,
      }),
    ).toEqual(['Révolution', 'Carré coupe tout']);
    expect(
      activeVariantLabels({
        revolution: false,
        forbiddenFinish: true,
        squareCutsAll: false,
        runs: true,
      }),
    ).toEqual(['Interdit de finir sur la plus forte', 'Suites']);
  });
});

describe('compte à rebours', () => {
  it('arrondit à la seconde supérieure et ne descend pas sous zéro', () => {
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 12_000)).toBe(0);
  });
});
