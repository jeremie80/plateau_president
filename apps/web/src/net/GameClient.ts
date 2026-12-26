import type { Ack, GameSettings, RoomView, Session, TableView } from '@president/protocol';
import type { SessionStore } from './sessionStore';

/** Sous-ensemble de la socket Socket.IO utilisé ici : permet de tester sans réseau. */
export interface SocketLike {
  readonly connected: boolean;
  on(event: string, handler: (...args: never[]) => void): unknown;
  emit(event: string, ...args: unknown[]): unknown;
}

export type ConnectionState = 'connecting' | 'online' | 'offline';

export interface ClientState {
  readonly connection: ConnectionState;
  readonly session: Session | null;
  readonly room: RoomView | null;
  readonly table: TableView | null;
  /** Message à montrer à l'utilisateur (session perdue, etc.). */
  readonly notice: string | null;
}

export const REQUEST_TIMEOUT_MS = 8000;

const INITIAL_STATE: ClientState = {
  connection: 'connecting',
  session: null,
  room: null,
  table: null,
  notice: null,
};

export class GameClient {
  private state: ClientState = INITIAL_STATE;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly socket: SocketLike,
    private readonly store: SessionStore,
  ) {
    socket.on('connect', () => {
      this.update({ connection: 'online' });
      void this.resumeCurrent();
    });
    socket.on('disconnect', () => this.update({ connection: 'offline' }));
    socket.on('room', (room: RoomView) => this.update({ room }));
    socket.on('table', (table: TableView | null) => this.update({ table }));
  }

  getState = (): ClientState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  async createRoom(nickname: string): Promise<Ack<Session>> {
    return this.enter(await this.request<Session>('createRoom', { nickname }), nickname);
  }

  async joinRoom(code: string, nickname: string): Promise<Ack<Session>> {
    return this.enter(await this.request<Session>('joinRoom', { code, nickname }), nickname);
  }

  lastKnownSession() {
    return this.store.lastKnown();
  }

  async resumeLast(): Promise<Ack<Session>> {
    const known = this.store.lastKnown();
    if (!known)
      return {
        ok: false,
        error: { code: 'SESSION_NOT_FOUND', message: 'Aucune partie à reprendre.' },
      };
    return this.resume(known.session, known.nickname);
  }

  async leave(): Promise<Ack> {
    const response = await this.request('leaveRoom');
    this.store.clear();
    this.update({ session: null, room: null, table: null });
    return response;
  }

  updateSettings = (settings: GameSettings) => this.request('updateSettings', settings);
  startGame = () => this.request('startGame');
  play = (cardIds: string[]) => this.request('play', { cardIds });
  pass = () => this.request('pass');
  giveBack = (cardIds: string[]) => this.request('giveBack', { cardIds });
  ready = () => this.request('ready');
  nextRound = () => this.request('nextRound');
  backToLobby = () => this.request('backToLobby');
  endGame = () => this.request('endGame');
  dismissNotice = () => this.update({ notice: null });

  private async resumeCurrent(): Promise<void> {
    const session = this.store.current();
    const known = this.store.lastKnown();
    if (session) await this.resume(session, known?.nickname ?? '');
  }

  private async resume(session: Session, nickname: string): Promise<Ack<Session>> {
    const response = await this.request<Session>('resume', {
      code: session.code,
      token: session.token,
    });
    if (!response.ok) {
      this.store.clear();
      this.update({ session: null, room: null, table: null, notice: response.error.message });
      return response;
    }
    return this.enter(response, nickname);
  }

  private enter(response: Ack<Session>, nickname: string): Ack<Session> {
    if (response.ok) {
      this.store.save(response.data, nickname);
      this.update({ session: response.data, notice: null });
    }
    return response;
  }

  private request<T = null>(event: string, payload?: unknown): Promise<Ack<T>> {
    return new Promise((resolve) => {
      const timer = setTimeout(
        () =>
          resolve({
            ok: false,
            error: { code: 'TIMEOUT', message: 'Le serveur ne répond pas. Vérifie ta connexion.' },
          }),
        REQUEST_TIMEOUT_MS,
      );
      const ack = (response: Ack<T>) => {
        clearTimeout(timer);
        resolve(response);
      };
      if (payload === undefined) this.socket.emit(event, ack);
      else this.socket.emit(event, payload, ack);
    });
  }

  private update(patch: Partial<ClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
