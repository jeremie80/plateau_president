import { defaultSettings } from '@president/protocol';
import { describe, expect, it } from 'vitest';
import { Room } from '../src/rooms/Room';
import { seededRng, sequentialIds } from './support';

function roomWith(count: number) {
  const room = new Room('ABCDE', sequentialIds());
  const players = ['Ana', 'Bob', 'Cléo', 'Dan', 'Eve', 'Fred'].slice(0, count).map((name) => {
    const result = room.join(name);
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  });
  return { room, players, host: players[0]! };
}

describe('salon : arrivée des joueurs', () => {
  it('fait du premier joueur l’hôte', () => {
    const { room, host } = roomWith(1);
    expect(room.hostId).toBe(host.id);
    expect(room.view(host.id).players).toEqual([
      { id: host.id, nickname: 'Ana', connected: true, isHost: true },
    ]);
  });

  it('remet un jeton secret à chaque joueur', () => {
    const { room, players } = roomWith(2);
    expect(players[0]!.token).not.toBe(players[1]!.token);
    expect(room.findByToken(players[1]!.token)?.id).toBe(players[1]!.id);
    expect(room.findByToken('inconnu')).toBeUndefined();
  });

  it('refuse un pseudo déjà pris, sans tenir compte de la casse', () => {
    const { room } = roomWith(2);
    expect(room.join('ana')).toMatchObject({
      ok: false,
      error: { code: 'NICKNAME_TAKEN', message: 'Ce pseudo est déjà pris dans ce salon.' },
    });
  });

  it('refuse un 16e joueur', () => {
    const room = new Room('ABCDE', sequentialIds());
    for (let i = 0; i < 15; i += 1) room.join(`J${i}`);
    expect(room.join('J15')).toMatchObject({ ok: false, error: { code: 'ROOM_FULL' } });
  });

  it('refuse un nouveau joueur pendant une partie', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    expect(room.join('Zoé')).toMatchObject({ ok: false, error: { code: 'GAME_IN_PROGRESS' } });
  });

  it('ne divulgue jamais les jetons dans la vue', () => {
    const { room, players } = roomWith(2);
    expect(JSON.stringify(room.view(players[0]!.id))).not.toContain(players[1]!.token);
  });
});

