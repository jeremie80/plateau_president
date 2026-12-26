import type { HistoryEntry, PlayerId, PlayerView, Title } from '@president/engine';
import { useEffect, useState } from 'react';

export const FINISH_ANNOUNCEMENT_MS = 2500;

export interface FinishAnnouncement {
  /** Identifie la sortie (manche et joueur) : un joueur ne sort qu'une fois par manche. */
  readonly key: string;
  readonly playerId: PlayerId;
  readonly penalized: boolean;
  /** Figé à la sortie : la manche suivante remet les rôles gagnés à zéro. */
  readonly title: Title | null;
}

type FinishedEntry = Extract<HistoryEntry, { type: 'finished' }>;
type TableState = Pick<PlayerView, 'history' | 'roundNumber' | 'seats'>;

interface Tracking {
  readonly history: readonly HistoryEntry[];
  readonly seen: ReadonlySet<string>;
  readonly queue: readonly FinishAnnouncement[];
}

function announcementsOf(game: TableState): FinishAnnouncement[] {
  return game.history
    .filter((entry): entry is FinishedEntry => entry.type === 'finished')
    .map(({ playerId, penalized }) => ({
      key: `${game.roundNumber}:${playerId}`,
      playerId,
      penalized,
      title: game.seats.find((seat) => seat.id === playerId)?.earnedTitle ?? null,
    }));
}

/**
 * Annonce, une à une, les sorties survenues depuis l'arrivée sur la table.
 * Les sorties déjà présentes au premier affichage (reconnexion) ne sont pas rejouées.
 */
export function useFinishAnnouncements(game: TableState): FinishAnnouncement | null {
  const [tracking, setTracking] = useState<Tracking>(() => ({
    history: game.history,
    seen: new Set(announcementsOf(game).map((a) => a.key)),
    queue: [],
  }));

  if (tracking.history !== game.history) {
    const fresh = announcementsOf(game).filter((a) => !tracking.seen.has(a.key));
    setTracking({
      history: game.history,
      seen: new Set([...tracking.seen, ...fresh.map((a) => a.key)]),
      queue: [...tracking.queue, ...fresh],
    });
  }

  const current = tracking.queue[0] ?? null;
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(
      () => setTracking((t) => ({ ...t, queue: t.queue.slice(1) })),
      FINISH_ANNOUNCEMENT_MS,
    );
    return () => clearTimeout(timer);
  }, [current]);

  return current;
}
