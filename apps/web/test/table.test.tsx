import type { PlayerView } from '@president/engine';
import type { TableView } from '@president/protocol';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { card, renderApp, roomView, session, tableView } from './fixtures';

async function atTable(game: Partial<PlayerView> = {}, overrides: Partial<TableView> = {}) {
  const app = renderApp({ withSession: true });
  app.socket.responder = () => ({ ok: true, data: session });
  await act(async () => {
    app.socket.receive('connect');
  });
  await act(async () => {
    app.socket.receive('room', roomView({ status: 'playing' }));
    app.socket.receive('table', tableView(game, overrides));
  });
  app.socket.emitted.length = 0;
  return app;
}

describe('table de jeu', () => {
  it('affiche la main triée et les autres joueurs avec leur nombre de cartes', async () => {
    await atTable();
    const hand = screen.getByRole('group', { name: 'Ta main' });
    expect(within(hand).getAllByRole('button')).toHaveLength(3);
    const seats = screen.getByRole('list', { name: 'Joueurs autour de la table' });
    expect(within(seats).getByText('Bob')).toBeInTheDocument();
    expect(within(seats).getByText('13 cartes')).toBeInTheDocument();
    expect(within(seats).getByText('a passé')).toBeInTheDocument();
    expect(within(seats).getByText('sorti')).toBeInTheDocument();
  });

  it('indique à qui c’est le tour', async () => {
    await atTable();
    expect(screen.getByText('À toi de jouer !')).toBeInTheDocument();
  });

  it('joue les cartes sélectionnées', async () => {
    const { socket } = await atTable();
    await userEvent.click(screen.getByRole('button', { name: '9 de cœur' }));
    await userEvent.click(screen.getByRole('button', { name: '9 de trèfle' }));
    expect(screen.getByRole('button', { name: '9 de cœur' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Jouer (2)' }));
    expect(socket.emitted.at(-1)).toEqual({ event: 'play', args: [{ cardIds: ['h9a', 'h9b'] }] });
  });

  it('désélectionne une carte cliquée deux fois', async () => {
    await atTable();
    await userEvent.click(screen.getByRole('button', { name: '3 de pique' }));
    await userEvent.click(screen.getByRole('button', { name: '3 de pique' }));
    expect(screen.getByRole('button', { name: 'Jouer' })).toBeDisabled();
  });

  it('explique un coup refusé', async () => {
    const { socket } = await atTable();
    socket.responder = () => ({
      ok: false,
      error: { code: 'TOO_WEAK', message: 'Il faut une valeur égale ou supérieure à 9.' },
    });
    await userEvent.click(screen.getByRole('button', { name: '3 de pique' }));
    await userEvent.click(screen.getByRole('button', { name: 'Jouer (1)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Il faut une valeur égale ou supérieure à 9.',
    );
  });

  it('passe', async () => {
    const { socket } = await atTable({
      trick: {
        current: { kind: 'set', rank: 5, size: 1 },
        cards: [card('x', 5)],
        lastPlayerId: 'b',
        orNothingRank: null,
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Passer' }));
    expect(socket.emitted.at(-1)?.event).toBe('pass');
  });

  it('garde une carte sélectionnée pendant que le serveur traite une passe', async () => {
    const { socket } = await atTable({
      trick: {
        current: { kind: 'set', rank: 5, size: 1 },
        cards: [card('x', 5)],
        lastPlayerId: 'b',
        orNothingRank: null,
      },
    });
    let answer: (() => void) | undefined;
    socket.emit = function (event: string, ...args: unknown[]) {
      this.emitted.push({ event, args: args.slice(0, -1) });
      const ack = args.at(-1) as (r: unknown) => void;
      answer = () => ack({ ok: true, data: null });
      return this;
    };
    await userEvent.click(screen.getByRole('button', { name: 'Passer' }));
    await userEvent.click(screen.getByRole('button', { name: '9 de cœur' }));
    await act(async () => answer?.());
    expect(screen.getByRole('button', { name: '9 de cœur' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('vide la sélection quand la phase change', async () => {
    const { socket } = await atTable();
    await userEvent.click(screen.getByRole('button', { name: '9 de cœur' }));
    await act(async () => {
      socket.receive(
        'table',
        tableView({
          phase: 'exchange',
          exchange: { mustGive: 1, waitingFor: ['me'], myTransfers: [] },
        }),
      );
    });
    expect(screen.getByRole('button', { name: '9 de cœur' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('ne permet pas de passer en ouvrant le pli, ni de jouer hors de son tour', async () => {
    await atTable();
    expect(screen.getByRole('button', { name: 'Passer' })).toBeDisabled();
  });

  it('désactive les actions quand ce n’est pas son tour', async () => {
    await atTable({
      seats: tableView().game.seats.map((s) => ({ ...s, isTurn: s.id === 'b' })),
    });
    expect(screen.getByRole('button', { name: 'Jouer' })).toBeDisabled();
    expect(screen.getByText('Au tour de Bob')).toBeInTheDocument();
  });

  it('affiche la combinaison en cours et le « ou rien »', async () => {
    await atTable({
      trick: {
        current: { kind: 'set', rank: 9, size: 1 },
        cards: [card('x', 9)],
        lastPlayerId: 'b',
        orNothingRank: 9,
      },
    });
    expect(screen.getByText('9 ou rien !')).toBeInTheDocument();
    expect(screen.getByText('Bob a posé un 9')).toBeInTheDocument();
  });

  it('affiche l’historique des derniers coups', async () => {
    await atTable({
      history: [
        { type: 'play', playerId: 'b', cards: [], combination: { kind: 'set', rank: 4, size: 1 } },
        { type: 'pass', playerId: 'd' },
      ],
    });
    const history = screen.getByRole('list', { name: 'Derniers coups' });
    expect(within(history).getByText('Bob pose un 4')).toBeInTheDocument();
    expect(within(history).getByText('Dan passe')).toBeInTheDocument();
  });

  it('affiche les variantes actives et la révolution', async () => {
    await atTable({
      variants: { revolution: true, forbiddenFinish: false, squareCutsAll: false, runs: true },
      revolution: true,
    });
    expect(screen.getByText('Suites')).toBeInTheDocument();
    expect(screen.getByText(/Révolution en cours/)).toBeInTheDocument();
  });

  it('affiche le temps restant', async () => {
    await atTable({}, { turnDeadline: Date.now() + 10_000 });
    expect(screen.getByRole('timer')).toHaveTextContent(/1[01] s/);
  });

  it('affiche les titres de la manche précédente', async () => {
    await atTable({
      seats: tableView().game.seats.map((s) => ({
        ...s,
        title: s.id === 'b' ? 'president' : 'neutral',
      })),
    });
    expect(screen.getByText('Président')).toBeInTheDocument();
  });
});

describe('échange de cartes', () => {
  it('fait choisir au Président les cartes à rendre', async () => {
    const { socket } = await atTable({
      phase: 'exchange',
      exchange: {
        mustGive: 2,
        waitingFor: ['me', 'b'],
        myTransfers: [{ fromId: 'd', toId: 'me', cards: [card('t1', 7), card('t2', 14)] }],
      },
    });
    expect(screen.getByText(/Dan t’a donné/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '3 de pique' }));
    expect(screen.getByRole('button', { name: 'Rendre ces cartes' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '9 de cœur' }));
    await userEvent.click(screen.getByRole('button', { name: 'Rendre ces cartes' }));
    expect(socket.emitted.at(-1)).toEqual({
      event: 'giveBack',
      args: [{ cardIds: ['h3', 'h9a'] }],
    });
  });

  it('fait patienter les joueurs qui n’ont rien à rendre', async () => {
    await atTable({
      phase: 'exchange',
      exchange: {
        mustGive: null,
        waitingFor: ['b'],
        myTransfers: [{ fromId: 'me', toId: 'b', cards: [card('t1', 7)] }],
      },
    });
    expect(screen.getByText(/Tu as donné/)).toBeInTheDocument();
    expect(screen.getByText(/En attente de Bob/)).toBeInTheDocument();
  });
});

describe('fins de manche et de partie', () => {
  const results = [
    {
      roundNumber: 1,
      ranking: ['b', 'me', 'd', 'c'],
      titles: { b: 'president', me: 'vicePresident', d: 'viceTrouDuCul', c: 'trouDuCul' } as const,
    },
  ];

  it('affiche le classement de la manche et laisse l’hôte lancer la suivante', async () => {
    const { socket } = await atTable(
      { status: 'roundOver', phase: 'over', results },
      { nextRoundAt: Date.now() + 30_000 },
    );
    const ranking = screen.getByRole('list', { name: 'Classement de la manche 1' });
    expect(within(ranking).getAllByRole('listitem')[0]).toHaveTextContent('Bob');
    expect(within(ranking).getAllByRole('listitem')[0]).toHaveTextContent('Président');
    await userEvent.click(screen.getByRole('button', { name: 'Manche suivante' }));
    expect(socket.emitted.at(-1)?.event).toBe('nextRound');
  });

  it('récapitule toutes les manches en fin de partie', async () => {
    const twoRounds = [
      ...results,
      { ...results[0]!, roundNumber: 2, ranking: ['me', 'b', 'd', 'c'] },
    ];
    const { socket } = await atTable({
      status: 'gameOver',
      phase: 'over',
      results: twoRounds,
      roundNumber: 2,
      totalRounds: 2,
    });
    expect(screen.getByRole('heading', { name: 'Fin de la partie' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Récapitulatif des manches' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(5);
    await userEvent.click(screen.getByRole('button', { name: 'Retour au salon' }));
    expect(socket.emitted.at(-1)?.event).toBe('backToLobby');
  });
});

describe('arrêt de la partie par l’hôte', () => {
  it('demande une confirmation dans la page avant d’arrêter', async () => {
    const { socket } = await atTable();
    await userEvent.click(screen.getByRole('button', { name: 'Mettre fin à la partie' }));
    expect(socket.emitted).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer l’arrêt' }));
    expect(socket.emitted.at(-1)?.event).toBe('endGame');
  });

  it('peut être annulé', async () => {
    const { socket } = await atTable();
    await userEvent.click(screen.getByRole('button', { name: 'Mettre fin à la partie' }));
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('button', { name: 'Confirmer l’arrêt' })).not.toBeInTheDocument();
    expect(socket.emitted).toHaveLength(0);
  });

  it('n’est pas proposé aux autres joueurs', async () => {
    const app = renderApp({ withSession: true });
    app.socket.responder = () => ({ ok: true, data: session });
    await act(async () => {
      app.socket.receive('connect');
    });
    await act(async () => {
      app.socket.receive(
        'room',
        roomView({
          status: 'playing',
          hostId: 'b',
          players: roomView().players.map((p) => ({ ...p, isHost: p.id === 'b' })),
        }),
      );
      app.socket.receive('table', tableView());
    });
    expect(
      screen.queryByRole('button', { name: 'Mettre fin à la partie' }),
    ).not.toBeInTheDocument();
  });

  it('n’est plus proposé une fois la partie terminée, et le récapitulatif signale l’arrêt', async () => {
    const results = [
      {
        roundNumber: 1,
        ranking: ['b', 'me', 'd', 'c'],
        titles: {
          b: 'president',
          me: 'vicePresident',
          d: 'viceTrouDuCul',
          c: 'trouDuCul',
        } as const,
      },
    ];
    await atTable({ status: 'gameOver', phase: 'over', endedEarly: true, results });
    expect(
      screen.queryByRole('button', { name: 'Mettre fin à la partie' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('Partie arrêtée par l’hôte après 1 manche.')).toBeInTheDocument();
  });
});
