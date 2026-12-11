import type { IdFactory } from '../src/rooms/ids';

export function sequentialIds(): IdFactory {
  let n = 0;
  return {
    playerId: () => `player-${(n += 1)}`,
    token: () => (n += 1).toString(16).padStart(32, '0'),
  };
}

export function seededRng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
