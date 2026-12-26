import process from 'node:process';

/** Carries on without an optional service that does not answer, and says so in the log. */
export const orElse = async <Value, Fallback>(
  value: Promise<Value>,
  fallback: Fallback,
): Promise<Value | Fallback> => {
  try {
    return await value;
  } catch (error) {
    process.stderr.write(`${String(error)}\n`);
    return fallback;
  }
};
