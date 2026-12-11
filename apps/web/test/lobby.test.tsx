import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp, roomView, session } from './fixtures';

async function inLobby(view = roomView()) {
  const app = renderApp({ withSession: true });
  app.socket.responder = () => ({ ok: true, data: session });
  await act(async () => {
    app.socket.receive('connect');
  });
  await act(async () => {
    app.socket.receive('room', view);
    app.socket.receive('table', null);
  });
  app.socket.emitted.length = 0;
  return app;
}

describe('salon d’attente', () => {
  it('affiche le code, le lien à partager et les joueurs', async () => {
    await inLobby();
    expect(screen.getByText('ABCDE')).toBeInTheDocument();
    expect(screen.getByLabelText('Lien à partager')).toHaveValue(
      `${window.location.origin}/r/ABCDE`,
    );
    const list = screen.getByRole('list', { name: 'Joueurs' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getByText('Ana')).toBeInTheDocument();
    expect(within(list).getByText('hôte')).toBeInTheDocument();
    expect(within(list).getByText('déconnecté')).toBeInTheDocument();
  });

  it('permet à l’hôte de régler les paramètres', async () => {
    const { socket } = await inLobby();
    await userEvent.click(screen.getByRole('checkbox', { name: /Révolution/ }));
    expect(socket.emitted.at(-1)).toMatchObject({
      event: 'updateSettings',
      args: [{ variants: { revolution: true } }],
    });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Délai pour jouer' }));
    expect(socket.emitted.at(-1)).toMatchObject({
      event: 'updateSettings',
      args: [{ turnSeconds: null }],
    });
  });

  it('affiche le nombre de jeux calculé automatiquement, sans permettre de le choisir', async () => {
    await inLobby();
    expect(screen.queryByLabelText('Nombre de jeux')).not.toBeInTheDocument();
    expect(
      screen.getByText(/Nombre de jeux : automatique selon le nombre de joueurs/),
    ).toBeInTheDocument();
  });

  it('modifie le nombre de manches et le délai', async () => {
    const { socket } = await inLobby();
    const rounds = screen.getByLabelText('Nombre de manches');
    await userEvent.clear(rounds);
    await userEvent.type(rounds, '3');
    await userEvent.tab();
    expect(socket.emitted.at(-1)).toMatchObject({ event: 'updateSettings', args: [{ rounds: 3 }] });
    const seconds = screen.getByLabelText('Secondes par tour');
    await userEvent.clear(seconds);
    await userEvent.type(seconds, '30');
    await userEvent.tab();
    expect(socket.emitted.at(-1)).toMatchObject({
      event: 'updateSettings',
      args: [{ turnSeconds: 30 }],
    });
  });

  it('refuse côté client un nombre de manches hors limites', async () => {
    const { socket } = await inLobby();
    const rounds = screen.getByLabelText('Nombre de manches');
    await userEvent.clear(rounds);
    await userEvent.type(rounds, '99');
    await userEvent.tab();
    expect(socket.emitted).toHaveLength(0);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('montre les réglages sans pouvoir les modifier aux autres joueurs', async () => {
    await inLobby(
      roomView({
        hostId: 'b',
        players: roomView().players.map((p) => ({ ...p, isHost: p.id === 'b' })),
      }),
    );
    expect(screen.getByRole('checkbox', { name: /Révolution/ })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Lancer la partie' })).not.toBeInTheDocument();
    expect(screen.getByText(/L’hôte lancera la partie/)).toBeInTheDocument();
  });

  it('lance la partie à partir de 4 joueurs', async () => {
    const { socket } = await inLobby();
    await userEvent.click(screen.getByRole('button', { name: 'Lancer la partie' }));
    expect(socket.emitted.at(-1)?.event).toBe('startGame');
  });

  it('bloque le lancement sous 4 joueurs en expliquant pourquoi', async () => {
    await inLobby(roomView({ players: roomView().players.slice(0, 3), effectiveDeckCount: null }));
    expect(screen.getByRole('button', { name: 'Lancer la partie' })).toBeDisabled();
    expect(screen.getByText('Encore 1 joueur pour pouvoir lancer.')).toBeInTheDocument();
  });

  it('quitte le salon', async () => {
    const { socket } = await inLobby();
    await userEvent.click(screen.getByRole('button', { name: 'Quitter' }));
    expect(socket.emitted.at(-1)?.event).toBe('leaveRoom');
  });
});
