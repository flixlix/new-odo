const DEFAULT_THRESHOLD_METERS = 8;

export function climbMetersFromElevation(
  elevation: readonly number[],
  thresholdMeters = DEFAULT_THRESHOLD_METERS,
): number {
  if (elevation.length < 2 || thresholdMeters < 0) {
    return 0;
  }

  let gain = 0;
  let base = elevation[0]!;
  for (let index = 1; index < elevation.length; index += 1) {
    const sample = elevation[index]!;
    const delta = sample - base;
    if (delta >= thresholdMeters) {
      gain += delta;
      base = sample;
    } else if (delta <= -thresholdMeters) {
      base = sample;
    }
  }

  return Math.round(gain);
}
