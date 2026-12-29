import { describe, expect, it } from 'vite-plus/test';

import { inChains } from './chains.ts';

type Leg = readonly [string, string];

const follows = (before: Leg, next: Leg): boolean => before[1] === next[0];

describe('requests for neighbouring legs', () => {
  it('go out together, whatever order they were asked in', async () => {
    const chains: string[] = [];
    const ask = inChains<Leg, string>(
      follows,
      async (chain) => {
        chains.push(chain.map((leg) => leg.join('')).join(' '));
        return chain.map((leg) => leg.join('-'));
      },
      15,
    );
    const answers = await Promise.all([ask(['b', 'c']), ask(['a', 'b']), ask(['x', 'y'])]);

    expect(answers).toStrictEqual(['b-c', 'a-b', 'x-y']);
    expect(chains.toSorted()).toStrictEqual(['ab bc', 'xy']);
  });

  it('go out one by one after a failure, so that one bad leg spoils only itself', async () => {
    const ask = inChains<Leg, string>(
      follows,
      async (chain) => {
        if (chain.some(([from]) => from === 'b')) {
          throw new Error('no way');
        }
        return chain.map((leg) => leg.join('-'));
      },
      15,
    );
    const answers = await Promise.allSettled([ask(['a', 'b']), ask(['b', 'c'])]);

    expect(answers.map(({ status }) => status)).toStrictEqual(['fulfilled', 'rejected']);
  });

  it('goes around a whole loop once', async () => {
    let requests = 0;
    const ask = inChains<Leg, number>(
      follows,
      async (chain) => {
        requests += 1;
        return chain.map((_, index) => index);
      },
      15,
    );
    await Promise.all([ask(['a', 'b']), ask(['b', 'c']), ask(['c', 'a'])]);

    expect(requests).toBe(1);
  });
});
