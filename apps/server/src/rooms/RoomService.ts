import { err, ok, type GameAction, type Result, type Rng } from '@president/engine';
import {
  cardIdsSchema,
  nicknameSchema,
  roomCodeSchema,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  settingsSchema,
  tokenSchema,
  type AckError,
  type Session,
  type TableView,
} from '@president/protocol';
import type { z } from 'zod';
import { roomError } from './errors';
import type { IdFactory } from './ids';
import { Room, type RoomPlayer } from './Room';
import { RoomTimers } from './RoomTimers';

export const LOBBY_GRACE_MS = 60_000;
export const ROOM_TTL_MS = 10 * 60_000;
export const NEXT_ROUND_DELAY_MS = 30_000;
/** Sans délai réglé, un joueur déconnecté ne doit pas bloquer la table indéfiniment. */
export const DISCONNECTED_TURN_MS = 15_000;
const EXCHANGE_DELAY_FACTOR = 2;
/** Temps laissé pour voir le résultat de l'échange, même sans délai de tour réglé. */
export const REVEAL_DELAY_MS = 5_000;

export interface RoomServiceDeps {
  readonly ids: IdFactory;
  readonly rng: Rng;
  readonly notify: (room: Room) => void;
}

type ServiceResult<T = null> = Result<T, AckError>;

export class RoomService {
  private readonly rooms = new Map<string, Room>();
  private readonly timers = new Map<string, RoomTimers>();

  constructor(private readonly deps: RoomServiceDeps) {}

  room(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  createRoom(rawNickname: unknown): ServiceResult<Session> {
    const nickname = parse(nicknameSchema, rawNickname);
    if (!nickname.ok) return nickname;
    const room = new Room(this.newCode(), this.deps.ids);
    this.rooms.set(room.code, room);
    this.timers.set(room.code, new RoomTimers());
    return this.enter(room, room.join(nickname.value));
  }

  joinRoom(rawCode: unknown, rawNickname: unknown): ServiceResult<Session> {
    const nickname = parse(nicknameSchema, rawNickname);
    if (!nickname.ok) return nickname;
    const room = this.findRoom(rawCode);
    if (!room.ok) return room;
    return this.enter(room.value, room.value.join(nickname.value));
  }

  resume(rawCode: unknown, rawToken: unknown): ServiceResult<Session> {
    const token = parse(tokenSchema, rawToken);
    if (!token.ok) return token;
    const room = this.findRoom(rawCode);
    if (!room.ok) return room;
    const player = room.value.findByToken(token.value);
    if (!player)
      return err(roomError('SESSION_NOT_FOUND', 'Ta place dans ce salon n’existe plus.'));
    room.value.setConnected(player.id, true);
    player.left = false;
    return this.enter(room.value, ok(player));
  }

  disconnect(code: string, playerId: string): void {
    const room = this.rooms.get(code);
    if (!room?.find(playerId)) return;
    room.setConnected(playerId, false);
    const timers = this.timersOf(room);
    if (room.status === 'lobby') {
      timers.scheduleKick(playerId, LOBBY_GRACE_MS, () => {
        room.leave(playerId);
        this.changed(room);
      });
    }
    if (room.allDisconnected()) timers.scheduleCleanup(ROOM_TTL_MS, () => this.deleteRoom(room));
    this.changed(room);
  }

  leaveRoom(code: string, playerId: string): ServiceResult {
    return this.withMember(code, playerId, (room) => {
      this.timersOf(room).cancelKick(playerId);
      room.leave(playerId);
      return ok(null);
    });
  }

  updateSettings(code: string, playerId: string, rawSettings: unknown): ServiceResult {
    const settings = parse(settingsSchema, rawSettings);
    if (!settings.ok) return settings;
    return this.withMember(code, playerId, (room) => room.updateSettings(playerId, settings.value));
  }

  startGame(code: string, playerId: string): ServiceResult {
    return this.withMember(code, playerId, (room) => room.start(playerId, this.deps.rng));
  }

  play(code: string, playerId: string, rawCardIds: unknown): ServiceResult {
    const cardIds = parse(cardIdsSchema, rawCardIds);
    if (!cardIds.ok) return cardIds;
    return this.act(code, playerId, { type: 'play', playerId, cardIds: cardIds.value });
  }

  pass(code: string, playerId: string): ServiceResult {
    return this.act(code, playerId, { type: 'pass', playerId });
  }

  giveBack(code: string, playerId: string, rawCardIds: unknown): ServiceResult {
    const cardIds = parse(cardIdsSchema, rawCardIds);
    if (!cardIds.ok) return cardIds;
    return this.act(code, playerId, { type: 'giveBack', playerId, cardIds: cardIds.value });
  }

  ready(code: string, playerId: string): ServiceResult {
    return this.act(code, playerId, { type: 'ready', playerId });
  }

  nextRound(code: string, playerId: string): ServiceResult {
    return this.withMember(code, playerId, (room) => room.nextRound(playerId, this.deps.rng));
  }

  endGame(code: string, playerId: string): ServiceResult {
    return this.withMember(code, playerId, (room) => room.endGame(playerId));
  }

  backToLobby(code: string, playerId: string): ServiceResult {
    return this.withMember(code, playerId, (room) => room.backToLobby(playerId));
  }

  tableView(code: string, playerId: string): TableView | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    const timers = this.timersOf(room);
    return room.tableView(playerId, timers.turnDeadline, timers.nextRoundAt);
  }

