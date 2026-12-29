import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const NEAR = { lat: 47.85, lon: 9.01 };
const TOWNS = {
  results: [
    { admin1: 'Bavaria', country: 'Germany', latitude: 49.9, longitude: 11.6, name: 'Singen' },
    { admin1: 'Baden-Württemberg', country: 'Germany', latitude: 47.76, longitude: 8.84, name: 'Singen' },
  ],
};

const search = async (text: string): Promise<readonly string[]> => {
  const { searchPlaces } = await import('./places.ts');
  const places = await searchPlaces(text, NEAR, new AbortController().signal);
  return places.map(({ label }) => label);
};

const answering = (answers: Readonly<Record<string, unknown>>): string[] => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', async ({ host }: URL) => {
    asked.push(host);
    return host in answers ? Response.json(answers[host]) : Promise.reject(new TypeError('refused'));
  });
  return asked;
};

describe('place search', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('finds towns while the usual service is away, those close by first', async () => {
    const asked = answering({ 'geocoding-api.open-meteo.com': TOWNS });

    await expect(search('Singen')).resolves.toStrictEqual([
      'Singen, Baden-Württemberg, Germany',
      'Singen, Bavaria, Germany',
    ]);

    await search('Singen am');

    expect(asked).toStrictEqual([
      'photon.komoot.io',
      'geocoding-api.open-meteo.com',
      'geocoding-api.open-meteo.com',
    ]);
  });

  it('says so when nobody answers', async () => {
    answering({});

    await expect(search('Singen')).rejects.toThrow('Place search is not answering');
  });
});
