import type { RideWishes, SectionKind } from '@odo/contract';
import type { NameInput } from '@odo/engine';
import { z } from 'zod';

import { UpstreamError, createClient } from './http.ts';
import type { Fetch } from './http.ts';

export type TitleAccess = {
  /** One of https://vercel.com/ai-gateway/models. */
  readonly model: string;
  readonly token: () => Promise<string>;
};

/** Gives a ride a title of its own, unlike those in `taken`. */
export type TitleWriter = (ride: NameInput, taken: readonly string[]) => Promise<string>;

const SERVICE = 'AI Gateway';

/** A title is a nicety, so nobody waits long for one. */
const PATIENCE = 3000;

const INSTRUCTIONS = `You give a bike ride a short, catchy name. Answer with the name alone: two to four words, at most 28 characters, no quotes, numbers or punctuation.

A name is one or two vivid words for what sets the ride apart, then a word for a ride: "Golden Hour Cruise", "Shady Pine Ramble", "Summit Hunter Loop", "Dusty Meadow Spin", "Early Bird Odyssey". A ride with a stop leads there: "Gravel to Strandbad Ost", "Coffee Run to Café Mohn".

Stay true to the facts and never invent a place. Do not reuse a name that is taken.`;

const SCENERY: Readonly<Record<SectionKind, string>> = {
  climb: 'uphill',
  descent: 'downhill',
  flat: 'open fields',
  forest: 'forest',
  rolling: 'rolling countryside',
  town: 'town',
  water: 'along water',
};

const STOPS: Readonly<Record<RideWishes['stop'], string>> = {
  cafe: 'café',
  none: 'stop',
  swim: 'place to swim',
  viewpoint: 'viewpoint',
  water: 'drinking water',
};

const hilliness = (climbing: number): string => {
  if (climbing < 5) {
    return 'flat';
  }
  return climbing > 14 ? 'very hilly' : 'rolling';
};

/** No start, track or rider: only what a title can speak of leaves odo. */
const describeRide = (ride: NameInput, taken: readonly string[]): string => {
  const kilometres = ride.distance / 1000;
  return [
    `Starts at: ${ride.startHour}:00`,
    `Length: ${Math.round(kilometres)} km`,
    `Climbing: ${Math.round(ride.ascent)} m, ${hilliness(ride.ascent / kilometres)}`,
    `Mostly: ${SCENERY[ride.mainKind]}`,
    `Unpaved: ${Math.round(ride.unpavedShare * 100)}%`,
    `Stop: ${ride.stopName === null ? 'none' : `${STOPS[ride.wishes.stop]}, ${ride.stopName}`}`,
    `Taken: ${taken.length === 0 ? 'none' : taken.join(', ')}`,
  ].join('\n');
};

const Answer = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullish() }) })).min(1),
});

/** One line that fits a tile and has more letters than anything else. */
const TITLE = /^(?=.{4,40}$)\p{L}[\p{L}\p{M}\p{N} '’&.-]*$/u;

const toTitle = (answer: string): string => {
  const title = answer.trim().replaceAll(/^["“*]+|["”*.]+$/gu, '');
  if (!TITLE.test(title)) {
    throw new UpstreamError(SERVICE, null, `not a title: ${JSON.stringify(answer)}`);
  }
  return title;
};

export const createTitleWriter = (base: string, { model, token }: TitleAccess, fetch: Fetch): TitleWriter => {
  const client = createClient({ fetch, parallel: 8, service: SERVICE, timeout: PATIENCE });
  return async (ride, taken) => {
    const { choices } = await client.call(
      new URL('/v1/chat/completions', base),
      {
        body: JSON.stringify({
          // Far more than a title takes, for models that think first.
          max_tokens: 1000,
          messages: [
            { content: INSTRUCTIONS, role: 'system' },
            { content: describeRide(ride, taken), role: 'user' },
          ],
          model,
        }),
        headers: { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' },
        method: 'POST',
      },
      Answer,
    );
    return toTitle(choices[0]?.message.content ?? '');
  };
};
