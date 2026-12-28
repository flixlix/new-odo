type Entry<Value> = { readonly value: Promise<Value>; readonly expires: number };

/** Keeps answers in this process for a while. Failed ones are asked for again. */
export const remember = <Value>(
  minutes: number,
  now: () => number,
  most = 500,
): ((key: string, load: () => Promise<Value>) => Promise<Value>) => {
  const entries = new Map<string, Entry<Value>>();
  return async (key, load) => {
    const known = entries.get(key);
    if (known !== undefined && known.expires > now()) {
      return known.value;
    }
    const value = load();
    entries.set(key, { expires: now() + minutes * 60_000, value });
    const [oldest] = entries.keys();
    if (entries.size > most && oldest !== undefined) {
      entries.delete(oldest);
    }
    try {
      return await value;
    } catch (error) {
      entries.delete(key);
      throw error;
    }
  };
};
