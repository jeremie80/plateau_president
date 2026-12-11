import type { AckError } from '@president/protocol';

export type RoomErrorCode =
  | 'NICKNAME_TAKEN'
  | 'ROOM_FULL'
  | 'GAME_IN_PROGRESS'
  | 'NOT_HOST'
  | 'NOT_ENOUGH_PLAYERS'
  | 'NO_GAME'
  | 'ROUND_IN_PROGRESS'
  | 'ROOM_NOT_FOUND'
  | 'SESSION_NOT_FOUND'
  | 'NOT_IN_ROOM'
  | 'INVALID_PAYLOAD'
  | 'RATE_LIMITED';

export const roomError = (code: RoomErrorCode, message: string): AckError => ({ code, message });
