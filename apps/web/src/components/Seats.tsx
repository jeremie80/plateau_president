import type { SeatView, Title } from '@president/engine';
import { useEffect, useRef } from 'react';
import { titleLabel } from '../presentation/format';

interface SeatsProps {
  readonly seats: readonly SeatView[];
  readonly meId: string;
  readonly nameOf: (id: string) => string;
  readonly connected: (id: string) => boolean;
  readonly lastPlayerId: string | null;
  readonly justFinishedId: string | null;
}

export function Seats({
  seats,
  meId,
  nameOf,
  connected,
  lastPlayerId,
  justFinishedId,
}: SeatsProps) {
  const listRef = useRef<HTMLOListElement>(null);
  const turnId = seats.find((s) => s.isTurn)?.id;

  // Sur mobile, la rangée de joueurs défile : on garde visible celui qui doit jouer.
  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    active?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [turnId]);

  return (
    <ol ref={listRef} className="seats" aria-label="Joueurs autour de la table">
      {seats.map((seat) => {
        const classes = [
          'seat',
          seat.isTurn ? 'seat--turn' : '',
          seat.isOut ? 'seat--out' : '',
          seat.id === meId ? 'seat--me' : '',
          seat.id === justFinishedId ? 'seat--just-finished' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return (
          <li key={seat.id} className={classes} aria-current={seat.isTurn ? 'true' : undefined}>
            <span className="seat__name">
              {nameOf(seat.id)}
              {seat.id === meId && <span className="tag">toi</span>}
            </span>
            <span className="seat__count">
              {seat.cardCount} carte{seat.cardCount > 1 ? 's' : ''}
            </span>
            <SeatTitle previous={seat.title} earned={seat.earnedTitle} />
            <span className="seat__status">
              {seat.isTurn && <span className="tag tag--turn">joue</span>}
              {seat.hasPassed && <span className="tag">a passé</span>}
              {seat.isOut && <span className="tag">sorti</span>}
              {seat.id === lastPlayerId && !seat.isTurn && (
                <span className="tag tag--lead">mène</span>
              )}
              {!connected(seat.id) && <span className="tag tag--away">déconnecté</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function SeatTitle({ previous, earned }: { previous: Title | null; earned: Title | null }) {
  if (!earned) return previous && <TitleBadge title={previous} />;
  const label = previous
    ? `Rôle : ${titleLabel(previous)}, devient ${titleLabel(earned)}`
    : `Rôle : devient ${titleLabel(earned)}`;
  return (
    <span className="seat__titles" role="img" aria-label={label}>
      {previous && <TitleBadge title={previous} />}
      {previous && <span aria-hidden="true">→</span>}
      <TitleBadge title={earned} />
    </span>
  );
}

function TitleBadge({ title }: { title: Title }) {
  return <span className={`title title--${title}`}>{titleLabel(title)}</span>;
}
