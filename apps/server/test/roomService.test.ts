import { defaultSettings, type Session } from '@president/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Room } from '../src/rooms/Room';
import {
  DISCONNECTED_TURN_MS,
  LOBBY_GRACE_MS,
  NEXT_ROUND_DELAY_MS,
  REVEAL_DELAY_MS,
  ROOM_TTL_MS,
  RoomService,
} from '../src/rooms/RoomService';
import { seededRng, sequentialIds } from './support';

function unwrap<T>(result: { ok: true; value: T } | { ok: false; error: { message: string } }): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function setup(playerCount = 4) {
  const notified: string[] = [];
  const service = new RoomService({
    ids: sequentialIds(),
    rng: seededRng(11),
    notify: (room: Room) => notified.push(room.code),
  });
  const host = unwrap(service.createRoom('Ana'));
  const others: Session[] = ['Bob', 'Cléo', 'Dan', 'Eve']
    .slice(0, playerCount - 1)
    .map((name) => unwrap(service.joinRoom(host.code, name)));
  return { service, host, others, all: [host, ...others], notified };
}

function currentPlayer(service: RoomService, code: string): string {
  return service.room(code)!.game!.round.turn!;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('création et arrivée', () => {
  it('crée un salon avec un code court et fait du créateur l’hôte', () => {
    const { service, host } = setup(1);
    expect(host.code).toMatch(/^[A-Z2-9]{5}$/);
    expect(service.room(host.code)?.hostId).toBe(host.playerId);
  });

  it('rejoint un salon par son code, en minuscules aussi', () => {
    const { service, host } = setup(1);
    const bob = unwrap(service.joinRoom(host.code.toLowerCase(), 'Bob'));
    expect(bob.code).toBe(host.code);
  });

  it('refuse un code inconnu ou un pseudo invalide', () => {
    const { service, host } = setup(1);
    expect(service.joinRoom('ZZZZZ', 'Bob')).toMatchObject({
      ok: false,
      error: { code: 'ROOM_NOT_FOUND' },
    });
    expect(service.joinRoom(host.code, '  ')).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAYLOAD' },
    });
    expect(service.createRoom('')).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
  });

  it('prévient les joueurs du salon à chaque changement', () => {
    const { notified, host } = setup(2);
    expect(notified).toEqual([host.code, host.code]);
  });

  it('génère des codes différents pour des salons différents', () => {
    const { service } = setup(1);
    const codes = new Set(
      Array.from({ length: 30 }, (_, i) => unwrap(service.createRoom(`H${i}`)).code),
    );
    expect(codes.size).toBe(30);
  });
});

describe('reconnexion', () => {
  it('rend sa place au joueur qui présente son jeton', () => {
    const { service, others } = setup(4);
    const bob = others[0]!;
    service.disconnect(bob.code, bob.playerId);
    const resumed = unwrap(service.resume(bob.code, bob.token));
    expect(resumed.playerId).toBe(bob.playerId);
    expect(service.room(bob.code)!.find(bob.playerId)!.connected).toBe(true);
  });

  it('rend sa main au joueur pendant une partie', () => {
    const { service, host, others } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    const bob = others[0]!;
    const before = service.tableView(bob.code, bob.playerId)!.game.hand;
    service.disconnect(bob.code, bob.playerId);
    unwrap(service.resume(bob.code, bob.token));
    expect(service.tableView(bob.code, bob.playerId)!.game.hand).toEqual(before);
  });

  it('refuse un jeton inconnu, mal formé, ou un salon disparu', () => {
    const { service, host } = setup(1);
    expect(service.resume(host.code, 'f'.repeat(32))).toMatchObject({
      ok: false,
      error: { code: 'SESSION_NOT_FOUND' },
    });
    expect(service.resume(host.code, 'pas-un-jeton')).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAYLOAD' },
    });
    expect(service.resume('ZZZZZ', host.token)).toMatchObject({
      ok: false,
      error: { code: 'ROOM_NOT_FOUND' },
    });
  });
});

