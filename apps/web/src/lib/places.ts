import { photonSearch, PhotonAnswer, placesFrom } from '@odo/contract';
import type { LatLon, Place } from '@odo/contract';

import { ApiFailureError } from './api.ts';

const PHOTON = 'https://photon.komoot.io';

/** What a place is called, and where that is: the part of the address that tells two of them apart. */
export const placeParts = (label: string): { readonly name: string; readonly area: string } => {
  const [name = label, ...area] = label.split(', ');
  return { area: area.join(', '), name };
};

/**
 * Asks Photon from the rider's browser. It does not answer the cloud servers our API runs on.
 * A plain request without own headers, or the browser would have to ask for permission first.
 */
export const searchPlaces = async (
  text: string,
  near: LatLon | null,
  signal: AbortSignal,
): Promise<Place[]> => {
  const response = await fetch(photonSearch(PHOTON, text, near), { credentials: 'omit', signal }).catch(
    () => null,
  );
  const answer = PhotonAnswer.safeParse(
    response?.ok === true ? await response.json().catch(() => null) : null,
  );
  if (!answer.success) {
    throw new ApiFailureError('upstream', 'Place search is not answering. Try again in a moment.');
  }
  return placesFrom(answer.data);
};
