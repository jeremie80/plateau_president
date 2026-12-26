import type { PlayerView, RuleError } from '@president/engine';
import type { GameSettings } from './schemas';

export type RoomStatus = 'lobby' | 'playing';

export interface PlayerSummary {
  readonly id: string;
  readonly nickname: string;
  readonly connected: boolean;
  readonly isHost: boolean;
}

export interface RoomView {
  readonly code: string;
  readonly meId: string;
  readonly hostId: string;
  readonly status: RoomStatus;
  readonly players: readonly PlayerSummary[];
  readonly settings: GameSettings;
  /** Nombre de jeux qui sera réellement utilisé avec les joueurs présents. */
  readonly effectiveDeckCount: number | null;
}

export interface TableView {
  readonly game: PlayerView;
  /** Échéance du tour en cours (horodatage ms), ou null sans délai. */
  readonly turnDeadline: number | null;
  /** Échéance du lancement automatique de la manche suivante, ou null. */
  readonly nextRoundAt: number | null;
}

export interface Session {
  readonly code: string;
  readonly token: string;
  readonly playerId: string;
}

export type AckError = RuleError | { readonly code: string; readonly message: string };
export type Ack<T = null> = { ok: true; data: T } | { ok: false; error: AckError };
export type AckCallback<T = null> = (response: Ack<T>) => void;

export interface ClientToServerEvents {
  createRoom: (payload: { nickname: string }, ack: AckCallback<Session>) => void;
  joinRoom: (payload: { code: string; nickname: string }, ack: AckCallback<Session>) => void;
  resume: (payload: { code: string; token: string }, ack: AckCallback<Session>) => void;
  leaveRoom: (ack: AckCallback) => void;
  updateSettings: (settings: GameSettings, ack: AckCallback) => void;
  startGame: (ack: AckCallback) => void;
  play: (payload: { cardIds: string[] }, ack: AckCallback) => void;
  pass: (ack: AckCallback) => void;
  giveBack: (payload: { cardIds: string[] }, ack: AckCallback) => void;
  /** Fin de la présentation de l'échange pour ce joueur. */
  ready: (ack: AckCallback) => void;
  nextRound: (ack: AckCallback) => void;
  backToLobby: (ack: AckCallback) => void;
  endGame: (ack: AckCallback) => void;
}

export interface ServerToClientEvents {
  room: (view: RoomView) => void;
  table: (view: TableView | null) => void;
}
