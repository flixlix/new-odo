import { encode } from 'fast-png';
import { describe, expect, it } from 'vite-plus/test';

import { createTerrain } from './terrain.ts';

const LAKE = { lat: 47.74, lon: 8.97 };

/** A tile of the same height all over, in the colours of a Terrarium tile. */
const tileOf = (height: number): Response => {
  const value = height + 32_768;
  const colour = [Math.floor(value / 256), value % 256, 128];
  const data = new Uint8Array(Array.from({ length: 16 * 16 }, () => colour).flat());
  return new Response(new Uint8Array(encode({ channels: 3, data, height: 16, width: 16 })));
};

describe('terrain', () => {
  it('reads heights from the few tiles around a place, and asks for each tile once', async () => {
    const asked: string[] = [];
    const terrain = createTerrain(
      'https://tiles.example',
      async (url) => {
        asked.push(url);
        return tileOf(395);
      },
      () => 0,
    );
    const heightAt = await terrain(LAKE, 20_000);
    await terrain(LAKE, 20_000);

    expect(heightAt?.(LAKE)).toBe(395.5);
    expect(heightAt?.({ lat: LAKE.lat + 0.17, lon: LAKE.lon - 0.25 })).toBe(395.5);
    expect(asked.length).toBeLessThanOrEqual(4);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked[0]).toMatch(/^https:\/\/tiles\.example\/terrarium\/9\/\d+\/\d+\.png$/u);
  });
});
