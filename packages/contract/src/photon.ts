import { z } from 'zod';

import type { LatLon, Place } from './geo.ts';

/** What the place search service Photon answers, as far as odo reads it. */
export const PhotonAnswer = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        name: z.string().optional(),
        street: z.string().optional(),
        housenumber: z.string().optional(),
        city: z.string().optional(),
        county: z.string().optional(),
        country: z.string().optional(),
        osm_key: z.string().optional(),
        osm_value: z.string().optional(),
      }),
    }),
  ),
});
type Feature = z.infer<typeof PhotonAnswer>['features'][number];

const toPlace = ({ geometry, properties }: Feature): Place => {
  const { name, street, housenumber, city, county, country } = properties;
  const address = street === undefined ? undefined : [street, housenumber].filter(Boolean).join(' ');
  const town = city ?? county;
  // A street says little without its town, even where the place is named after the town.
  const parts =
    name === undefined || address === undefined || address === name
      ? [...new Set([name ?? address, town, country])]
      : [name, address, town, country];
  const label = parts.filter((part) => part !== undefined && part !== '').join(', ');
  const [lon, lat] = geometry.coordinates;
  return { label: label === '' ? 'Unnamed place' : label.slice(0, 200), lat, lon };
};

const SETTLEMENTS: ReadonlySet<string | undefined> = new Set(['city', 'town', 'village']);

const isSettlement = ({ properties }: Feature): boolean =>
  properties.osm_key === 'place' && SETTLEMENTS.has(properties.osm_value);

/** Few enough to read while typing. */
const SHOWN = 6;

/** The question to Photon for places that match a text, those close to `near` first. */
export const photonSearch = (base: string, text: string, near: LatLon | null): URL => {
  const url = new URL('/api', base);
  url.search = new URLSearchParams({
    // More than are shown, because the map often has the same place several times.
    limit: '15',
    q: text,
    ...(near === null ? {} : { lat: near.lat.toFixed(2), lon: near.lon.toFixed(2) }),
  }).toString();
  return url;
};

export const placesFrom = ({ features }: z.infer<typeof PhotonAnswer>): Place[] =>
  // A town before the stations and bus stops that carry its name.
  [...features.filter(isSettlement), ...features.filter((feature) => !isSettlement(feature))]
    .map(toPlace)
    .filter(({ label }, index, all) => all.findIndex((other) => other.label === label) === index)
    .slice(0, SHOWN);
