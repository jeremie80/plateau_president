import type { RoundResult } from '@president/engine';
import { titleLabel } from '../presentation/format';
import { Countdown } from './Countdown';

interface RoundEndPanelProps {
  readonly result: RoundResult;
  readonly nameOf: (id: string) => string;
  readonly isHost: boolean;
  readonly nextRoundAt: number | null;
  readonly onNext: () => void;
}

export function RoundEndPanel({ result, nameOf, isHost, nextRoundAt, onNext }: RoundEndPanelProps) {
  return (
    <section className="panel round-end" aria-labelledby="round-end-title">
      <h2 id="round-end-title">Fin de la manche {result.roundNumber}</h2>
      <Ranking result={result} nameOf={nameOf} />
      <div className="round-end__actions">
        {nextRoundAt !== null && <Countdown deadline={nextRoundAt} label="Manche suivante dans" />}
        {isHost && (
          <button type="button" className="button button--primary" onClick={onNext}>
            Manche suivante
          </button>
        )}
      </div>
    </section>
  );
}

export function Ranking({
  result,
  nameOf,
}: {
  result: RoundResult;
  nameOf: (id: string) => string;
}) {
  return (
    <ol className="ranking" aria-label={`Classement de la manche ${result.roundNumber}`}>
      {result.ranking.map((id) => {
        const title = result.titles[id] ?? 'neutral';
        return (
          <li key={id}>
            <span className="ranking__name">{nameOf(id)}</span>
            <span className={`title title--${title}`}>{titleLabel(title)}</span>
          </li>
        );
      })}
    </ol>
  );
}
