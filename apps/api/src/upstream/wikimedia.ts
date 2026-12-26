import type { Photo, Route } from '@odo/contract';
import { nearestOnTrack, pointAt } from '@odo/engine';
import { z } from 'zod';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';
import { remember } from './remember.ts';

const Page = z.object({
  pageid: z.number(),
  coordinates: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
  imageinfo: z
    .array(
      z.object({
        thumburl: z.string().optional(),
        descriptionurl: z.string(),
        mime: z.string(),
        width: z.number(),
        height: z.number(),
        extmetadata: z
          .object({
            Artist: z.object({ value: z.string() }).optional(),
            LicenseShortName: z.object({ value: z.string() }).optional(),
          })
          .default({}),
      }),
    )
    .optional(),
});
const Answer = z.object({ query: z.object({ pages: z.record(z.string(), Page) }).optional() });

const plain = (html: string): string => html.replaceAll(/<[^>]*>/gu, '').trim();

export type PhotoSource = (route: Pick<Route, 'sections' | 'track'>) => Promise<Photo[]>;

/** Freely licensed photos taken along the route, one per section where there is one. */
export const createWikimedia = (base: string, fetch: Fetch, now: () => number): PhotoSource => {
  const client = createClient({ fetch, parallel: 3, service: 'Wikimedia', timeout: 8000 });
  const cached = remember<z.infer<typeof Answer>>(24 * 60, now);
  const near = async (lat: number, lon: number): Promise<z.infer<typeof Page>[]> => {
    const url = new URL('/w/api.php', base);
    url.search = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'geosearch',
      ggscoord: `${lat.toFixed(4)}|${lon.toFixed(4)}`,
      ggslimit: '12',
      ggsnamespace: '6',
      ggsradius: '1500',
      iiprop: 'url|mime|size|extmetadata',
      iiurlwidth: '960',
      prop: 'imageinfo|coordinates',
    }).toString();
    const answer = await cached(url.search, async () => client.get(url, Answer));
    return Object.values(answer.query?.pages ?? {});
  };
  return async ({ sections, track }) => {
    const found = await Promise.allSettled(
      sections.map(async (section) => {
        const [lon, lat] = pointAt(track, (section.from + section.to) / 2);
        const pages = await near(lat, lon);
        return pages.flatMap((page): Photo[] => {
          const [image] = page.imageinfo ?? [];
          const [position] = page.coordinates ?? [];
          if (image?.thumburl === undefined || image.mime !== 'image/jpeg' || image.width < image.height) {
            return [];
          }
          const at = position === undefined ? null : nearestOnTrack([...track], position).at;
          const artist = plain(image.extmetadata.Artist?.value ?? 'Wikimedia Commons');
          const licence = image.extmetadata.LicenseShortName?.value ?? '';
          return [
            {
              at: at !== null && at >= section.from && at < section.to ? at : (section.from + section.to) / 2,
              credit: [artist.slice(0, 60), licence].filter((part) => part !== '').join(', '),
              creditUrl: image.descriptionurl,
              id: `wikimedia-${page.pageid}`,
              source: 'wikimedia',
              url: image.thumburl,
            },
          ];
        });
      }),
    );
    const used = new Set<string>();
    return found.flatMap((result) => {
      const photo =
        result.status === 'fulfilled' ? result.value.find((candidate) => !used.has(candidate.id)) : undefined;
      if (photo === undefined) {
        return [];
      }
      used.add(photo.id);
      return [photo];
    });
  };
};