describe('reprise de place par pseudo', () => {
  it('rend sa place et sa main, depuis un autre appareil, au joueur déconnecté en pleine partie', () => {
    const { service, host, others } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    const bob = others[0]!;
    const hand = service.tableView(bob.code, bob.playerId)!.game.hand;
    service.disconnect(bob.code, bob.playerId);
    const back = unwrap(service.joinRoom(bob.code, 'bob'));
    expect(back.playerId).toBe(bob.playerId);
    expect(back.token).not.toBe(bob.token);
    expect(service.tableView(back.code, back.playerId)!.game.hand).toEqual(hand);
    expect(service.resume(bob.code, bob.token)).toMatchObject({
      ok: false,
      error: { code: 'SESSION_NOT_FOUND' },
    });
  });

  it('annule le retrait du salon d’attente prévu pour le joueur déconnecté', () => {
    const { service, others } = setup(3);
    const bob = others[0]!;
    service.disconnect(bob.code, bob.playerId);
    unwrap(service.joinRoom(bob.code, 'Bob'));
    vi.advanceTimersByTime(LOBBY_GRACE_MS * 2);
    expect(service.room(bob.code)!.find(bob.playerId)?.connected).toBe(true);
  });

  it('annule la suppression d’un salon dont tout le monde était parti', () => {
    const { service, host, all } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    for (const s of all) service.disconnect(s.code, s.playerId);
    unwrap(service.joinRoom(host.code, 'Ana'));
    vi.advanceTimersByTime(ROOM_TTL_MS * 2);
    expect(service.room(host.code)).toBeDefined();
  });
});

describe('départs et nettoyage', () => {
  it('retire du salon d’attente un joueur déconnecté trop longtemps, et transfère l’hôte', () => {
    const { service, host, others } = setup(3);
    service.disconnect(host.code, host.playerId);
    vi.advanceTimersByTime(LOBBY_GRACE_MS - 1);
    expect(service.room(host.code)!.find(host.playerId)).toBeDefined();
    vi.advanceTimersByTime(1);
    expect(service.room(host.code)!.find(host.playerId)).toBeUndefined();
    expect(service.room(host.code)!.hostId).toBe(others[0]!.playerId);
  });

  it('garde le joueur s’il revient à temps', () => {
    const { service, others } = setup(3);
    const bob = others[0]!;
    service.disconnect(bob.code, bob.playerId);
    unwrap(service.resume(bob.code, bob.token));
    vi.advanceTimersByTime(LOBBY_GRACE_MS * 2);
    expect(service.room(bob.code)!.find(bob.playerId)).toBeDefined();
  });

  it('retire immédiatement un joueur qui quitte le salon', () => {
    const { service, host, others } = setup(3);
    unwrap(service.leaveRoom(host.code, others[1]!.playerId));
    expect(service.room(host.code)!.players).toHaveLength(2);
  });

  it('supprime un salon vide', () => {
    const { service, host } = setup(1);
    unwrap(service.leaveRoom(host.code, host.playerId));
    expect(service.room(host.code)).toBeUndefined();
  });

  it('supprime un salon dont tous les joueurs sont déconnectés depuis longtemps', () => {
    const { service, host, all } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    for (const s of all) service.disconnect(s.code, s.playerId);
    vi.advanceTimersByTime(ROOM_TTL_MS);
    expect(service.room(host.code)).toBeUndefined();
  });

  it('refuse les actions d’un joueur absent du salon', () => {
    const { service, host } = setup(1);
    expect(service.leaveRoom(host.code, 'intrus')).toMatchObject({
      ok: false,
      error: { code: 'NOT_IN_ROOM' },
    });
    expect(service.leaveRoom('ZZZZZ', host.playerId)).toMatchObject({
      ok: false,
      error: { code: 'ROOM_NOT_FOUND' },
    });
  });
});

describe('paramètres et lancement', () => {
  it('valide les paramètres reçus', () => {
    const { service, host } = setup(1);
    expect(service.updateSettings(host.code, host.playerId, { rounds: -1 })).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAYLOAD' },
    });
    expect(
      service.updateSettings(host.code, host.playerId, { ...defaultSettings(), rounds: 2 }).ok,
    ).toBe(true);
  });

  it('lance la partie', () => {
    const { service, host } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    expect(service.room(host.code)!.status).toBe('playing');
  });
});

