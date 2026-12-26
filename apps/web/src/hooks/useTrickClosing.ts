import type { Card, HistoryEntry, PlayerId } from '@president/engine';
import { useEffect, useState } from 'react';

/** Doit correspondre à la durée de l'animation `trick-sweep` dans styles.css. */
export const TRICK_CLOSING_MS = 1100;

export interface TrickClosing {
  /** Change à chaque fermeture, pour relancer l'animation. */
  readonly key: number;
  readonly winnerId: PlayerId;
  readonly cards: readonly Card[];
}

interface Tracking {
  readonly history: readonly HistoryEntry[];
  readonly closing: TrickClosing | null;
  readonly count: number;
}

const endsWithTrickEnd = (history: readonly HistoryEntry[]) => history.at(-1)?.type === 'trickEnd';

/** Le pli est remporté par l'auteur du dernier coup, même s'il est sorti depuis. */
function lastPlayOf(history: readonly HistoryEntry[]) {
  const lastPlay = history.findLast((entry) => entry.type === 'play');
  return lastPlay?.type === 'play' ? lastPlay : null;
}

// Les vues arrivent du réseau : on compare le contenu du coup, pas l'identité de l'objet.
function playSignature(history: readonly HistoryEntry[]): string | null {
  const lastPlay = lastPlayOf(history);
  return lastPlay ? `${lastPlay.playerId}:${lastPlay.cards.map((c) => c.id).join(',')}` : null;
}

/**
 * Signale la fermeture d'un pli : l'historique se termine par `trickEnd` et le pli fermé
 * n'est pas celui de la vue précédente (un même coup peut ouvrir et fermer un pli). Un renvoi
 * de la même vue ne relance rien ; le coup suivant interrompt l'animation.
 */
export function useTrickClosing(history: readonly HistoryEntry[]): TrickClosing | null {
  const [tracking, setTracking] = useState<Tracking>({ history, closing: null, count: 0 });

  if (tracking.history !== history) {
    setTracking(nextTracking(tracking, history));
  }

  const { closing } = tracking;
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(
      () => setTracking((t) => (t.closing === closing ? { ...t, closing: null } : t)),
      TRICK_CLOSING_MS,
    );
    return () => clearTimeout(timer);
  }, [closing]);

  return closing;
}

function nextTracking(tracking: Tracking, history: readonly HistoryEntry[]): Tracking {
  if (!endsWithTrickEnd(history)) return { ...tracking, history, closing: null };
  const alreadyClosed =
    endsWithTrickEnd(tracking.history) &&
    playSignature(tracking.history) === playSignature(history);
  if (alreadyClosed) return { ...tracking, history };
  const lastPlay = lastPlayOf(history);
  if (!lastPlay) return { ...tracking, history, closing: null };
  const count = tracking.count + 1;
  return {
    history,
    count,
    closing: { key: count, winnerId: lastPlay.playerId, cards: lastPlay.cards },
  };
}
