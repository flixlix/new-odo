import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

import { connect } from '@odo/db';
import type { Database } from '@odo/db';
import { getVercelOidcToken } from '@vercel/oidc';
import type { Hono } from 'hono';
import { z } from 'zod';

import { createApp } from './app.ts';
import { createAuth } from './auth.ts';
import type { Dependencies } from './context.ts';
import { PUBLIC_SERVICES, createServices } from './services.ts';
import type { TitleAccess } from './upstream/ai-gateway.ts';
import type { RideWithGpsAccess } from './upstream/ride-with-gps.ts';

const optional = z
  .string()
  .optional()
  .transform((value) => (value === undefined || value === '' ? null : value));

const Environment = z.object({
  AI_GATEWAY_API_KEY: optional,
  AI_GATEWAY_URL: z.url().default(PUBLIC_SERVICES.aiGateway),
  BETTER_AUTH_SECRET: optional,
  BETTER_AUTH_URL: optional,
  BROUTER_URL: z.url().default(PUBLIC_SERVICES.brouter),
  DATABASE_URL: optional,
  HOUSES_URL: z.url().default(PUBLIC_SERVICES.houses),
  LOCAL_DATA: optional,
  OPEN_METEO_URL: z.url().default(PUBLIC_SERVICES.openMeteo),
  OVERPASS_URL: z.url().default(PUBLIC_SERVICES.overpass),
  PHOTON_URL: z.url().default(PUBLIC_SERVICES.photon),
  RIDE_WITH_GPS_CLIENT_ID: optional,
  RIDE_WITH_GPS_CLIENT_SECRET: optional,
  RIDE_WITH_GPS_URL: z.url().default(PUBLIC_SERVICES.rideWithGps),
  TERRAIN_URL: z.url().default(PUBLIC_SERVICES.terrain),
  /** Cheap, quick, and one of the models that Vercel's free credit covers. */
  TITLE_MODEL: z.string().min(1).default('google/gemini-2.5-flash-lite'),
  TREES_URL: z.url().default(PUBLIC_SERVICES.trees),
  WIKIMEDIA_URL: z.url().default(PUBLIC_SERVICES.wikimedia),
});
type Environment = z.infer<typeof Environment>;

/** A laptop keeps its own secret next to its own database, so nothing has to be set up to run odo. */
const localSecret = async (directory: string): Promise<string> => {
  const file = path.join(directory, 'auth-secret');
  try {
    return await readFile(file, 'utf8');
  } catch {
    const secret = randomBytes(32).toString('base64url');
    await mkdir(directory, { recursive: true });
    await writeFile(file, secret, { mode: 0o600 });
    return secret;
  }
};

const now = (): number => Date.now();

const storage = async (environment: Environment): Promise<{ database: Database; secret: string }> => {
  if (environment.DATABASE_URL !== null) {
    if (environment.BETTER_AUTH_SECRET === null) {
      throw new Error('Set BETTER_AUTH_SECRET when DATABASE_URL is set.');
    }
    return { database: connect(environment.DATABASE_URL), secret: environment.BETTER_AUTH_SECRET };
  }
  if (process.env['VERCEL'] !== undefined) {
    throw new Error('Set DATABASE_URL and BETTER_AUTH_SECRET in the Vercel project.');
  }
  const directory = environment.LOCAL_DATA ?? path.resolve(import.meta.dirname, '../.data');
  const secret = await localSecret(directory);
  const { connectLocal } = await import('@odo/db/local');
  return { database: await connectLocal(path.join(directory, 'postgres')), secret };
};

/** Only a pair is of any use. */
const rideWithGpsAccess = ({
  RIDE_WITH_GPS_CLIENT_ID: clientId,
  RIDE_WITH_GPS_CLIENT_SECRET: clientSecret,
}: Environment): RideWithGpsAccess | null =>
  clientId === null || clientSecret === null ? null : { clientId, clientSecret };

/** On Vercel a deployment proves who it is, so only other places need a key. */
const titleAccess = ({ AI_GATEWAY_API_KEY: key, TITLE_MODEL: model }: Environment): TitleAccess | null => {
  if (key !== null) {
    return { model, token: async () => key };
  }
  return process.env['VERCEL'] === undefined ? null : { model, token: async () => getVercelOidcToken() };
};

export const appFromEnvironment = async (later: Dependencies['later']): Promise<Hono> => {
  const environment = Environment.parse(process.env);
  const { database, secret } = await storage(environment);
  return createApp({
    auth: createAuth(database, {
      behindProxy: process.env['VERCEL'] !== undefined,
      baseUrl: environment.BETTER_AUTH_URL,
      limitAttempts: environment.DATABASE_URL !== null,
      secret,
    }),
    database,
    later,
    now,
    secret,
    services: createServices(
      {
        aiGateway: environment.AI_GATEWAY_URL,
        brouter: environment.BROUTER_URL,
        houses: environment.HOUSES_URL,
        openMeteo: environment.OPEN_METEO_URL,
        overpass: environment.OVERPASS_URL,
        photon: environment.PHOTON_URL,
        rideWithGps: environment.RIDE_WITH_GPS_URL,
        terrain: environment.TERRAIN_URL,
        trees: environment.TREES_URL,
        wikimedia: environment.WIKIMEDIA_URL,
      },
      { rideWithGps: rideWithGpsAccess(environment), titles: titleAccess(environment) },
      fetch,
      now,
    ),
  });
};
