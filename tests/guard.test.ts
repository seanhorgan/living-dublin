import { describe, expect, it } from 'vitest';
import { DailyCap } from '../server/src/core/guard.ts';

const DAY = 864e5;
const T0 = Date.UTC(2026, 11, 4, 9, 0, 0);

describe('DailyCap', () => {
  it('allows exactly `limit` calls per visitor per day, then refuses', () => {
    const cap = new DailyCap();
    for (let i = 0; i < 5; i++) expect(cap.take('1.2.3.4', 5, T0 + i)).toBe(true);
    expect(cap.take('1.2.3.4', 5, T0 + 10)).toBe(false);
  });

  it('keeps visitors independent', () => {
    const cap = new DailyCap();
    for (let i = 0; i < 5; i++) cap.take('1.2.3.4', 5, T0);
    expect(cap.take('5.6.7.8', 5, T0)).toBe(true);
  });

  it('resets at the UTC day boundary rather than rolling', () => {
    const cap = new DailyCap();
    for (let i = 0; i < 3; i++) cap.take('1.2.3.4', 3, T0);
    expect(cap.take('1.2.3.4', 3, T0 + 60e3)).toBe(false);
    expect(cap.take('1.2.3.4', 3, T0 + DAY)).toBe(true);
  });

  it('prunes buckets older than a day so memory cannot creep', () => {
    const cap = new DailyCap();
    cap.take('1.2.3.4', 5, T0);
    expect(cap.size).toBe(1);
    cap.prune(T0 + 2 * DAY);
    expect(cap.size).toBe(0);
  });
});
