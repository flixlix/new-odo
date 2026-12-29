import { encodeLine } from '@odo/engine';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';

import { findGravel, knownWays, looksForGravel } from './gravel.ts';
import { costingFor } from './valhalla.ts';

const HOME = { lat: 48, lon: 9 };
const AWAY = { lat: 48, lon: 9.1 };
const UNPAVED = costingFor('gravel', { elevation: 'rolling', quiet: true, surface: 'unpaved' });

/** Over a point north of the direct line, the further the longer. */
const over = (north: number): string => encodeLine([HOME, { lat: 48 + north, lon: 9.05 }, AWAY]);

const tripOf = (shape: string): object => ({ trip: { legs: [{ maneuvers: [], shape }] } });

/** A routing server that offers lines, and knows the surface of each. */
const serve = (lines: Readonly<Record<string, string>>): void => {
  const [first = '', ...others] = Object.keys(lines);
  const answer = (path: string, body: unknown): object => {
    if (path === '/route') {
      return { ...tripOf(first), alternates: others.map(tripOf) };
    }
    const { encoded_polyline: shape } = z.object({ encoded_polyline: z.string() }).parse(body);
    return {
      edges: [{ begin_shape_index: 0, end_shape_index: 2, surface: lines[shape], use: 'road' }],
      shape,
    };
  };
  vi.stubGlobal('fetch', async (address: string, init?: { readonly body?: string }) => {
    const { hostname, pathname } = new URL(address);
    return hostname.startsWith('valhalla')
      ? Response.json(answer(pathname, JSON.parse(init?.body ?? '{}')))
      : new Response(null, { status: 503 });
  });
};

describe('a ride on gravel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('takes the way with the most of it', async () => {
    serve({ [over(0)]: 'paved_smooth', [over(0.005)]: 'gravel' });
    const line = await findGravel(HOME, AWAY, UNPAVED);

    expect(line.points[1]?.lat).toBeCloseTo(48.005, 5);
    expect(knownWays(line)?.ways).toHaveLength(2);
  });

  it('does not go far out of its way', async () => {
    serve({ [over(0)]: 'paved_smooth', [over(0.05)]: 'gravel' });
    const line = await findGravel(HOME, AWAY, UNPAVED);

    expect(line.points[1]?.lat).toBeCloseTo(48, 5);
  });

  it('is only looked for by those who want it, where there is a choice', () => {
    const mixed = costingFor('gravel', { elevation: 'rolling', quiet: true, surface: 'mixed' });

    expect(looksForGravel(UNPAVED, HOME, AWAY)).toBe(true);
    expect(looksForGravel(mixed, HOME, AWAY)).toBe(false);
    expect(looksForGravel(UNPAVED, HOME, { lat: 48, lon: 9.01 })).toBe(false);
  });
});
