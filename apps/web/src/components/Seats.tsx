import type { SeatView } from '@president/engine';
import { useEffect, useRef } from 'react';
import { titleLabel } from '../presentation/format';

interface SeatsProps {
  readonly seats: readonly SeatView[];
  readonly meId: string;
  readonly nameOf: (id: string) => string;
  readonly connected: (id: string) => boolean;
  readonly lastPlayerId: string | null;
}

export function Seats({ seats, meId, nameOf, connected, lastPlayerId }: SeatsProps) {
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
            {seat.title && (
              <span className={`title title--${seat.title}`}>{titleLabel(seat.title)}</span>
            )}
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
