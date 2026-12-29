import process from 'node:process';
import { createInterface } from 'node:readline';

import { connect } from '@odo/db';

import { readStop } from './read.ts';
import type { StopRow } from './read.ts';
import { replaceStops } from './replace.ts';

const url = process.env['DATABASE_URL'];
if (url === undefined) {
  throw new Error('Set DATABASE_URL to the database that should know the stops.');
}

const stops = async function* stops(): AsyncGenerator<StopRow> {
  for await (const line of createInterface({ input: process.stdin })) {
    const stop = readStop(line);
    if (stop !== null) {
      yield stop;
    }
  }
};

const { added, removed, total } = await replaceStops(connect(url), stops());
process.stdout.write(`${total} stops: ${added} added, ${removed} removed.\n`);
