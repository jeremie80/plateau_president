import { MIN_PLAYERS } from '@president/engine';
import type { RoomView } from '@president/protocol';
import { useState } from 'react';
import { ErrorMessage } from '../components/ErrorMessage';
import { SettingsPanel } from '../components/SettingsPanel';
import { useAction } from '../hooks/useAction';
import { useGame } from '../state/GameContext';

export function shareLink(code: string): string {
  return `${window.location.origin}/r/${code}`;
}

export function LobbyPage({ room }: { room: RoomView }) {
  const { client } = useGame();
  const { error, run } = useAction();
  const [copied, setCopied] = useState(false);
  const isHost = room.meId === room.hostId;
  const missing = Math.max(0, MIN_PLAYERS - room.players.length);
  const link = shareLink(room.code);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="lobby">
      <header className="lobby__header">
        <div>
          <p className="eyebrow">Salon</p>
          <p className="room-code">{room.code}</p>
        </div>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => void run(() => client.leave())}
        >
          Quitter
        </button>
      </header>
      <ErrorMessage message={error} />
      <section className="panel share">
        <label htmlFor="share-link">Lien à partager</label>
        <div className="share__row">
          <input id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} />
          <button type="button" className="button" onClick={() => void copy()}>
            {copied ? 'Copié !' : 'Copier'}
          </button>
        </div>
      </section>
      <div className="lobby__grid">
        <section className="panel">
          <h2>Joueurs ({room.players.length}/15)</h2>
          <ul className="player-list" aria-label="Joueurs">
            {room.players.map((player) => (
              <li key={player.id} className={player.connected ? '' : 'player--away'}>
                <span className="player__name">{player.nickname}</span>
                {player.id === room.meId && <span className="tag">toi</span>}
                {player.isHost && <span className="tag tag--host">hôte</span>}
                {!player.connected && <span className="tag tag--away">déconnecté</span>}
              </li>
            ))}
          </ul>
          {isHost ? (
            <>
              <button
                type="button"
                className="button button--primary"
                disabled={missing > 0}
                onClick={() => void run(() => client.startGame())}
              >
                Lancer la partie
              </button>
              {missing > 0 && (
                <p className="hint">
                  Encore {missing} joueur{missing > 1 ? 's' : ''} pour pouvoir lancer.
                </p>
              )}
            </>
          ) : (
            <p className="hint">L’hôte lancera la partie dès que tout le monde est prêt.</p>
          )}
        </section>
        <SettingsPanel
          settings={room.settings}
          effectiveDeckCount={room.effectiveDeckCount}
          editable={isHost}
          onChange={(settings) => void run(() => client.updateSettings(settings))}
        />
      </div>
    </main>
  );
}
