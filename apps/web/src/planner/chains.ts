/**
 * Joins what is asked for at the same moment into as few requests as possible. Two asks go together when one
 * starts where the other ends, like the two legs beside a point that was moved.
 */
export const inChains = <Ask, Answer>(
  follows: (before: Ask, next: Ask) => boolean,
  run: (chain: readonly Ask[]) => Promise<readonly Answer[]>,
  longest: number,
): ((ask: Ask) => Promise<Answer>) => {
  type Open = {
    readonly ask: Ask;
    readonly resolve: (answer: Answer) => void;
    readonly reject: (error: unknown) => void;
  };
  let open: Open[] = [];

  const settle = async (chain: readonly Open[]): Promise<void> => {
    try {
      const answers = await run(chain.map(({ ask }) => ask));
      for (const [index, { resolve, reject }] of chain.entries()) {
        const answer = answers[index];
        if (answer === undefined) {
          reject(new Error('An answer is missing'));
        } else {
          resolve(answer);
        }
      }
    } catch (error) {
      if (chain.length > 1) {
        // One leg without a way must not take its neighbours with it.
        await Promise.all(chain.map(async (one) => settle([one])));
      } else {
        chain[0]?.reject(error);
      }
    }
  };

  const flush = (): void => {
    const waiting = open;
    open = [];
    while (waiting.length > 0) {
      // Begin with one that no other leads up to, so that a chain comes out whole.
      const first = waiting.findIndex(
        (item) => !waiting.some(({ ask }) => ask !== item.ask && follows(ask, item.ask)),
      );
      const chain = waiting.splice(Math.max(0, first), 1);
      while (chain.length < longest) {
        const last = chain.at(-1);
        const next = waiting.findIndex(({ ask }) => last !== undefined && follows(last.ask, ask));
        if (next === -1) {
          break;
        }
        chain.push(...waiting.splice(next, 1));
      }
      void settle(chain);
    }
  };

  return async (ask) => {
    const { promise, resolve, reject } = Promise.withResolvers<Answer>();
    if (open.length === 0) {
      setTimeout(flush, 0);
    }
    open.push({ ask, reject, resolve });
    return promise;
  };
};
