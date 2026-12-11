import { describe, expect, it } from 'vitest';
import { RateLimiter } from '../src/transport/RateLimiter';

describe('limitation de débit', () => {
  it('autorise une rafale jusqu’à la capacité puis refuse', () => {
    let now = 0;
    const limiter = new RateLimiter({ capacity: 3, refillPerSecond: 1, now: () => now });
    expect([limiter.take(), limiter.take(), limiter.take(), limiter.take()]).toEqual([
      true,
      true,
      true,
      false,
    ]);
    now = 1000;
    expect(limiter.take()).toBe(true);
    expect(limiter.take()).toBe(false);
  });

  it('ne dépasse jamais la capacité en se rechargeant', () => {
    let now = 0;
    const limiter = new RateLimiter({ capacity: 2, refillPerSecond: 10, now: () => now });
    now = 60_000;
    expect([limiter.take(), limiter.take(), limiter.take()]).toEqual([true, true, false]);
  });
});
