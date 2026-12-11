import type { RoundResult } from '@president/engine';
import { titleLabel } from '../presentation/format';

interface GameEndPanelProps {
  readonly results: readonly RoundResult[];
  readonly endedEarly: boolean;
  readonly nameOf: (id: string) => string;
  readonly isHost: boolean;
  readonly onBackToLobby: () => void;
}

export function GameEndPanel({
  results,
  endedEarly,
  nameOf,
  isHost,
  onBackToLobby,
}: GameEndPanelProps) {
  const last = results.at(-1);
  const players = last?.ranking ?? [];
  const presidencies = (id: string) => results.filter((r) => r.ranking[0] === id).length;
  return (
    <section className="panel game-end" aria-labelledby="game-end-title">
      <h2 id="game-end-title">Fin de la partie</h2>
      {endedEarly && (
        <p className="hint">
          Partie arrêtée par l’hôte après {results.length} manche{results.length > 1 ? 's' : ''}.
        </p>
      )}
      <div className="table-scroll">
        <table aria-label="Récapitulatif des manches">
          <thead>
            <tr>
              <th scope="col">Joueur</th>
              {results.map((r) => (
                <th key={r.roundNumber} scope="col">
                  Manche {r.roundNumber}
                </th>
              ))}
              <th scope="col">Présidences</th>
            </tr>
          </thead>
          <tbody>
            {players.map((id) => (
              <tr key={id}>
                <th scope="row">{nameOf(id)}</th>
                {results.map((r) => {
                  const title = r.titles[id] ?? 'neutral';
                  return (
                    <td key={r.roundNumber}>
                      <span className={`title title--${title}`}>{titleLabel(title)}</span>
                    </td>
                  );
                })}
                <td>{presidencies(id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isHost ? (
        <button type="button" className="button button--primary" onClick={onBackToLobby}>
          Retour au salon
        </button>
      ) : (
        <p className="hint">L’hôte peut ramener tout le monde au salon pour rejouer.</p>
      )}
    </section>
  );
}
