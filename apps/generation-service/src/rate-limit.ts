export type RateLimiter = {
  take(accountId: string): { allowed: true } | { allowed: false; retryAfterMs: number };
};

export function createMemoryRateLimiter(options: {
  limit: number;
  windowMs: number;
}): RateLimiter {
  const hits = new Map<string, number[]>();

  return {
    take(accountId) {
      const now = Date.now();
      const windowStart = now - options.windowMs;
      const recent = (hits.get(accountId) ?? []).filter((ts) => ts > windowStart);
      if (recent.length >= options.limit) {
        const retryAfterMs = Math.max(recent[0]! + options.windowMs - now, 1);
        hits.set(accountId, recent);
        return { allowed: false, retryAfterMs };
      }
      recent.push(now);
      hits.set(accountId, recent);
      return { allowed: true };
    },
  };
}
