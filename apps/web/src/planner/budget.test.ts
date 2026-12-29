import { describe, expect, it, vi } from 'vite-plus/test';

import { createBudget } from './budget.ts';

describe('request budget', () => {
  it('lets a burst through and makes the rest wait, the line first', async () => {
    vi.useFakeTimers();
    try {
      const done: string[] = [];
      const budget = createBudget(2, 1000, () => Date.now());
      const ask = async (name: string, urgent: boolean): Promise<void> =>
        budget(urgent, async () => {
          done.push(name);
        });
      const all = Promise.all([ask('a', true), ask('b', true), ask('details', false), ask('line', true)]);
      await vi.advanceTimersByTimeAsync(10);

      expect(done).toStrictEqual(['a', 'b']);

      await vi.advanceTimersByTimeAsync(1050);

      expect(done).toStrictEqual(['a', 'b', 'line']);

      await vi.advanceTimersByTimeAsync(1050);
      await all;

      expect(done).toStrictEqual(['a', 'b', 'line', 'details']);
    } finally {
      vi.useRealTimers();
    }
  });
});
