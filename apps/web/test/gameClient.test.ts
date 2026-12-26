import type { RoomView } from '@president/protocol';
import { describe, expect, it, vi } from 'vitest';
import { GameClient, REQUEST_TIMEOUT_MS } from '../src/net/GameClient';
import { SessionStore } from '../src/net/sessionStore';
import { FakeSocket } from './fakeSocket';

const session = { code: 'ABCDE', token: 'a'.repeat(32), playerId: 'p1' };

function memory(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

function setup() {
  const socket = new FakeSocket();
  const store = new SessionStore(memory(), memory());
  const client = new GameClient(socket, store);
  return { socket, store, client };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('client de jeu', () => {
  it('suit l’état de la connexion et prévient les abonnés', () => {
    const { socket, client } = setup();
    const listener = vi.fn();
    const unsubscribe = client.subscribe(listener);
    expect(client.getState().connection).toBe('connecting');
    socket.receive('connect');
    expect(client.getState().connection).toBe('online');
    socket.receive('disconnect');
    expect(client.getState().connection).toBe('offline');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    socket.receive('connect');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('mémorise la session après avoir créé un salon', async () => {
    const { socket, store, client } = setup();
    socket.responder = () => ({ ok: true, data: session });
    const response = await client.createRoom('Ana');
    expect(response.ok).toBe(true);
    expect(socket.emitted[0]).toEqual({ event: 'createRoom', args: [{ nickname: 'Ana' }] });
    expect(store.current()).toEqual(session);
    expect(client.getState().session).toEqual(session);
  });

  it('rejoint un salon et ne mémorise rien en cas de refus', async () => {
    const { socket, store, client } = setup();
    socket.responder = () => ({ ok: false, error: { code: 'NICKNAME_TAKEN', message: 'Pris' } });
    const response = await client.joinRoom('ABCDE', 'Ana');
    expect(response).toMatchObject({ ok: false });
    expect(store.current()).toBeNull();
  });

  it('reprend automatiquement la session de l’onglet à la (re)connexion', async () => {
    const { socket, store, client } = setup();
    store.save(session, 'Ana');
    socket.responder = () => ({ ok: true, data: session });
    socket.receive('connect');
    await flush();
    expect(socket.emitted[0]).toEqual({
      event: 'resume',
      args: [{ code: 'ABCDE', token: session.token }],
    });
    expect(client.getState().session).toEqual(session);
  });

  it('oublie une session que le serveur ne reconnaît plus', async () => {
    const { socket, store, client } = setup();
    store.save(session, 'Ana');
    socket.responder = () => ({
      ok: false,
      error: { code: 'SESSION_NOT_FOUND', message: 'Plus là' },
    });
    socket.receive('connect');
    await flush();
    expect(store.current()).toBeNull();
    expect(client.getState().session).toBeNull();
    expect(client.getState().notice).toBe('Plus là');
  });

  it('reprend sur demande la dernière session connue du navigateur', async () => {
    const { socket, store, client } = setup();
    store.save(session, 'Ana');
    socket.responder = () => ({ ok: true, data: session });
    await client.resumeLast();
    expect(socket.emitted.at(-1)?.event).toBe('resume');
  });

  it('ne fait rien sans session connue à reprendre', async () => {
    const { client } = setup();
    expect(await client.resumeLast()).toMatchObject({ ok: false });
  });

  it('reçoit les vues du salon et de la table', () => {
    const { socket, client } = setup();
    const room = { code: 'ABCDE' } as RoomView;
    socket.receive('room', room);
    socket.receive('table', null);
    expect(client.getState().room).toBe(room);
    expect(client.getState().table).toBeNull();
  });

  it('transmet les intentions de jeu au serveur', async () => {
    const { socket, client } = setup();
    const settings = {
      rounds: 2,
      turnSeconds: 15,
      variants: { revolution: false, forbiddenFinish: false, squareCutsAll: false, runs: false },
    };
    await client.updateSettings(settings);
    await client.startGame();
    await client.play(['c1']);
    await client.pass();
    await client.giveBack(['c2', 'c3']);
    await client.ready();
    await client.nextRound();
    await client.backToLobby();
    await client.endGame();
    expect(socket.emitted.map((e) => e.event)).toEqual([
      'updateSettings',
      'startGame',
      'play',
      'pass',
      'giveBack',
      'ready',
      'nextRound',
      'backToLobby',
      'endGame',
    ]);
    expect(socket.emitted[2]!.args).toEqual([{ cardIds: ['c1'] }]);
  });

  it('quitte le salon et oublie tout', async () => {
    const { socket, store, client } = setup();
    socket.responder = () => ({ ok: true, data: session });
    await client.createRoom('Ana');
    socket.receive('room', { code: 'ABCDE' } as RoomView);
    socket.responder = () => ({ ok: true, data: null });
    await client.leave();
    expect(store.current()).toBeNull();
    expect(client.getState()).toMatchObject({ session: null, room: null, table: null });
  });

  it('renvoie une erreur explicite si le serveur ne répond pas à temps', async () => {
    vi.useFakeTimers();
    const socket = new FakeSocket();
    socket.emit = function (event: string, ...args: unknown[]) {
      this.emitted.push({ event, args });
      return this;
    };
    const client = new GameClient(socket, new SessionStore(memory(), memory()));
    const pending = client.pass();
    vi.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    expect(await pending).toEqual({
      ok: false,
      error: { code: 'TIMEOUT', message: 'Le serveur ne répond pas. Vérifie ta connexion.' },
    });
    vi.useRealTimers();
  });

  it('efface l’avis affiché', () => {
    const { client } = setup();
    client.dismissNotice();
    expect(client.getState().notice).toBeNull();
  });
});