describe('jeu et délais', () => {
  it('fait passer automatiquement le joueur après le délai de 15 s', () => {
    const { service, host } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    const leader = currentPlayer(service, host.code);
    const view = service.tableView(host.code, host.playerId)!;
    expect(view.turnDeadline).toBe(Date.now() + 15_000);
    vi.advanceTimersByTime(15_000);
    expect(currentPlayer(service, host.code)).not.toBe(leader);
    const next = currentPlayer(service, host.code);
    vi.advanceTimersByTime(15_000);
    expect(service.room(host.code)!.game!.round.history.at(-1)).toMatchObject({
      type: 'pass',
      playerId: next,
      automatic: true,
    });
  });

  it('remet le délai à zéro à chaque coup', () => {
    const { service, host } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    vi.advanceTimersByTime(10_000);
    const leader = currentPlayer(service, host.code);
    const card = service.room(host.code)!.game!.round.hands[leader]![0]!;
    unwrap(service.play(host.code, leader, [card.id]));
    expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBe(Date.now() + 15_000);
  });

  it('valide les cartes reçues et renvoie le refus du moteur', () => {
    const { service, host } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    const leader = currentPlayer(service, host.code);
    expect(service.play(host.code, leader, [])).toMatchObject({
      ok: false,
      error: { code: 'INVALID_PAYLOAD' },
    });
    expect(service.pass(host.code, leader)).toMatchObject({
      ok: false,
      error: { code: 'LEADER_CANNOT_PASS' },
    });
    expect(service.giveBack(host.code, leader, ['x'])).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' },
    });
  });

  it('sans délai réglé, ne joue pas à la place d’un joueur connecté', () => {
    const { service, host } = setup(4);
    unwrap(
      service.updateSettings(host.code, host.playerId, { ...defaultSettings(), turnSeconds: null }),
    );
    unwrap(service.startGame(host.code, host.playerId));
    const leader = currentPlayer(service, host.code);
    expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBeNull();
    vi.advanceTimersByTime(600_000);
    expect(currentPlayer(service, host.code)).toBe(leader);
  });

  it('sans délai réglé, joue quand même à la place d’un joueur déconnecté', () => {
    const { service, host } = setup(4);
    unwrap(
      service.updateSettings(host.code, host.playerId, { ...defaultSettings(), turnSeconds: null }),
    );
    unwrap(service.startGame(host.code, host.playerId));
    const leader = currentPlayer(service, host.code);
    service.disconnect(host.code, leader);
    vi.advanceTimersByTime(DISCONNECTED_TURN_MS);
    expect(currentPlayer(service, host.code)).not.toBe(leader);
  });

  it('lance automatiquement la manche suivante, et l’hôte peut la lancer plus tôt', () => {
    const { service, host } = setup(4);
    unwrap(service.updateSettings(host.code, host.playerId, { ...defaultSettings(), rounds: 3 }));
    unwrap(service.startGame(host.code, host.playerId));
    const room = service.room(host.code)!;
    while (isPlaying(room)) vi.advanceTimersToNextTimer();
    expect(service.tableView(host.code, host.playerId)!.nextRoundAt).toBe(
      Date.now() + NEXT_ROUND_DELAY_MS,
    );
    vi.advanceTimersByTime(NEXT_ROUND_DELAY_MS);
    expect(room.game!.roundNumber).toBe(2);
    expect(room.game!.round.phase).toBe('exchange');
    while (isPlaying(room)) vi.advanceTimersToNextTimer();
    unwrap(service.nextRound(host.code, host.playerId));
    expect(room.game!.roundNumber).toBe(3);
  });

  it('laisse le double du délai pour l’échange de cartes', () => {
    const { service, host } = setup(4);
    unwrap(service.updateSettings(host.code, host.playerId, { ...defaultSettings(), rounds: 2 }));
    unwrap(service.startGame(host.code, host.playerId));
    const room = service.room(host.code)!;
    while (isPlaying(room)) vi.advanceTimersToNextTimer();
    vi.advanceTimersByTime(NEXT_ROUND_DELAY_MS);
    expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBe(Date.now() + 30_000);
  });

  describe('présentation de l’échange', () => {
    function inExchange(turnSeconds: number | null = 15) {
      const ctx = setup(4);
      const { service, host } = ctx;
      unwrap(
        service.updateSettings(host.code, host.playerId, {
          ...defaultSettings(),
          rounds: 2,
          turnSeconds,
        }),
      );
      unwrap(service.startGame(host.code, host.playerId));
      const room = service.room(host.code)!;
      // Sans délai de tour, aucun minuteur ne joue la manche : on applique les coups à la main.
      while (isPlaying(room)) room.applyTimeout();
      unwrap(service.nextRound(host.code, host.playerId));
      return { ...ctx, room };
    }

    function giveBackAll(service: RoomService, room: Room) {
      for (const { giverId, count } of room.game!.round.exchange!.pending) {
        const cardIds = room.game!.round.hands[giverId]!.slice(0, count).map((c) => c.id);
        unwrap(service.giveBack(room.code, giverId, cardIds));
      }
    }

    it('laisse 5 s pour voir l’échange, puis donne 15 s à l’ouvreur', () => {
      const { service, host, room } = inExchange();
      giveBackAll(service, room);
      expect(room.game!.round.phase).toBe('reveal');
      expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBe(
        Date.now() + REVEAL_DELAY_MS,
      );
      vi.advanceTimersByTime(REVEAL_DELAY_MS);
      expect(room.game!.round.phase).toBe('playing');
      expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBe(Date.now() + 15_000);
    });

    it('laisse aussi 5 s sans délai de tour réglé', () => {
      const { service, host, room } = inExchange(null);
      giveBackAll(service, room);
      expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBe(
        Date.now() + REVEAL_DELAY_MS,
      );
      vi.advanceTimersByTime(REVEAL_DELAY_MS);
      expect(room.game!.round.phase).toBe('playing');
    });

    it('ne relance pas les 5 s quand un joueur dit « prêt » ou se reconnecte', () => {
      const { service, host, room, others } = inExchange();
      giveBackAll(service, room);
      const deadline = Date.now() + REVEAL_DELAY_MS;
      vi.advanceTimersByTime(3_000);
      unwrap(service.ready(room.code, host.playerId));
      service.disconnect(room.code, others[0]!.playerId);
      expect(service.tableView(host.code, host.playerId)!.turnDeadline).toBe(deadline);
      vi.advanceTimersByTime(2_000);
      expect(room.game!.round.phase).toBe('playing');
    });

    it('lance le jeu dès que tous les joueurs de l’échange sont prêts', () => {
      const { service, room, all } = inExchange();
      giveBackAll(service, room);
      for (const session of all) unwrap(service.ready(room.code, session.playerId));
      expect(room.game!.round.phase).toBe('playing');
      expect(service.ready(room.code, all[0]!.playerId)).toMatchObject({
        ok: false,
        error: { code: 'WRONG_PHASE' },
      });
    });
  });

  it('revient au salon en fin de partie', () => {
    const { service, host } = setup(4);
    unwrap(service.updateSettings(host.code, host.playerId, { ...defaultSettings(), rounds: 1 }));
    unwrap(service.startGame(host.code, host.playerId));
    const room = service.room(host.code)!;
    while (isPlaying(room)) vi.advanceTimersToNextTimer();
    expect(service.tableView(host.code, host.playerId)!.nextRoundAt).toBeNull();
    unwrap(service.backToLobby(host.code, host.playerId));
    expect(room.status).toBe('lobby');
    expect(service.tableView(host.code, host.playerId)).toBeNull();
  });
});

/** Relit le statut à chaque appel (évite le rétrécissement de type de TypeScript dans les boucles). */
function isPlaying(room: { game: { status: string } | null }): boolean {
  return room.game?.status === 'inRound';
}

describe('arrêt de la partie', () => {
  it('arrête les minuteurs : plus aucune action automatique', () => {
    const { service, host } = setup(4);
    unwrap(service.startGame(host.code, host.playerId));
    unwrap(service.endGame(host.code, host.playerId));
    expect(service.room(host.code)!.status).toBe('lobby');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('refuse un joueur hors du salon', () => {
    const { service, host } = setup(4);
    expect(service.endGame(host.code, 'intrus')).toMatchObject({
      ok: false,
      error: { code: 'NOT_IN_ROOM' },
    });
  });
});
