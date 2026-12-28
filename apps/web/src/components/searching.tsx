import type { RideWishes } from '@odo/contract';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';

import { formatDuration } from '#web/lib/format.ts';

const LOOP =
  'M20 60C8 44 16 22 36 20C50 18 54 30 66 24C80 16 100 20 102 38C104 52 90 54 88 64C86 78 64 82 48 76C36 72 28 72 20 60Z';

/** Long enough to read, short enough to show that something is going on. */
const PHRASE_TIME = 2400;

const STOPS: Readonly<Record<Exclude<RideWishes['stop'], 'none'>, string>> = {
  cafe: 'Looking for a good café',
  swim: 'Looking for a place to swim',
  viewpoint: 'Looking for a view',
  water: 'Looking for drinking water',
};

const HILLS: Readonly<Record<RideWishes['elevation'], string>> = {
  flat: 'Going around the hills',
  hilly: 'Adding some hills',
  max: 'Picking the big climbs',
  rolling: 'Mixing in a few bumps',
};

/** What odo weighs while it searches, from the wishes of this very ride. */
const phrasesFor = (wishes: RideWishes): string[] => [
  'Trying a few loops',
  ...(wishes.stop === 'none' ? [] : [STOPS[wishes.stop]]),
  HILLS[wishes.elevation],
  ...(wishes.quiet ? ['Avoiding busy roads'] : []),
  wishes.length.by === 'duration'
    ? `Fitting it into ${formatDuration(wishes.length.minutes * 60)}`
    : `Making it ${wishes.length.km} km`,
];

/** A little ride around a loop, for as long as odo searches for the real one. */
export const Searching = ({
  wishes,
  color,
}: {
  readonly wishes: RideWishes;
  readonly color: string;
}): JSX.Element => {
  const phrases = phrasesFor(wishes);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => {
      setTurn((before) => before + 1);
    }, PHRASE_TIME);
    return () => {
      clearInterval(timer);
    };
  }, []);
  const phrase = phrases[turn % phrases.length];
  return (
    <output
      aria-label="Looking for a ride"
      className="flex min-h-32 w-full flex-1 flex-col items-center justify-center gap-2 pb-3"
    >
      <svg viewBox="4 10 106 78" className="h-22" fill="none" strokeLinecap="round" aria-hidden>
        <path d={LOOP} stroke="#e4e9e5" strokeWidth="5" />
        <path d={LOOP} pathLength={100} className="loop-trail" stroke={color} strokeWidth="5" />
        <circle cx="20" cy="60" r="5.5" fill="#16201c" stroke="white" strokeWidth="2.5" />
        <path d={LOOP} pathLength={100} className="loop-rider" stroke="white" strokeWidth="15" />
        <path d={LOOP} pathLength={100} className="loop-rider" stroke={color} strokeWidth="10" />
      </svg>
      <p key={turn} className="phrase text-[0.9375rem] text-muted" aria-hidden>
        {phrase}
      </p>
    </output>
  );
};
