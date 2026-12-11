import type { Card } from '@president/engine';
import { useCallback, useMemo, useState } from 'react';

interface SelectionState {
  readonly resetKey: string;
  readonly ids: ReadonlySet<string>;
}

/**
 * Sélection de cartes, restreinte aux cartes encore en main, dans l'ordre de la main.
 * Elle repart à zéro quand `resetKey` change (nouvelle phase, nouvelle manche).
 */
export function useCardSelection(hand: readonly Card[], resetKey: string) {
  const [state, setState] = useState<SelectionState>({ resetKey, ids: new Set() });
  if (state.resetKey !== resetKey) setState({ resetKey, ids: new Set() });

  const selectedIds = useMemo(
    () => hand.filter((c) => state.ids.has(c.id)).map((c) => c.id),
    [hand, state.ids],
  );

  const toggle = useCallback((id: string) => {
    setState((current) => {
      const ids = new Set(current.ids);
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      return { ...current, ids };
    });
  }, []);

  return { selectedIds, isSelected: (id: string) => selectedIds.includes(id), toggle };
}
