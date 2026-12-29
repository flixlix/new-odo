/**
 * The routing server is free and shared: it allows one request a second for each rider, and ten at once. Requests
 * beyond that wait here, those for the line itself before those for what it is like.
 */
export type Budget = <Answer>(urgent: boolean, run: () => Promise<Answer>) => Promise<Answer>;

type Waiting = { readonly urgent: boolean; readonly go: () => void };

export const createBudget = (
  burst: number,
  interval: number,
  now = (): number => performance.now(),
): Budget => {
  let left = burst;
  let filled = now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const queue: Waiting[] = [];
  const serve = (): void => {
    const earned = Math.floor((now() - filled) / interval);
    left = Math.min(burst, left + earned);
    filled = left === burst ? now() : filled + earned * interval;
    while (left > 0 && queue.length > 0) {
      const urgent = queue.findIndex((item) => item.urgent);
      const [next] = queue.splice(Math.max(0, urgent), 1);
      left -= 1;
      next?.go();
    }
    if (queue.length > 0) {
      clearTimeout(timer);
      timer = setTimeout(serve, Math.max(20, filled + interval - now()));
    }
  };
  return async (urgent, run) => {
    const { promise, resolve } = Promise.withResolvers<null>();
    queue.push({
      go: () => {
        resolve(null);
      },
      urgent,
    });
    serve();
    await promise;
    return run();
  };
};