  private act(code: string, playerId: string, action: GameAction): ServiceResult {
    return this.withMember(code, playerId, (room) => room.act(action));
  }

  private withMember(
    code: string,
    playerId: string,
    operation: (room: Room) => ServiceResult,
  ): ServiceResult {
    const room = this.rooms.get(code);
    if (!room) return err(roomNotFound());
    if (!room.find(playerId))
      return err(roomError('NOT_IN_ROOM', 'Tu ne fais pas partie de ce salon.'));
    const result = operation(room);
    if (result.ok) this.changed(room);
    return result;
  }

  private enter(room: Room, joined: ServiceResult<RoomPlayer>): ServiceResult<Session> {
    if (!joined.ok) {
      if (room.isEmpty()) this.deleteRoom(room);
      return joined;
    }
    const timers = this.timersOf(room);
    timers.cancelKick(joined.value.id);
    timers.cancelCleanup();
    this.changed(room);
    return ok({ code: room.code, token: joined.value.token, playerId: joined.value.id });
  }

  private findRoom(rawCode: unknown): ServiceResult<Room> {
    const code = parse(roomCodeSchema, rawCode);
    if (!code.ok) return code;
    const room = this.rooms.get(code.value);
    return room ? ok(room) : err(roomNotFound());
  }

  private changed(room: Room): void {
    if (room.isEmpty()) {
      this.deleteRoom(room);
      return;
    }
    this.reschedule(room);
    this.deps.notify(room);
  }

  private reschedule(room: Room): void {
    const timers = this.timersOf(room);
    const game = room.game;
    const revealing = game?.status === 'inRound' && game.round.phase === 'reveal';
    if (revealing && timers.revealScheduled) return;
    timers.clearGame();
    if (revealing) {
      timers.scheduleReveal(REVEAL_DELAY_MS, () => this.expireTurn(room));
      return;
    }
    if (game?.status === 'roundOver') {
      timers.scheduleNextRound(NEXT_ROUND_DELAY_MS, () => {
        room.nextRound(null, this.deps.rng);
        this.changed(room);
      });
      return;
    }
    if (game?.status !== 'inRound') return;
    const delay = this.turnDelay(room);
    if (delay === null) return;
    timers.scheduleTurn(delay, () => this.expireTurn(room));
  }

  private expireTurn(room: Room): void {
    room.applyTimeout();
    this.changed(room);
  }

  private turnDelay(room: Room): number | null {
    const round = room.game!.round;
    const exchanging = round.phase === 'exchange';
    const { turnSeconds } = room.settings;
    if (turnSeconds !== null) return turnSeconds * 1000 * (exchanging ? EXCHANGE_DELAY_FACTOR : 1);
    const actors = exchanging
      ? (round.exchange?.pending ?? []).map((p) => p.giverId)
      : [round.turn];
    const actorAway = actors.some((id) => id !== null && !room.find(id)?.connected);
    return actorAway ? DISCONNECTED_TURN_MS : null;
  }

  private deleteRoom(room: Room): void {
    this.timers.get(room.code)?.dispose();
    this.timers.delete(room.code);
    this.rooms.delete(room.code);
  }

  private timersOf(room: Room): RoomTimers {
    return this.timers.get(room.code) as RoomTimers;
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from(
        { length: ROOM_CODE_LENGTH },
        () => ROOM_CODE_ALPHABET[Math.floor(this.deps.rng() * ROOM_CODE_ALPHABET.length)],
      ).join('');
      if (!this.rooms.has(code)) return code;
    }
  }
}

function parse<T>(schema: z.ZodType<T>, raw: unknown): ServiceResult<T> {
  const result = schema.safeParse(raw);
  if (result.success) return ok(result.data);
  const message = result.error.issues[0]?.message ?? 'Données invalides.';
  return err(roomError('INVALID_PAYLOAD', message));
}

function roomNotFound(): AckError {
  return roomError('ROOM_NOT_FOUND', 'Aucun salon ne correspond à ce code.');
}
