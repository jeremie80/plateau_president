import type { ConnectionState } from '../net/GameClient';

export function ConnectionBanner({ connection }: { connection: ConnectionState }) {
  if (connection === 'online') return null;
  return (
    <div className="banner" role="status">
      {connection === 'offline'
        ? 'Connexion perdue, reconnexion en cours…'
        : 'Connexion au serveur…'}
    </div>
  );
}
