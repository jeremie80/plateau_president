import type { Card, PlayerView } from '@president/engine';
import { defaultSettings, type RoomView, type TableView } from '@president/protocol';
import { render } from '@testing-library/react';
import { App } from '../src/App';
import { GameProvider } from '../src/state/GameContext';
import { GameClient } from '../src/net/GameClient';
import { SessionStore } from '../src/net/sessionStore';
import { FakeSocket } from './fakeSocket';

export const session = { code: 'ABCDE', token: 'a'.repeat(32), playerId: 'me' };

export function card(id: string, rank: Card['rank'], suit: Card['suit'] = 'spades'): Card {
  return { id, rank, suit };
}

export function roomView(overrides: Partial<RoomView> = {}): RoomView {
  return {
    code: 'ABCDE',
    meId: 'me',
    hostId: 'me',
    status: 'lobby',
    players: [
      { id: 'me', nickname: 'Ana', connected: true, isHost: true },
      { id: 'b', nickname: 'Bob', connected: true, isHost: false },
      { id: 'c', nickname: 'Cléo', connected: false, isHost: false },
      { id: 'd', nickname: 'Dan', connected: true, isHost: false },
    ],
    settings: defaultSettings(),
    effectiveDeckCount: 1,
    ...overrides,
  };
}

export function gameView(overrides: Partial<PlayerView> = {}): PlayerView {
  return {
    me: 'me',
    status: 'inRound',
    endedEarly: false,
    phase: 'playing',
    roundNumber: 1,
    totalRounds: 3,
    variants: defaultSettings().variants,
    revolution: false,
    seats: [
      {
        id: 'me',
        cardCount: 3,
        title: null,
        earnedTitle: null,
        isTurn: true,
        hasPassed: false,
        isOut: false,
      },
      {
        id: 'b',
        cardCount: 13,
        title: null,
        earnedTitle: null,
        isTurn: false,
        hasPassed: true,
        isOut: false,
      },
      {
        id: 'c',
        cardCount: 0,
        title: null,
        earnedTitle: null,
        isTurn: false,
        hasPassed: false,
        isOut: true,
      },
      {
        id: 'd',
        cardCount: 12,
        title: null,
        earnedTitle: null,
        isTurn: false,
        hasPassed: false,
        isOut: false,
      },
    ],
    hand: [card('h3', 3), card('h9a', 9, 'hearts'), card('h9b', 9, 'clubs')],
    trick: { current: null, cards: [], lastPlayerId: null, orNothingRank: null },
    history: [],
    exchange: null,
    results: [],
    receivedCardIds: [],
    ...overrides,
  };
}

export function tableView(
  game: Partial<PlayerView> = {},
  overrides: Partial<TableView> = {},
): TableView {
  return { game: gameView(game), turnDeadline: null, nextRoundAt: null, ...overrides };
}

function memory(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

export function renderApp(
  options: {
    path?: string;
    withSession?: boolean;
    lastKnown?: { code: string; nickname: string };
  } = {},
) {
  window.history.replaceState(null, '', options.path ?? '/');
  const socket = new FakeSocket();
  const browser = memory();
  if (options.lastKnown) {
    const { code, nickname } = options.lastKnown;
    browser.setItem(
      'president.lastSession',
      JSON.stringify({ session: { ...session, code }, nickname }),
    );
  }
  const store = new SessionStore(memory(), browser);
  if (options.withSession) store.save(session, 'Ana');
  const client = new GameClient(socket, store);
  const utils = render(
    <GameProvider client={client}>
      <App />
    </GameProvider>,
  );
  return { socket, store, client, ...utils };
}
