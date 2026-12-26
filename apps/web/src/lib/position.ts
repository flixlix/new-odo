import type { LatLon } from '@odo/contract';

const OPTIONS: PositionOptions = { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 };

/** Asks the browser where the rider is. Rejects with a sentence that can be shown as it is. */
export const currentPosition = async (): Promise<LatLon> => {
  const { promise, resolve, reject } = Promise.withResolvers<LatLon>();
  if ('geolocation' in navigator) {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        resolve({ lat: coords.latitude, lon: coords.longitude });
      },
      () => {
        reject(
          new Error('odo could not find your location. Allow it in your browser, or search for a place.'),
        );
      },
      OPTIONS,
    );
  } else {
    reject(new Error('This browser cannot share your location. Search for a place instead.'));
  }
  return promise;
};

export type Fix = LatLon & { readonly speed: number | null; readonly heading: number | null };

export const watchPosition = (onFix: (fix: Fix) => void, onProblem: () => void): (() => void) => {
  if (!('geolocation' in navigator)) {
    onProblem();
    return () => {
      // Nothing was started.
    };
  }
  const id = navigator.geolocation.watchPosition(
    ({ coords }) => {
      onFix({ heading: coords.heading, lat: coords.latitude, lon: coords.longitude, speed: coords.speed });
    },
    onProblem,
    OPTIONS,
  );
  return () => {
    navigator.geolocation.clearWatch(id);
  };
};