describe('salon : reprise de place par pseudo', () => {
  it('rend sa place et sa main à un joueur déconnecté qui revient avec son pseudo pendant la partie', () => {
    const { room, players, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    const bob = players[1]!;
    const hand = room.game!.round.hands[bob.id];
    room.setConnected(bob.id, false);
    const result = room.join('BOB');
    expect(result).toMatchObject({
      ok: true,
      value: { id: bob.id, nickname: 'Bob', connected: true },
    });
    expect(room.game!.round.hands[bob.id]).toBe(hand);
    expect(room.players).toHaveLength(4);
  });

  it('invalide l’ancien jeton et en remet un nouveau', () => {
    const { room, players, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    const bob = players[1]!;
    const oldToken = bob.token;
    room.setConnected(bob.id, false);
    const result = room.join('Bob');
    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.token).not.toBe(oldToken);
    expect(room.findByToken(oldToken)).toBeUndefined();
    expect(room.findByToken(result.value.token)?.id).toBe(bob.id);
  });

  it('rend sa place à un joueur qui avait quitté la partie', () => {
    const { room, players, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    room.leave(players[2]!.id);
    expect(room.join('Cléo')).toMatchObject({
      ok: true,
      value: { id: players[2]!.id, left: false },
    });
  });

  it('refuse le pseudo d’un joueur encore connecté, en le nommant', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    const result = room.join('bob');
    expect(result).toMatchObject({ ok: false, error: { code: 'NICKNAME_TAKEN' } });
    expect(result.ok ? '' : result.error.message).toContain('Bob est déjà à la table');
  });

  it('rend sa place à un joueur déconnecté du salon d’attente, même salon complet', () => {
    const room = new Room('ABCDE', sequentialIds());
    const joined = Array.from({ length: 15 }, (_, i) => room.join(`J${i}`));
    const first = joined[3]!;
    if (!first.ok) throw new Error('setup');
    room.setConnected(first.value.id, false);
    expect(room.join('j3')).toMatchObject({ ok: true, value: { id: first.value.id } });
    expect(room.players).toHaveLength(15);
  });
});

describe('salon : départs', () => {
  it('transfère le rôle d’hôte au joueur arrivé juste après quand l’hôte part', () => {
    const { room, players } = roomWith(3);
    room.leave(players[0]!.id);
    expect(room.hostId).toBe(players[1]!.id);
    expect(room.players).toHaveLength(2);
  });

  it('se vide quand le dernier joueur part', () => {
    const { room, host } = roomWith(1);
    room.leave(host.id);
    expect(room.isEmpty()).toBe(true);
  });

  it('pendant une partie, garde la place du joueur qui part et le marque déconnecté', () => {
    const { room, players, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    room.leave(players[2]!.id);
    expect(room.players).toHaveLength(4);
    expect(room.view(host.id).players[2]!.connected).toBe(false);
  });

  it('suit la connexion des joueurs', () => {
    const { room, players } = roomWith(2);
    room.setConnected(players[1]!.id, false);
    expect(room.view(players[0]!.id).players[1]!.connected).toBe(false);
    expect(room.allDisconnected()).toBe(false);
    room.setConnected(players[0]!.id, false);
    expect(room.allDisconnected()).toBe(true);
  });
});

describe('salon : paramètres', () => {
  it('sont modifiables par l’hôte et visibles par tous', () => {
    const { room, players, host } = roomWith(2);
    const settings = {
      ...defaultSettings(),
      rounds: 3,
      variants: { ...defaultSettings().variants, runs: true },
    };
    expect(room.updateSettings(host.id, settings).ok).toBe(true);
    expect(room.view(players[1]!.id).settings).toEqual(settings);
  });

  it('sont refusés à un autre joueur que l’hôte', () => {
    const { room, players } = roomWith(2);
    expect(room.updateSettings(players[1]!.id, defaultSettings())).toMatchObject({
      ok: false,
      error: { code: 'NOT_HOST' },
    });
  });

  it('ne changent plus une fois la partie lancée', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    expect(room.updateSettings(host.id, defaultSettings())).toMatchObject({
      ok: false,
      error: { code: 'GAME_IN_PROGRESS' },
    });
  });

  it('affichent le nombre de jeux effectif selon les joueurs présents', () => {
    const { room, host } = roomWith(4);
    expect(room.view(host.id).effectiveDeckCount).toBe(1);
    room.updateSettings(host.id, { ...defaultSettings(), deckCount: 3 });
    expect(room.view(host.id).effectiveDeckCount).toBe(3);
  });

  it('n’affichent pas de nombre de jeux effectif sous 4 joueurs en mode automatique', () => {
    const { room, host } = roomWith(2);
    expect(room.view(host.id).effectiveDeckCount).toBeNull();
  });
});

describe('salon : lancement', () => {
  it('est réservé à l’hôte', () => {
    const { room, players } = roomWith(4);
    expect(room.start(players[1]!.id, seededRng(1))).toMatchObject({
      ok: false,
      error: { code: 'NOT_HOST' },
    });
  });

  it('exige au moins 4 joueurs', () => {
    const { room, host } = roomWith(3);
    expect(room.start(host.id, seededRng(1))).toMatchObject({
      ok: false,
      error: { code: 'NOT_ENOUGH_PLAYERS' },
    });
  });

  it('crée la partie avec les paramètres de l’hôte', () => {
    const { room, host, players } = roomWith(4);
    room.updateSettings(host.id, { ...defaultSettings(), rounds: 2 });
    expect(room.start(host.id, seededRng(1)).ok).toBe(true);
    expect(room.status).toBe('playing');
    expect(room.game?.rules.rounds).toBe(2);
    expect([...room.game!.seats].sort()).toEqual(players.map((p) => p.id).sort());
  });

  it('refuse un second lancement', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    expect(room.start(host.id, seededRng(1))).toMatchObject({
      ok: false,
      error: { code: 'GAME_IN_PROGRESS' },
    });
  });
});

