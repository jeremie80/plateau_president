import type {
  Ack,
  ClientToServerEvents,
  RoomView,
  ServerToClientEvents,
  Session,
  TableView,
} from '@president/protocol';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGameServer, type GameServer } from '../src/app';
import { seededRng } from './support';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: GameServer;
let url: string;
const clients: Client[] = [];

beforeEach(async () => {
  server = createGameServer({ rng: seededRng(3) });
  const port = await server.listen(0);
  url = `http://localhost:${port}`;
});

afterEach(async () => {
  for (const c of clients.splice(0)) c.disconnect();
  await server.close();
});

async function client(): Promise<Client> {
  const socket: Client = connect(url, { transports: ['websocket'], forceNew: true });
  clients.push(socket);
  await new Promise<void>((resolve) => socket.on('connect', () => resolve()));
  return socket;
}

function nextEvent<E extends keyof ServerToClientEvents>(
  socket: Client,
  event: E,
  predicate: (payload: Parameters<ServerToClientEvents[E]>[0]) => boolean = () => true,
): Promise<Parameters<ServerToClientEvents[E]>[0]> {
  return new Promise((resolve) => {
    const handler = (payload: Parameters<ServerToClientEvents[E]>[0]) => {
      if (!predicate(payload)) return;
      socket.off(event, handler as never);
      resolve(payload);
    };
    socket.on(event, handler as never);
  });
}

async function call<T>(emit: (ack: (r: Ack<T>) => void) => void): Promise<Ack<T>> {
  return new Promise((resolve) => emit(resolve));
}

async function value<T>(emit: (ack: (r: Ack<T>) => void) => void): Promise<T> {
  const response = await call(emit);
  if (!response.ok) throw new Error(response.error.message);
  return response.data;
}

async function tableOfFour() {
  const sockets = await Promise.all([client(), client(), client(), client()]);
  const [host, ...others] = sockets as [Client, Client, Client, Client];
  const session = await value<Session>((ack) => host.emit('createRoom', { nickname: 'Ana' }, ack));
  const sessions = [session];
  for (const [i, socket] of others.entries()) {
    sessions.push(
      await value<Session>((ack) =>
        socket.emit('joinRoom', { code: session.code, nickname: `J${i}` }, ack),
      ),
    );
  }
  return { sockets, sessions, code: session.code };
}

