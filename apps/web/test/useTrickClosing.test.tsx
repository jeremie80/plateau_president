import type { HistoryEntry } from '@president/engine';
import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRICK_CLOSING_MS, useTrickClosing } from '../src/hooks/useTrickClosing';
import { card } from './fixtures';

const play: HistoryEntry = {
  type: 'play',
  playerId: 'b',
  cards: [card('c5', 5)],
  combination: { kind: 'set', rank: 5, size: 1 },
};

describe('useTrickClosing', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('en mode strict, signale une seule fermeture et la retire après le délai', () => {
    const { result, rerender } = renderHook(
      (history: readonly HistoryEntry[]) => useTrickClosing(history),
      { initialProps: [play] as readonly HistoryEntry[], wrapper: StrictMode },
    );
    expect(result.current).toBeNull();
    rerender([play, { type: 'trickEnd', leaderId: 'b' }]);
    expect(result.current).toMatchObject({ winnerId: 'b', cards: play.cards });
    act(() => {
      vi.advanceTimersByTime(TRICK_CLOSING_MS);
    });
    expect(result.current).toBeNull();
  });

  it('ne signale rien si le dernier coup est sorti de l’historique tronqué', () => {
    const passes: HistoryEntry[] = Array.from({ length: 14 }, () => ({
      type: 'pass',
      playerId: 'b',
    }));
    const { result, rerender } = renderHook(
      (history: readonly HistoryEntry[]) => useTrickClosing(history),
      { initialProps: passes },
    );
    rerender([...passes.slice(1), { type: 'trickEnd', leaderId: 'b' }]);
    expect(result.current).toBeNull();
  });

  it('détecte un pli ouvert et fermé par le même coup', () => {
    const closed = [play, { type: 'trickEnd', leaderId: 'b' }] as const;
    const sevenByDan: HistoryEntry = {
      type: 'play',
      playerId: 'd',
      cards: [card('d7', 7)],
      combination: { kind: 'set', rank: 7, size: 1 },
    };
    const { result, rerender } = renderHook(
      (history: readonly HistoryEntry[]) => useTrickClosing(history),
      { initialProps: [play] as readonly HistoryEntry[], wrapper: StrictMode },
    );
    rerender([...closed]);
    const first = result.current;
    rerender([...closed, sevenByDan, { type: 'trickEnd', leaderId: 'd' }]);
    expect(result.current).toMatchObject({ winnerId: 'd', cards: sevenByDan.cards });
    expect(result.current?.key).not.toBe(first?.key);
  });
});
