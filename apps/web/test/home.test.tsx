import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp, session } from './fixtures';

describe('écran d’accueil', () => {
  it('crée un salon avec un pseudo', async () => {
    const { socket } = renderApp();
    socket.responder = () => ({ ok: true, data: session });
    await userEvent.type(
      screen.getByLabelText('Ton pseudo', { selector: '#create-nickname' }),
      'Ana',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Créer un salon' }));
    expect(socket.emitted[0]).toEqual({ event: 'createRoom', args: [{ nickname: 'Ana' }] });
  });

  it('refuse un pseudo vide sans appeler le serveur', async () => {
    const { socket } = renderApp();
    await userEvent.click(screen.getByRole('button', { name: 'Créer un salon' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Choisis un pseudo.');
    expect(socket.emitted).toHaveLength(0);
  });

  it('rejoint un salon avec un code et un pseudo', async () => {
    const { socket } = renderApp();
    await userEvent.type(screen.getByLabelText('Code du salon'), 'abcde');
    await userEvent.type(
      screen.getByLabelText('Ton pseudo', { selector: '#join-nickname' }),
      'Bob',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }));
    expect(socket.emitted[0]).toEqual({
      event: 'joinRoom',
      args: [{ code: 'ABCDE', nickname: 'Bob' }],
    });
  });

  it('refuse un code invalide', async () => {
    const { socket } = renderApp();
    await userEvent.type(screen.getByLabelText('Code du salon'), 'ab');
    await userEvent.type(
      screen.getByLabelText('Ton pseudo', { selector: '#join-nickname' }),
      'Bob',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Le code fait 5 caractères.');
    expect(socket.emitted).toHaveLength(0);
  });

  it('affiche le refus du serveur', async () => {
    const { socket } = renderApp();
    socket.responder = () => ({
      ok: false,
      error: { code: 'NICKNAME_TAKEN', message: 'Ce pseudo est déjà pris dans ce salon.' },
    });
    await userEvent.type(screen.getByLabelText('Code du salon'), 'ABCDE');
    await userEvent.type(
      screen.getByLabelText('Ton pseudo', { selector: '#join-nickname' }),
      'Bob',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Rejoindre' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ce pseudo est déjà pris dans ce salon.',
    );
  });

  it('préremplit le code depuis un lien de salon', () => {
    renderApp({ path: '/r/QWERT' });
    expect(screen.getByLabelText('Code du salon')).toHaveValue('QWERT');
  });

  it('propose de reprendre la dernière partie du navigateur', async () => {
    const { socket, store } = renderApp();
    store.save(session, 'Ana');
    socket.responder = () => ({ ok: true, data: session });
    await act(async () => {
      socket.receive('connect');
    });
    // la session de l'onglet est reprise automatiquement
    await waitFor(() => expect(socket.emitted.some((e) => e.event === 'resume')).toBe(true));
  });

  it('signale la perte de connexion', async () => {
    const { socket } = renderApp();
    await act(async () => {
      socket.receive('connect');
      socket.receive('disconnect');
    });
    expect(screen.getByRole('status')).toHaveTextContent('Connexion perdue');
  });
});
