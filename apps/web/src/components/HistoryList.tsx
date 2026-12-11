import type { HistoryEntry } from '@president/engine';
import { historyText } from '../presentation/format';

export function HistoryList({
  history,
  nameOf,
}: {
  history: readonly HistoryEntry[];
  nameOf: (id: string) => string;
}) {
  const newestFirst = [...history].reverse();
  return (
    <section className="panel history">
      <h2>Derniers coups</h2>
      <ol aria-label="Derniers coups">
        {newestFirst.map((entry, index) => (
          <li key={history.length - index} className={`history__${entry.type}`}>
            {historyText(entry, nameOf)}
          </li>
        ))}
      </ol>
      {history.length === 0 && <p className="hint">Rien pour l’instant.</p>}
    </section>
  );
}