describe('passerelle temps réel', () => {
  it('crée un salon et envoie sa vue au créateur', async () => {
    const socket = await client();
    const roomPromise = nextEvent(socket, 'room');
    const session = await value<Session>((ack) =>
      socket.emit('createRoom', { nickname: 'Ana' }, ack),
    );
    const view: RoomView = await roomPromise;
    expect(view.code).toBe(session.code);
    expect(view.meId).toBe(session.playerId);
    expect(session.token).toMatch(/^[a-f0-9]{32}$/);
  });

  it('prévient tous les joueurs quand quelqu’un rejoint', async () => {
    const [a, b] = [await client(), await client()];
    const session = await value<Session>((ack) => a.emit('createRoom', { nickname: 'Ana' }, ack));
    const seenByHost = nextEvent(a, 'room', (v) => v.players.length === 2);
    await value((ack) => b.emit('joinRoom', { code: session.code, nickname: 'Bob' }, ack));
    expect((await seenByHost).players.map((p) => p.nickname)).toEqual(['Ana', 'Bob']);
  });

  it('refuse les données invalides avec une explication', async () => {
    const socket = await client();
    const response = await call((ack) =>
      socket.emit('joinRoom', { code: 'ZZZZZ', nickname: '' }, ack),
    );
    expect(response).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
  });

  it('refuse une action de jeu sans salon', async () => {
    const socket = await client();
    expect(await call((ack) => socket.emit('pass', ack))).toMatchObject({
      ok: false,
      error: { code: 'NOT_IN_ROOM' },
    });
  });

  it('envoie à chaque joueur sa propre main seulement', async () => {
    const { sockets, sessions } = await tableOfFour();
    const tables = sockets.map((s) => nextEvent(s, 'table', (t) => t !== null));
    await value((ack) => sockets[0]!.emit('startGame', ack));
    const views = (await Promise.all(tables)) as TableView[];
    views.forEach((view, i) => {
      expect(view.game.me).toBe(sessions[i]!.playerId);
      expect(view.game.hand).toHaveLength(13);
    });
    const handIds = new Set(views[1]!.game.hand.map((c) => c.id));
    expect(views[0]!.game.hand.some((c) => handIds.has(c.id))).toBe(false);
  });

  it('joue un coup et refuse un coup hors tour', async () => {
    const { sockets } = await tableOfFour();
    const tables = sockets.map((s) => nextEvent(s, 'table', (t) => t !== null));
    await value((ack) => sockets[0]!.emit('startGame', ack));
    const views = (await Promise.all(tables)) as TableView[];
    const turnIndex = views.findIndex((v) => v.game.seats.find((x) => x.isTurn)?.id === v.game.me);
    const other = sockets[(turnIndex + 1) % 4]!;
    expect(await call((ack) => other.emit('pass', ack))).toMatchObject({
      ok: false,
      error: { code: 'NOT_YOUR_TURN' },
    });
    const afterPlay = nextEvent(other, 'table', (t) => t !== null && t.game.trick.current !== null);
    const cardId = views[turnIndex]!.game.hand[0]!.id;
    expect(
      await call((ack) => sockets[turnIndex]!.emit('play', { cardIds: [cardId] }, ack)),
    ).toEqual({
      ok: true,
      data: null,
    });
    expect(((await afterPlay) as TableView).game.trick.cards).toHaveLength(1);
  });

  it('reprend une session avec le jeton après une déconnexion', async () => {
    const { sockets, sessions, code } = await tableOfFour();
    await value((ack) => sockets[0]!.emit('startGame', ack));
    sockets[1]!.disconnect();
    const fresh = await client();
    const tablePromise = nextEvent(fresh, 'table', (t) => t !== null);
    const resumed = await value<Session>((ack) =>
      fresh.emit('resume', { code, token: sessions[1]!.token }, ack),
    );
    expect(resumed.playerId).toBe(sessions[1]!.playerId);
    expect(((await tablePromise) as TableView).game.hand.length).toBeGreaterThan(0);
  });

  it('retire un joueur qui quitte le salon, puis refuse ses actions', async () => {
    const [a, b] = [await client(), await client()];
    const session = await value<Session>((ack) => a.emit('createRoom', { nickname: 'Ana' }, ack));
    await value((ack) => b.emit('joinRoom', { code: session.code, nickname: 'Bob' }, ack));
    const seenByHost = nextEvent(a, 'room', (v) => v.players.length === 1);
    await value((ack) => b.emit('leaveRoom', ack));
    expect((await seenByHost).players).toHaveLength(1);
    expect(await call((ack) => b.emit('startGame', ack))).toMatchObject({
      ok: false,
      error: { code: 'NOT_IN_ROOM' },
    });
  });

  it('signale aux autres un joueur qui se déconnecte, puis qui revient', async () => {
    const [a, b] = [await client(), await client()];
    const session = await value<Session>((ack) => a.emit('createRoom', { nickname: 'Ana' }, ack));
    const bob = await value<Session>((ack) =>
      b.emit('joinRoom', { code: session.code, nickname: 'Bob' }, ack),
    );
    const offline = nextEvent(a, 'room', (v) => v.players[1]?.connected === false);
    b.disconnect();
    await offline;
    const c = await client();
    const online = nextEvent(a, 'room', (v) => v.players[1]?.connected === true);
    await value((ack) => c.emit('resume', { code: session.code, token: bob.token }, ack));
    await online;
  });

  it('change de session proprement si une connexion rejoint un autre salon', async () => {
    const [a, b] = [await client(), await client()];
    const first = await value<Session>((ack) => a.emit('createRoom', { nickname: 'Ana' }, ack));
    await value((ack) => b.emit('joinRoom', { code: first.code, nickname: 'Bob' }, ack));
    const seenByHost = nextEvent(a, 'room', (v) => v.players[1]?.connected === false);
    await value((ack) => b.emit('createRoom', { nickname: 'Bob' }, ack));
    await seenByHost;
  });

  it('expose un point de santé', async () => {
    const health = await fetch(`${url}/healthz`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok' });
  });

  it('limite le débit des événements d’une connexion', async () => {
    const socket = await client();
    const responses = await Promise.all(
      Array.from({ length: 40 }, () => call((ack) => socket.emit('pass', ack))),
    );
    expect(responses.some((r) => !r.ok && r.error.code === 'RATE_LIMITED')).toBe(true);
  });

  it('laisse l’hôte mettre fin à la partie et prévient tout le monde', async () => {
    const { sockets } = await tableOfFour();
    await value((ack) => sockets[0]!.emit('startGame', ack));
    expect(await call((ack) => sockets[1]!.emit('endGame', ack))).toMatchObject({
      ok: false,
      error: { code: 'NOT_HOST' },
    });
    const backInLobby = nextEvent(sockets[2]!, 'table', (t) => t === null);
    await value((ack) => sockets[0]!.emit('endGame', ack));
    expect(await backInLobby).toBeNull();
  });

  it('enchaîne paramètres, manche suivante et retour au salon sans planter', async () => {
    const { sockets } = await tableOfFour();
    const host = sockets[0]!;
    const settings = {
      rounds: 1,
      turnSeconds: 5,
      variants: { revolution: false, forbiddenFinish: false, squareCutsAll: false, runs: false },
    };
    await value((ack) => host.emit('updateSettings', settings, ack));
    expect(await call((ack) => host.emit('nextRound', ack))).toMatchObject({ ok: false });
    expect(await call((ack) => host.emit('backToLobby', ack))).toMatchObject({ ok: false });
    expect(await call((ack) => host.emit('giveBack', { cardIds: ['x'] }, ack))).toMatchObject({
      ok: false,
    });
    expect(await call((ack) => host.emit('ready', ack))).toMatchObject({ ok: false });
    expect(await call((ack) => host.emit('play', { cardIds: ['x'] }, ack))).toMatchObject({
      ok: false,
    });
  });
});
