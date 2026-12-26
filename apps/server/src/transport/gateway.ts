import type { Result } from '@president/engine';
import type {
  Ack,
  AckError,
  ClientToServerEvents,
  ServerToClientEvents,
  Session,
} from '@president/protocol';
import type { Server, Socket } from 'socket.io';
import { roomError } from '../rooms/errors';
import type { Room } from '../rooms/Room';
import type { RoomService } from '../rooms/RoomService';
import { RateLimiter } from './RateLimiter';

interface SocketData {
  code?: string | undefined;
  playerId?: string | undefined;
}

export type GameIo = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type GameSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<string, never>,
  SocketData
>;
type Membership = { code: string; playerId: string };

const playerChannel = (playerId: string) => `player:${playerId}`;

export function broadcastRoom(io: GameIo, service: RoomService, room: Room): void {
  for (const player of room.players) {
    const channel = io.to(playerChannel(player.id));
    channel.emit('room', room.view(player.id));
    channel.emit('table', service.tableView(room.code, player.id));
  }
}

export function attachGateway(io: GameIo, service: RoomService): void {
  io.on('connection', (socket) => {
    const limiter = new RateLimiter({ capacity: 20, refillPerSecond: 10 });

    /** Enveloppe chaque gestionnaire : débit, accusé de réception toujours appelé, jamais d'exception perdue. */
    const handle = <T>(ack: unknown, run: () => Result<T, AckError>): void => {
      const reply = typeof ack === 'function' ? (ack as (r: Ack<T>) => void) : () => undefined;
      if (!limiter.take()) {
        reply({ ok: false, error: roomError('RATE_LIMITED', 'Trop d’actions, ralentis un peu.') });
        return;
      }
      try {
        const result = run();
        reply(result.ok ? { ok: true, data: result.value } : { ok: false, error: result.error });
      } catch (error) {
        console.error('Erreur inattendue dans un gestionnaire socket', error);
        reply({ ok: false, error: { code: 'INTERNAL', message: 'Erreur interne du serveur.' } });
      }
    };

    const member =
      (run: (m: Membership) => Result<null, AckError>) => (): Result<null, AckError> => {
        const { code, playerId } = socket.data;
        if (!code || !playerId) {
          return { ok: false, error: roomError('NOT_IN_ROOM', 'Rejoins d’abord un salon.') };
        }
        return run({ code, playerId });
      };

    const enter = (result: Result<Session, AckError>): Result<Session, AckError> => {
      if (result.ok) bindSession(io, service, socket, result.value);
      return result;
    };

    socket.on('createRoom', (payload, ack) =>
      handle(ack, () => enter(service.createRoom(payload?.nickname))),
    );
    socket.on('joinRoom', (payload, ack) =>
      handle(ack, () => enter(service.joinRoom(payload?.code, payload?.nickname))),
    );
    socket.on('resume', (payload, ack) =>
      handle(ack, () => enter(service.resume(payload?.code, payload?.token))),
    );
    socket.on('leaveRoom', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => {
          const result = service.leaveRoom(code, playerId);
          unbindSession(socket);
          return result;
        }),
      ),
    );
    socket.on('updateSettings', (settings, ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.updateSettings(code, playerId, settings)),
      ),
    );
    socket.on('startGame', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.startGame(code, playerId)),
      ),
    );
    socket.on('play', (payload, ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.play(code, playerId, payload?.cardIds)),
      ),
    );
    socket.on('pass', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.pass(code, playerId)),
      ),
    );
    socket.on('giveBack', (payload, ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.giveBack(code, playerId, payload?.cardIds)),
      ),
    );
    socket.on('ready', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.ready(code, playerId)),
      ),
    );
    socket.on('nextRound', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.nextRound(code, playerId)),
      ),
    );
    socket.on('endGame', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.endGame(code, playerId)),
      ),
    );
    socket.on('backToLobby', (ack) =>
      handle(
        ack,
        member(({ code, playerId }) => service.backToLobby(code, playerId)),
      ),
    );
    socket.on('disconnect', () => releaseSocket(io, service, socket));
  });
}

function bindSession(io: GameIo, service: RoomService, socket: GameSocket, session: Session): void {
  if (socket.data.playerId && socket.data.playerId !== session.playerId) {
    releaseSocket(io, service, socket);
  }
  socket.data.code = session.code;
  socket.data.playerId = session.playerId;
  void socket.join(playerChannel(session.playerId));
  const room = service.room(session.code);
  if (room) {
    socket.emit('room', room.view(session.playerId));
    socket.emit('table', service.tableView(session.code, session.playerId));
  }
}

function unbindSession(socket: GameSocket): void {
  if (socket.data.playerId) void socket.leave(playerChannel(socket.data.playerId));
  socket.data.code = undefined;
  socket.data.playerId = undefined;
}

/** Ne marque le joueur déconnecté que si aucun autre onglet ne porte sa session. */
function releaseSocket(io: GameIo, service: RoomService, socket: GameSocket): void {
  const { code, playerId } = socket.data;
  unbindSession(socket);
  if (!code || !playerId) return;
  const stillConnected = (io.sockets.adapter.rooms.get(playerChannel(playerId))?.size ?? 0) > 0;
  if (!stillConnected) service.disconnect(code, playerId);
}
