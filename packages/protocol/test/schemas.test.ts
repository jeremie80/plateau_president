import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TURN_SECONDS,
  defaultSettings,
  gameRulesFrom,
  nicknameSchema,
  roomCodeSchema,
  settingsSchema,
  cardIdsSchema,
} from '../src/schemas';

describe('pseudo', () => {
  it('est nettoyé de ses espaces et limité à 20 caractères', () => {
    expect(nicknameSchema.parse('  Léa  ')).toBe('Léa');
    expect(nicknameSchema.safeParse('').success).toBe(false);
    expect(nicknameSchema.safeParse('   ').success).toBe(false);
    expect(nicknameSchema.safeParse('x'.repeat(21)).success).toBe(false);
  });

  it('refuse les caractères de contrôle', () => {
    expect(nicknameSchema.safeParse('a\u0000b').success).toBe(false);
  });
});

describe('code de salon', () => {
  it('est mis en majuscules et limité à l’alphabet sans caractères ambigus', () => {
    expect(roomCodeSchema.parse(' abcde ')).toBe('ABCDE');
    expect(roomCodeSchema.safeParse('ABCD').success).toBe(false);
    expect(roomCodeSchema.safeParse('ABCD0').success).toBe(false);
    expect(roomCodeSchema.safeParse('ABCDI').success).toBe(false);
  });
});

describe('paramètres de partie', () => {
  it('ont des valeurs par défaut : nombre de jeux automatique, délai de 15 s, aucune variante', () => {
    expect(defaultSettings()).toEqual({
      rounds: 5,
      deckCount: null,
      turnSeconds: DEFAULT_TURN_SECONDS,
      variants: { revolution: false, forbiddenFinish: false, squareCutsAll: false, runs: false },
    });
    expect(DEFAULT_TURN_SECONDS).toBe(15);
  });

  it('sont bornés', () => {
    const base = defaultSettings();
    expect(settingsSchema.safeParse(base).success).toBe(true);
    expect(settingsSchema.safeParse({ ...base, rounds: 0 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, rounds: 21 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, deckCount: 0 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, deckCount: 5 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, deckCount: 2 }).success).toBe(true);
    expect(settingsSchema.safeParse({ ...base, turnSeconds: 4 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, turnSeconds: 121 }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, turnSeconds: null }).success).toBe(true);
    expect(settingsSchema.safeParse({ ...base, rounds: 2.5 }).success).toBe(false);
  });

  it('refusent des champs inconnus', () => {
    expect(settingsSchema.safeParse({ ...defaultSettings(), jokers: true }).success).toBe(false);
  });

  it('se traduisent en règles du moteur, avec le nombre de jeux selon les joueurs si automatique', () => {
    expect(gameRulesFrom(defaultSettings(), 8)).toEqual({
      rounds: 5,
      deckCount: 2,
      variants: defaultSettings().variants,
    });
    expect(gameRulesFrom({ ...defaultSettings(), deckCount: 3 }, 4).deckCount).toBe(3);
  });
});

describe('sélection de cartes', () => {
  it('accepte de 1 à 60 identifiants courts', () => {
    expect(cardIdsSchema.safeParse(['12-hearts-0']).success).toBe(true);
    expect(cardIdsSchema.safeParse([]).success).toBe(false);
    expect(cardIdsSchema.safeParse(Array(61).fill('a')).success).toBe(false);
    expect(cardIdsSchema.safeParse(['x'.repeat(31)]).success).toBe(false);
  });
});
