import type { PlayerView } from '@president/engine';
import type { TableView } from '@president/protocol';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FINISH_ANNOUNCEMENT_MS } from '../src/hooks/useFinishAnnouncements';
import { TRICK_CLOSING_MS } from '../src/hooks/useTrickClosing';
import { card, gameView, renderApp, roomView, session, tableView } from './fixtures';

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
          exchange: { mustGive: 1, waitingFor: ['me'], myTransfers: [], mustConfirm: false },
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
        mustConfirm: false,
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
        mustConfirm: false,
      },
    });
    expect(screen.getByText(/Tu as donné/)).toBeInTheDocument();
    expect(screen.getByText(/En attente de Bob/)).toBeInTheDocument();
  });
});

describe('présentation de l’échange', () => {
  const received = {
    fromId: 'b',
    toId: 'me',
    cards: [card('r1', 3, 'hearts'), card('r2', 4, 'hearts')],
  };
  const reveal = (mustConfirm: boolean, myTransfers = [received]): Partial<PlayerView> => ({
    phase: 'reveal',
    exchange: { mustGive: null, waitingFor: [], myTransfers, mustConfirm },
  });

  it('montre les cartes reçues, le temps restant et laisse dire « Prêt »', async () => {
    const { socket } = await atTable(reveal(true), { turnDeadline: Date.now() + 5_000 });
    const panel = screen.getByRole('region', { name: 'Échange de cartes' });
    expect(within(panel).getByText(/Bob t’a donné/)).toBeInTheDocument();
    expect(within(panel).getByLabelText('Cartes reçues')).toBeInTheDocument();
    expect(within(panel).getByRole('timer')).toHaveTextContent('La manche commence dans 5 s');
    await userEvent.click(within(panel).getByRole('button', { name: 'Prêt' }));
    expect(socket.emitted.at(-1)).toEqual({ event: 'ready', args: [] });
  });

  it('fait patienter un joueur déjà prêt ou non concerné, en l’annonçant', async () => {
    await atTable(reveal(false, []), { turnDeadline: Date.now() + 5_000 });
    const panel = screen.getByRole('region', { name: 'Échange de cartes' });
    expect(within(panel).queryByRole('button', { name: 'Prêt' })).not.toBeInTheDocument();
    expect(within(panel).getByRole('status')).toHaveTextContent(
      'Échange terminé : la manche va commencer.',
    );
    expect(within(panel).queryByText(/Tu es Neutre/)).not.toBeInTheDocument();
  });

  it('reste sur la présentation même sans échéance transmise', async () => {
    await atTable(reveal(false, []));
    expect(screen.getByText('Échange terminé : la manche va commencer.')).toBeInTheDocument();
    expect(screen.queryByText(/Tu es Neutre/)).not.toBeInTheDocument();
  });

  it('repère dans la main les cartes reçues', async () => {
    await atTable({ receivedCardIds: ['h9a'] });
    expect(screen.getByRole('button', { name: '9 de cœur (reçue)' })).toHaveClass('card--received');
    expect(screen.getByRole('button', { name: '9 de trèfle' })).not.toHaveClass('card--received');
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

describe('sortie d’un joueur', () => {
  type Seats = PlayerView['seats'];
  const withSeat = (id: string, changes: Partial<Seats[number]>): Seats =>
    gameView().seats.map((s) => (s.id === id ? { ...s, ...changes } : s));
  const bobPlaying = withSeat('b', { cardCount: 1, isOut: false });

  async function bobFinishes(penalized = false) {
    const app = await atTable({ seats: bobPlaying });
    vi.useFakeTimers();
    await act(async () => {
      app.socket.receive(
        'table',
        tableView({
          seats: withSeat('b', {
            cardCount: 0,
            isOut: true,
            earnedTitle: penalized ? null : 'president',
          }),
          history: [{ type: 'finished', playerId: 'b', penalized }],
        }),
      );
    });
    return app;
  }

  afterEach(() => vi.useRealTimers());

  it('annonce à tous le rôle gagné, puis l’annonce disparaît', async () => {
    await bobFinishes();
    expect(screen.getByRole('status')).toHaveTextContent('Bob termine : Président !');
    const seats = screen.getByRole('list', { name: 'Joueurs autour de la table' });
    expect(within(seats).getByText('Bob').closest('li')).toHaveClass('seat--just-finished');
    await act(async () => {
      vi.advanceTimersByTime(FINISH_ANNOUNCEMENT_MS);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(within(seats).getByText('Bob').closest('li')).not.toHaveClass('seat--just-finished');
  });

  it('annonce un joueur pénalisé sans rôle', async () => {
    await bobFinishes(true);
    expect(screen.getByRole('status')).toHaveTextContent('Bob termine… pénalisé !');
  });

  it('enchaîne les annonces de plusieurs sorties', async () => {
    const app = await atTable({ seats: bobPlaying });
    vi.useFakeTimers();
    await act(async () => {
      app.socket.receive(
        'table',
        tableView({
          status: 'roundOver',
          seats: withSeat('b', { earnedTitle: 'president' }),
          history: [
            { type: 'finished', playerId: 'b', penalized: false },
            { type: 'finished', playerId: 'd', penalized: true },
          ],
        }),
      );
    });
    expect(screen.getByRole('status')).toHaveTextContent('Bob termine : Président !');
    await act(async () => {
      vi.advanceTimersByTime(FINISH_ANNOUNCEMENT_MS);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Dan termine… pénalisé !');
  });

  it('annonce une sortie même si le rôle n’est pas encore transmis', async () => {
    const app = await atTable({ seats: bobPlaying });
    await act(async () => {
      app.socket.receive(
        'table',
        tableView({ history: [{ type: 'finished', playerId: 'b', penalized: false }] }),
      );
    });
    expect(screen.getByRole('status')).toHaveTextContent('Bob n’a plus de cartes !');
  });

  it('n’annonce pas les sorties déjà passées à l’arrivée sur la table', async () => {
    await atTable({ history: [{ type: 'finished', playerId: 'c', penalized: false }] });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  async function receive(app: Awaited<ReturnType<typeof atTable>>, game: Partial<PlayerView>) {
    await act(async () => {
      app.socket.receive('table', tableView(game));
    });
  }
  const advance = async (ms: number) => {
    await act(async () => {
      vi.advanceTimersByTime(ms);
    });
  };
  const bobFinished = { type: 'finished', playerId: 'b', penalized: false } as const;

  it('garde le rôle annoncé et sa durée même si la manche suivante commence', async () => {
    const app = await bobFinishes();
    await advance(FINISH_ANNOUNCEMENT_MS - 500);
    await receive(app, { roundNumber: 2, history: [] });
    expect(screen.getByRole('status')).toHaveTextContent('Bob termine : Président !');
    await advance(500);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('annonce de nouveau un joueur qui ressort à la manche suivante, avec une nouvelle animation', async () => {
    const app = await bobFinishes();
    const first = screen.getByRole('status').firstElementChild;
    await receive(app, { roundNumber: 2, history: [bobFinished] });
    await advance(FINISH_ANNOUNCEMENT_MS);
    expect(screen.getByRole('status')).toHaveTextContent('Bob n’a plus de cartes !');
    expect(screen.getByRole('status').firstElementChild).not.toBe(first);
  });

  it('annonce une nouvelle sortie après une reconnexion', async () => {
    const past = { type: 'finished', playerId: 'c', penalized: false } as const;
    const app = await atTable({ history: [past] });
    await receive(app, { history: [past, bobFinished] });
    expect(screen.getByRole('status')).toHaveTextContent('Bob');
    expect(screen.getByRole('status')).not.toHaveTextContent('Cléo');
  });

  it('affiche l’ancien et le nouveau rôle sur la place', async () => {
    await atTable({ seats: withSeat('b', { title: 'neutral', earnedTitle: 'president' }) });
    const seats = screen.getByRole('list', { name: 'Joueurs autour de la table' });
    const bob = within(seats).getByText('Bob').closest('li')!;
    expect(within(bob).getByLabelText('Rôle : Neutre, devient Président')).toBeInTheDocument();
  });

  it('affiche seulement le nouveau rôle sans rôle précédent', async () => {
    await atTable({ seats: withSeat('b', { earnedTitle: 'vicePresident' }) });
    const seats = screen.getByRole('list', { name: 'Joueurs autour de la table' });
    const bob = within(seats).getByText('Bob').closest('li')!;
    expect(within(bob).getByLabelText('Rôle : devient Vice-Président')).toBeInTheDocument();
  });
});

describe('fermeture d’un pli', () => {
  const nine = card('d9', 9, 'diamonds');
  const seven = card('s7', 7, 'spades');
  const nineByDan = {
    type: 'play',
    playerId: 'd',
    cards: [nine],
    combination: { kind: 'set', rank: 9, size: 1 },
  } as const;
  const trickOfDan: Partial<PlayerView> = {
    history: [nineByDan],
    trick: {
      current: nineByDan.combination,
      cards: [nine],
      lastPlayerId: 'd',
      orNothingRank: null,
    },
  };
  const closedByPasses: Partial<PlayerView> = {
    history: [nineByDan, { type: 'pass', playerId: 'me' }, { type: 'trickEnd', leaderId: 'd' }],
  };
  const trickArea = () => screen.getByRole('region', { name: 'Pli en cours' });

  async function receive(app: Awaited<ReturnType<typeof atTable>>, game: Partial<PlayerView>) {
    await act(async () => {
      app.socket.receive('table', tableView(game));
    });
  }

  afterEach(() => vi.useRealTimers());

  it('balaie les cartes du pli fermé en nommant son gagnant, puis ouvre un nouveau pli', async () => {
    const app = await atTable(trickOfDan);
    vi.useFakeTimers();
    await receive(app, closedByPasses);
    expect(within(trickArea()).getByText('Pli remporté par Dan')).toBeInTheDocument();
    expect(trickArea().querySelector('.trick__cards--closing .card')).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(TRICK_CLOSING_MS);
    });
    expect(within(trickArea()).queryByText('Pli remporté par Dan')).not.toBeInTheDocument();
    expect(within(trickArea()).getByText(/Nouveau pli/)).toBeInTheDocument();
  });

  it('montre le coup qui coupe le pli, même s’il n’a jamais été posé sur le tapis', async () => {
    const app = await atTable(trickOfDan);
    const sevenByBob = {
      type: 'play',
      playerId: 'b',
      cards: [seven],
      combination: { kind: 'set', rank: 7, size: 1 },
    } as const;
    await receive(app, {
      history: [nineByDan, sevenByBob, { type: 'trickEnd', leaderId: 'b' }],
    });
    expect(within(trickArea()).getByText('Pli remporté par Bob')).toBeInTheDocument();
    const shown = trickArea().querySelectorAll('.trick__cards--closing .card');
    expect(shown).toHaveLength(1);
    expect(shown[0]).toHaveAccessibleName('7 de pique');
  });

  it('s’interrompt dès que le pli suivant est ouvert', async () => {
    const app = await atTable(trickOfDan);
    await receive(app, closedByPasses);
    const tenByDan = {
      type: 'play',
      playerId: 'd',
      cards: [card('h10', 10, 'hearts')],
      combination: { kind: 'set', rank: 10, size: 1 },
    } as const;
    await receive(app, {
      history: [...closedByPasses.history!, tenByDan],
      trick: {
        current: tenByDan.combination,
        cards: tenByDan.cards,
        lastPlayerId: 'd',
        orNothingRank: null,
      },
    });
    expect(within(trickArea()).queryByText(/Pli remporté/)).not.toBeInTheDocument();
    expect(within(trickArea()).getByText('Dan a posé un 10')).toBeInTheDocument();
  });

  it('n’anime rien quand le dernier coup termine la manche', async () => {
    const app = await atTable(trickOfDan);
    await receive(app, {
      status: 'roundOver',
      phase: 'over',
      history: [nineByDan, { type: 'finished', playerId: 'd', penalized: false }],
    });
    expect(screen.queryByText(/Pli remporté/)).not.toBeInTheDocument();
  });

  it('ne rejoue pas une fermeture déjà passée à l’arrivée sur la table, ni sur un simple renvoi', async () => {
    const app = await atTable(closedByPasses);
    expect(within(trickArea()).queryByText(/Pli remporté/)).not.toBeInTheDocument();
    await receive(app, closedByPasses);
    expect(within(trickArea()).queryByText(/Pli remporté/)).not.toBeInTheDocument();
  });
});
