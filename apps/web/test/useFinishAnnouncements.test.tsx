import type { HistoryEntry, PlayerView } from '@president/engine';
import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FINISH_ANNOUNCEMENT_MS,
  useFinishAnnouncements,
} from '../src/hooks/useFinishAnnouncements';
import { gameView } from './fixtures';

const bobFinished: HistoryEntry = { type: 'finished', playerId: 'b', penalized: false };

describe('useFinishAnnouncements en mode strict', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('annonce une seule fois chaque sortie et la retire après le délai', () => {
    const { result, rerender } = renderHook((game: PlayerView) => useFinishAnnouncements(game), {
      initialProps: gameView(),
      wrapper: StrictMode,
    });
    expect(result.current).toBeNull();
    rerender(gameView({ history: [bobFinished] }));
    expect(result.current).toMatchObject({ playerId: 'b', penalized: false });
    act(() => {
      vi.advanceTimersByTime(FINISH_ANNOUNCEMENT_MS);
    });
    expect(result.current).toBeNull();
  });
});