describe('salon : jeu', () => {
  it('transmet les coups au moteur et renvoie ses refus', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    const turn = room.game!.round.turn!;
    const other = room.game!.seats.find((id) => id !== turn)!;
    expect(room.act({ type: 'pass', playerId: other })).toMatchObject({
      ok: false,
      error: { code: 'NOT_YOUR_TURN' },
    });
    const cardId = room.game!.round.hands[turn]![0]!.id;
    expect(room.act({ type: 'play', playerId: turn, cardIds: [cardId] }).ok).toBe(true);
  });

  it('refuse un coup sans partie en cours', () => {
    const { room, host } = roomWith(4);
    expect(room.act({ type: 'pass', playerId: host.id })).toMatchObject({
      ok: false,
      error: { code: 'NO_GAME' },
    });
  });

  it('applique les actions automatiques quand le délai expire', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    const before = room.game!.round.history.length;
    expect(room.applyTimeout()).toBe(true);
    expect(room.game!.round.history.length).toBe(before + 1);
  });

  it('enchaîne la manche suivante puis revient au salon en fin de partie', () => {
    const { room, host, players } = roomWith(4);
    room.updateSettings(host.id, { ...defaultSettings(), rounds: 2 });
    room.start(host.id, seededRng(1));
    while (isPlaying(room)) room.applyTimeout();
    expect(room.nextRound(players[1]!.id, seededRng(2))).toMatchObject({
      ok: false,
      error: { code: 'NOT_HOST' },
    });
    expect(room.nextRound(host.id, seededRng(2)).ok).toBe(true);
    expect(room.game!.roundNumber).toBe(2);
    expect(room.nextRound(host.id, seededRng(2))).toMatchObject({
      ok: false,
      error: { code: 'ROUND_IN_PROGRESS' },
    });
    while (isPlaying(room)) room.applyTimeout();
    expect(room.game!.status).toBe('gameOver');
    expect(room.applyTimeout()).toBe(false);
    expect(room.backToLobby(host.id).ok).toBe(true);
    expect(room.status).toBe('lobby');
    expect(room.game).toBeNull();
  });

  it('lance la manche suivante sans hôte quand c’est automatique', () => {
    const { room, host } = roomWith(4);
    room.updateSettings(host.id, { ...defaultSettings(), rounds: 2 });
    room.start(host.id, seededRng(1));
    while (isPlaying(room)) room.applyTimeout();
    expect(room.nextRound(null, seededRng(2)).ok).toBe(true);
  });

  it('ne revient au salon qu’en fin de partie', () => {
    const { room, host } = roomWith(4);
    room.start(host.id, seededRng(1));
    expect(room.backToLobby(host.id)).toMatchObject({
      ok: false,
      error: { code: 'ROUND_IN_PROGRESS' },
    });
  });

  it('retire au retour au salon les joueurs partis pendant la partie', () => {
    const { room, host, players } = roomWith(4);
    room.updateSettings(host.id, { ...defaultSettings(), rounds: 1 });
    room.start(host.id, seededRng(1));
    room.leave(players[3]!.id);
    while (isPlaying(room)) room.applyTimeout();
    room.backToLobby(host.id);
    expect(room.players.map((p) => p.id)).not.toContain(players[3]!.id);
  });

  it('donne à chaque joueur sa vue de table, avec les pseudos', () => {
    const { room, host } = roomWith(4);
    expect(room.tableView(host.id, null, null)).toBeNull();
    room.start(host.id, seededRng(1));
    const view = room.tableView(host.id, 1234, null);
    expect(view?.game.me).toBe(host.id);
    expect(view?.turnDeadline).toBe(1234);
  });
});

/** Relit le statut à chaque appel (évite le rétrécissement de type de TypeScript dans les boucles). */
function isPlaying(room: { game: { status: string } | null }): boolean {
  return room.game?.status === 'inRound';
}

describe('salon : arrêt de la partie par l’hôte', () => {
  function playedOneRound() {
    const { room, host, players } = roomWith(4);
    room.updateSettings(host.id, { ...defaultSettings(), rounds: 3 });
    room.start(host.id, seededRng(1));
    while (isPlaying(room)) room.applyTimeout();
    room.nextRound(host.id, seededRng(2));
    return { room, host, players };
  }

  it('montre le récapitulatif des manches terminées', () => {
    const { room, host } = playedOneRound();
    expect(room.endGame(host.id).ok).toBe(true);
    expect(room.game).toMatchObject({ status: 'gameOver', endedEarly: true });
    expect(room.game!.results).toHaveLength(1);
    expect(room.backToLobby(host.id).ok).toBe(true);
  });

  it('revient directement au salon si aucune manche n’est terminée', () => {
    const { room, host, players } = roomWith(4);
    room.start(host.id, seededRng(1));
    room.leave(players[3]!.id);
    expect(room.endGame(host.id).ok).toBe(true);
    expect(room.status).toBe('lobby');
    expect(room.game).toBeNull();
    expect(room.players.map((p) => p.id)).not.toContain(players[3]!.id);
  });

  it('est réservé à l’hôte', () => {
    const { room, players } = playedOneRound();
    expect(room.endGame(players[1]!.id)).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expect(room.game!.status).toBe('inRound');
  });

  it('est refusé sans partie en cours', () => {
    const { room, host } = roomWith(4);
    expect(room.endGame(host.id)).toMatchObject({ ok: false, error: { code: 'NO_GAME' } });
  });
});
