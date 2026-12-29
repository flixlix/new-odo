import process from 'node:process';

import type { BikeComputer, ComputerConnection, ComputerUpdate, Delivery } from '@odo/contract';
import { computer, delivery } from '@odo/db';
import { toTcx } from '@odo/engine';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { eq, sql } from 'drizzle-orm';

import type { Dependencies } from './context.ts';
import { orElse } from './or-else.ts';
import { RequestError } from './request-error.ts';
import type { StoredRoute } from './route-store.ts';
import { UpstreamError } from './upstream/http.ts';
import type { RideWithGps } from './upstream/ride-with-gps.ts';

/** Milliseconds after which a ride that is still on its way got lost, such as when a server was shut down. */
const LOST = 2 * 60_000;

/** Brings rides to the bike computers of riders, by way of Ride with GPS. */
export type Computers = {
  readonly find: (userId: string) => Promise<BikeComputer>;
  readonly connect: (userId: string, connection: ComputerConnection) => Promise<BikeComputer>;
  readonly update: (userId: string, update: ComputerUpdate) => Promise<BikeComputer>;
  readonly disconnect: (userId: string) => Promise<BikeComputer>;
  readonly deliveryOf: (routeId: string) => Promise<Delivery>;
  /** Puts a ride on its way and does not wait for it to arrive. */
  readonly send: (userId: string, stored: StoredRoute) => Promise<Delivery>;
  /** The same for a ride that was just saved, if the rider wants that. Never fails. */
  readonly sendSaved: (userId: string, stored: StoredRoute) => Promise<void>;
};

const isStatus = (error: unknown, status: number): boolean =>
  error instanceof UpstreamError && error.status === status;

type Row = typeof computer.$inferSelect;
type Deliveries = Pick<Computers, 'deliveryOf'> & {
  readonly start: (to: RideWithGps, row: Row, stored: StoredRoute) => Promise<Delivery>;
};

/** Uploads the ride unless it is there already, and pins it. */
const deliver = async (
  { pin, upload }: RideWithGps,
  token: string,
  { route }: StoredRoute,
  known: number | null,
): Promise<number> => {
  if (known !== null) {
    try {
      await pin(token, known);
      return known;
    } catch (error) {
      // Somebody deleted it there, or it belongs to an account that was connected before.
      if (!isStatus(error, 404) && !isStatus(error, 403)) {
        throw error;
      }
    }
  }
  const id = await upload(token, route.name, toTcx(route));
  await pin(token, id);
  return id;
};

const createDeliveries = ({ database, later, now, secret, services }: Dependencies): Deliveries => {
  const deliveryOf = async (routeId: string): Promise<Delivery> => {
    if (services.rideWithGps === null) {
      return { state: 'none' };
    }
    const [row] = await database.select().from(delivery).where(eq(delivery.routeId, routeId));
    if (row === undefined) {
      return { state: 'none' };
    }
    const lost = row.state === 'sending' && now() - row.updatedAt.getTime() > LOST;
    return { state: lost ? 'failed' : row.state };
  };

  const bring = async (
    to: RideWithGps,
    { token, userId }: Row,
    stored: StoredRoute,
    known: number | null,
  ): Promise<void> => {
    const mine = eq(delivery.routeId, stored.route.id);
    try {
      const opened = await symmetricDecrypt({ data: token, key: secret });
      const remoteId = await deliver(to, opened, stored, known);
      await database
        .update(delivery)
        .set({ remoteId, state: 'sent', updatedAt: new Date(now()) })
        .where(mine);
    } catch (error) {
      process.stderr.write(`Sending a ride: ${String(error)}\n`);
      await database
        .update(delivery)
        .set({ state: 'failed', updatedAt: new Date(now()) })
        .where(mine);
      if (isStatus(error, 401)) {
        // The rider took the permission back over there, so odo asks for it again.
        await database.delete(computer).where(eq(computer.userId, userId));
      }
    }
  };

  const start = async (to: RideWithGps, row: Row, stored: StoredRoute): Promise<Delivery> => {
    const updatedAt = new Date(now());
    // Only one of two requests at the same time gets the row, so that a ride never arrives twice.
    const [claimed] = await database
      .insert(delivery)
      .values({ routeId: stored.route.id, state: 'sending', updatedAt })
      .onConflictDoUpdate({
        set: { state: 'sending', updatedAt },
        setWhere: sql`${delivery.state} <> 'sending' or ${delivery.updatedAt} < ${new Date(now() - LOST)}`,
        target: delivery.routeId,
      })
      .returning();
    if (claimed !== undefined) {
      later(bring(to, row, stored, claimed.remoteId));
    }
    return { state: 'sending' };
  };

  return { deliveryOf, start };
};

export const createComputers = (dependencies: Dependencies): Computers => {
  const { database, secret, services } = dependencies;
  const service = services.rideWithGps;
  const { deliveryOf, start } = createDeliveries(dependencies);

  const rowOf = async (userId: string): Promise<Row | null> => {
    const [row] = await database.select().from(computer).where(eq(computer.userId, userId));
    return row ?? null;
  };

  const find = async (userId: string): Promise<BikeComputer> => {
    // Without access to the service there is nothing to look up.
    const row = service === null ? null : await rowOf(userId);
    return {
      automatic: row?.automatic ?? true,
      connectUrl: service?.connectUrl ?? null,
      connected: row !== null,
    };
  };

  const requireService = (): RideWithGps => {
    if (service === null) {
      throw new RequestError('not_found', 'odo cannot reach bike computers yet.');
    }
    return service;
  };

  return {
    connect: async (userId, { code, redirectUri }) => {
      const to = requireService();
      let token = '';
      try {
        token = await to.connect(code, redirectUri);
      } catch (error) {
        throw new RequestError('upstream', 'Ride with GPS did not let odo in. Try to connect again.', {
          cause: error,
        });
      }
      const sealed = await symmetricEncrypt({ data: token, key: secret });
      await database
        .insert(computer)
        .values({ token: sealed, userId })
        .onConflictDoUpdate({ set: { token: sealed }, target: computer.userId });
      return find(userId);
    },
    deliveryOf,
    disconnect: async (userId) => {
      const row = service === null ? null : await rowOf(userId);
      if (service !== null && row !== null) {
        await database.delete(computer).where(eq(computer.userId, userId));
        // Whoever wants to leave can, even while the service is down.
        await orElse(
          (async () => service.disconnect(await symmetricDecrypt({ data: row.token, key: secret })))(),
          null,
        );
      }
      return find(userId);
    },
    find,
    send: async (userId, stored) => {
      const to = requireService();
      const row = await rowOf(userId);
      if (row === null) {
        throw new RequestError('invalid', 'Connect your bike computer first.');
      }
      return start(to, row, stored);
    },
    sendSaved: async (userId, stored) => {
      if (service !== null) {
        await orElse(
          (async () => {
            const row = await rowOf(userId);
            if (row?.automatic === true) {
              await start(service, row, stored);
            }
          })(),
          null,
        );
      }
    },
    update: async (userId, update) => {
      requireService();
      await database.update(computer).set(update).where(eq(computer.userId, userId));
      return find(userId);
    },
  };
};
