import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { GameClient, type SocketLike } from './net/GameClient';
import { createSocket } from './net/socket';
import { SessionStore } from './net/sessionStore';
import { GameProvider } from './state/GameContext';
import './styles.css';

const client = new GameClient(
  createSocket() as unknown as SocketLike,
  new SessionStore(sessionStorage, localStorage),
);
const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable.');

createRoot(root).render(
  <StrictMode>
    <GameProvider client={client}>
      <App />
    </GameProvider>
  </StrictMode>,
);
