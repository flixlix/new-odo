import { photonSearch, PhotonAnswer, placesFrom } from '@odo/contract';
import type { LatLon, Place } from '@odo/contract';
import { distanceBetween } from '@odo/engine';
import { z } from 'zod';

import { ApiFailureError } from './api.ts';

const PHOTON = 'https://photon.komoot.io';
/** Knows towns and villages only, and steps in while Photon is away. */
const TOWNS = 'https://geocoding-api.open-meteo.com';
/** Milliseconds that a rider waits for Photon, and how long it is left alone after it did not answer. */
const PATIENCE = 4000;
const REST = 2 * 60_000;
/** Metres around the rider within which a small village is more likely meant than a far away city. */
const NEARBY = 100_000;

const TownsAnswer = z.object({
  results: z
    .array(
      z.object({
        admin1: z.string().optional(),
        country: z.string().optional(),
        latitude: z.number(),
        longitude: z.number(),
        name: z.string(),
      }),
    )
    .default([]),
});

/** What a place is called, and where that is: the part of the address that tells two of them apart. */
export const placeParts = (label: string): { readonly name: string; readonly area: string } => {
  const [name = label, ...area] = label.split(', ');
  return { area: area.join(', '), name };
};

/** Plain requests without own headers, or the browser would have to ask for permission first. */
const ask = async <Schema extends z.ZodType>(
  url: URL,
  schema: Schema,
  signal: AbortSignal,
): Promise<z.output<Schema> | null> => {
  const response = await fetch(url, {
    credentials: 'omit',
    signal: AbortSignal.any([signal, AbortSignal.timeout(PATIENCE)]),
  }).catch(() => null);
  const answer = schema.safeParse(response?.ok === true ? await response.json().catch(() => null) : null);
  return answer.success ? answer.data : null;
};

const findTowns = async (text: string, near: LatLon | null, signal: AbortSignal): Promise<Place[] | null> => {
  const url = new URL('/v1/search', TOWNS);
  url.search = new URLSearchParams({ count: '20', language: 'en', name: text }).toString();
  const answer = await ask(url, TownsAnswer, signal);
  if (answer === null) {
    return null;
  }
  const places = answer.results.map(({ admin1, country, latitude, longitude, name }) => ({
    label: [name, admin1, country].filter((part) => part !== undefined).join(', '),
    lat: latitude,
    lon: longitude,
  }));
  const isNear = (place: Place): boolean => near !== null && distanceBetween(near, place) < NEARBY;
  return [...places.filter(isNear), ...places.filter((place) => !isNear(place))]
    .filter(({ label }, index, all) => all.findIndex((other) => other.label === label) === index)
    .slice(0, 6);
};

const photon = { restsUntil: 0 };

/**
 * Asks from the rider's browser, because Photon does not answer the cloud servers our API runs on. Photon
 * knows every street and station. It is a free service that is away at times, and then towns have to do.
 */
export const searchPlaces = async (
  text: string,
  near: LatLon | null,
  signal: AbortSignal,
): Promise<Place[]> => {
  if (Date.now() >= photon.restsUntil) {
    const answer = await ask(photonSearch(PHOTON, text, near), PhotonAnswer, signal);
    if (answer !== null) {
      return placesFrom(answer);
    }
    signal.throwIfAborted();
    photon.restsUntil = Date.now() + REST;
  }
  const towns = await findTowns(text, near, signal);
  if (towns === null) {
    signal.throwIfAborted();
    throw new ApiFailureError('upstream', 'Place search is not answering. Try again in a moment.');
  }
  return towns;
};
