import type { Calibration, FeedbackInput } from '@odo/contract';

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

export type RiddenRoute = {
  /** Predicted, in seconds. */
  readonly duration: number;
  readonly unpavedShare: number;
};

/**
 * Moves the rider's model a little towards what they reported. Early rides
 * count more, and no single ride can swing it far.
 */
export const learnFrom = (
  calibration: Calibration,
  feedback: Pick<FeedbackInput, 'effort' | 'enjoyment' | 'liked' | 'disliked' | 'minutes'>,
  route: RiddenRoute,
): Calibration => {
  const rate = 1 / Math.min(8, calibration.rides + 2);
  const measured = feedback.minutes === null ? 1 : clamp(route.duration / (feedback.minutes * 60), 0.6, 1.6);
  const surfaceSignal =
    Number(feedback.liked.includes('surface')) - Number(feedback.disliked.includes('surface'));
  const surfaceDirection = route.unpavedShare > 0.35 ? 1 : -1;
  const quietSignal = feedback.disliked.includes('quiet') ? -0.5 : 0;
  return {
    capacity: clamp(calibration.capacity * (1 - feedback.effort * 0.2) ** rate, 0.5, 2),
    rides: calibration.rides + 1,
    speed: clamp(calibration.speed * measured ** rate, 0.6, 1.6),
    trafficTolerance: clamp(calibration.trafficTolerance + quietSignal * rate, -1, 0),
    unpavedTaste: clamp(calibration.unpavedTaste + surfaceSignal * surfaceDirection * rate, -1, 1),
  };
};
