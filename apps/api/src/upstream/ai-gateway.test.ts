import type { RideWishes } from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';

import { createTitleWriter } from './ai-gateway.ts';
import type { TitleWriter } from './ai-gateway.ts';

const wishes: RideWishes = {
  bike: null,
  direction: 'any',
  elevation: 'flat',
  length: { by: 'duration', minutes: 90 },
  quiet: true,
  stop: 'swim',
  surface: 'mixed',
};
const ride = {
  ascent: 120,
  distance: 42_300,
  mainKind: 'water',
  seed: 1,
  startHour: 18,
  stopName: 'Strandbad Ost',
  unpavedShare: 0.52,
  wishes,
} as const;

const writerThatSays = (content: string, sent: string[] = []): TitleWriter =>
  createTitleWriter(
    'http://gateway',
    { model: 'test/model', token: async () => 'key' },
    async (_url, init) => {
      sent.push(typeof init?.body === 'string' ? init.body : '');
      return Response.json({ choices: [{ message: { content } }] });
    },
  );

describe('titles written by a model', () => {
  it('tells it about the ride and which names are taken', async () => {
    const sent: string[] = [];
    const title = await writerThatSays('Gravel to Strandbad Ost', sent)(ride, ['Riverside Loop']);

    expect(title).toBe('Gravel to Strandbad Ost');
    expect(sent.join('\n')).toContain('Length: 42 km');
    expect(sent.join('\n')).toContain('Climbing: 120 m, flat');
    expect(sent.join('\n')).toContain('place to swim, Strandbad Ost');
    expect(sent.join('\n')).toContain('Taken: Riverside Loop');
  });

  it.each([
    ['"Golden Hour Cruise"', 'Golden Hour Cruise'],
    ['**Coffee Run to Café Mohn**\n', 'Coffee Run to Café Mohn'],
    ['Dusty Meadow Spin.', 'Dusty Meadow Spin'],
  ])('cleans up %j', async (answer, title) => {
    await expect(writerThatSays(answer)(ride, [])).resolves.toBe(title);
  });

  it.each(['', 'Here are some:\nGolden Hour Cruise', `Ride ${'on '.repeat(20)}`, '<b>Loop</b>'])(
    'refuses %j',
    async (answer) => {
      await expect(writerThatSays(answer)(ride, [])).rejects.toThrow('not a title');
    },
  );
});
