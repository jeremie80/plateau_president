import { useEffect } from 'react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { HomePage } from './pages/HomePage';
import { LobbyPage } from './pages/LobbyPage';
import { TablePage } from './pages/TablePage';
import { useGame } from './state/GameContext';
import { ErrorMessage } from './components/ErrorMessage';

export function App() {
  const { state } = useGame();
  const { session, room, table, connection, notice } = state;
  const inRoom = session !== null && room !== null && room.code === session.code;

  useEffect(() => {
    const path = inRoom
      ? `/r/${room.code}`
      : window.location.pathname.startsWith('/r/') && session
        ? '/'
        : null;
    if (path && path !== window.location.pathname) window.history.replaceState(null, '', path);
  }, [inRoom, room?.code, session]);

  return (
    <>
      <ConnectionBanner connection={connection} />
      {!session && <ErrorMessage message={notice} />}
      {!session ? (
        <HomePage />
      ) : !inRoom ? (
        <p className="loading">Connexion au salon…</p>
      ) : table ? (
        <TablePage table={table} room={room} />
      ) : (
        <LobbyPage room={room} />
      )}
    </>
  );
}
