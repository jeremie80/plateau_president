import { randomBytes, randomUUID } from 'node:crypto';

export interface IdFactory {
  playerId(): string;
  /** Secret de reconnexion : 128 bits aléatoires en hexadécimal. */
  token(): string;
}

export const cryptoIds: IdFactory = {
  playerId: () => randomUUID(),
  token: () => randomBytes(16).toString('hex'),
};
