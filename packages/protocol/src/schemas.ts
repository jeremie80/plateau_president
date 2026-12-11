import { defaultDeckCount, type GameRules } from '@president/engine';
import { z } from 'zod';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const DEFAULT_TURN_SECONDS = 15;
export const MIN_TURN_SECONDS = 5;
export const MAX_TURN_SECONDS = 120;
export const MAX_ROUNDS = 20;
export const MAX_DECKS = 4;

export const nicknameSchema = z
  .string()
  .trim()
  .min(1, 'Choisis un pseudo.')
  .max(20, 'Le pseudo fait 20 caractères au plus.')
  .regex(/^[^\p{Cc}]+$/u, 'Le pseudo contient des caractères interdits.');

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`),
    `Le code fait ${ROOM_CODE_LENGTH} caractères.`,
  );

export const variantsSchema = z.strictObject({
  revolution: z.boolean(),
  forbiddenFinish: z.boolean(),
  squareCutsAll: z.boolean(),
  runs: z.boolean(),
});

export const settingsSchema = z.strictObject({
  rounds: z.number().int().min(1).max(MAX_ROUNDS),
  /** null : nombre de jeux choisi selon le nombre de joueurs. */
  deckCount: z.number().int().min(1).max(MAX_DECKS).nullable(),
  /** null : pas de délai. */
  turnSeconds: z.number().int().min(MIN_TURN_SECONDS).max(MAX_TURN_SECONDS).nullable(),
  variants: variantsSchema,
});

export type GameSettings = z.infer<typeof settingsSchema>;

export const cardIdsSchema = z.array(z.string().min(1).max(30)).min(1).max(60);

export const tokenSchema = z.string().regex(/^[a-f0-9]{32}$/);

export function defaultSettings(): GameSettings {
  return {
    rounds: 5,
    deckCount: null,
    turnSeconds: DEFAULT_TURN_SECONDS,
    variants: { revolution: false, forbiddenFinish: false, squareCutsAll: false, runs: false },
  };
}

export function gameRulesFrom(settings: GameSettings, playerCount: number): GameRules {
  return {
    rounds: settings.rounds,
    deckCount: settings.deckCount ?? defaultDeckCount(playerCount),
    variants: settings.variants,
  };
}
