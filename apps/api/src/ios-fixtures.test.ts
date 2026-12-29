import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  Conditions,
  Photo,
  PlaceResults,
  RideLight,
  Rider,
  Route,
  RouteProfile,
  SearchNews,
} from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';

const FIXTURES = path.resolve(import.meta.dirname, '../../../apps/ios/OdoKit/Tests/OdoKitTests/Fixtures');

/** The Swift tests decode the same files, so a change to the contract cannot miss the iOS app. */
describe('the answers the iOS app is tested with', () => {
  it.each([
    ['conditions', Conditions],
    ['light', RideLight],
    ['photos', z.array(Photo)],
    ['places', PlaceResults],
    ['profiles', z.array(RouteProfile)],
    ['rider', Rider],
    ['route', Route],
    ['search', z.array(SearchNews)],
  ])('%s follow the contract', async (name, schema) => {
    const answer: unknown = JSON.parse(await readFile(path.join(FIXTURES, `${name}.json`), 'utf8'));

    expect(schema.safeParse(answer).error).toBeUndefined();
  });
});
