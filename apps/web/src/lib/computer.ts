import { BikeComputer, Delivery } from '@odo/contract';
import type { ComputerUpdate } from '@odo/contract';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';

import { request } from './api.ts';

export const computerQuery = queryOptions({
  queryFn: async () => request('GET', '/computer', BikeComputer),
  queryKey: ['computer'],
});

/** Remembers, in this tab only, that the rider asked to connect. Nobody else can finish that with a link. */
const PENDING = 'odo-computer';
const BACK = '/computer';

const redirectUri = (): string => new URL(BACK, globalThis.location.origin).href;

/** Leaves for Ride with GPS, which asks the rider and sends them back. */
export const startConnecting = (connectUrl: string): void => {
  const state = crypto.randomUUID();
  globalThis.sessionStorage.setItem(PENDING, state);
  const url = new URL(connectUrl);
  url.searchParams.set('redirect_uri', redirectUri());
  url.searchParams.set('state', state);
  globalThis.location.assign(url.href);
};

const finishConnecting = async (): Promise<BikeComputer> => {
  const answer = new URLSearchParams(globalThis.location.search);
  const asked = globalThis.sessionStorage.getItem(PENDING);
  const code = answer.get('code');
  globalThis.sessionStorage.removeItem(PENDING);
  if (code === null) {
    throw new Error('Ride with GPS did not give odo access.');
  }
  if (asked === null || answer.get('state') !== asked) {
    throw new Error('This link does not belong to a connection you started here.');
  }
  return request('PUT', '/computer', BikeComputer, { code, redirectUri: redirectUri() });
};

export const useFinishConnecting = (): UseMutationResult<BikeComputer, Error, void> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: finishConnecting,
    onSuccess: (computer) => {
      client.setQueryData(computerQuery.queryKey, computer);
    },
  });
};

export const useUpdateComputer = (): UseMutationResult<BikeComputer, Error, ComputerUpdate> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (update) => request('PATCH', '/computer', BikeComputer, update),
    onSuccess: (computer) => {
      client.setQueryData(computerQuery.queryKey, computer);
    },
  });
};

export const useDisconnect = (): UseMutationResult<BikeComputer, Error, void> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => request('DELETE', '/computer', BikeComputer),
    onSuccess: (computer) => {
      client.setQueryData(computerQuery.queryKey, computer);
    },
  });
};

/** Milliseconds between two looks at a ride on its way. */
const LOOK = 2000;

type RideDelivery = {
  /** Whether rides reach the bike computer without a file. */
  readonly connected: boolean;
  readonly state: Delivery['state'];
  readonly error: Error | null;
  readonly send: () => void;
};

export const useDelivery = (id: string, own: boolean): RideDelivery => {
  const client = useQueryClient();
  const { data: computer } = useQuery({ ...computerQuery, enabled: own });
  const connected = computer?.connected === true;
  const queryKey = ['delivery', id];
  const { data } = useQuery({
    enabled: own && connected,
    queryFn: async () => request('GET', `/routes/${id}/delivery`, Delivery),
    queryKey,
    refetchInterval: ({ state }) => (state.data?.state === 'sending' ? LOOK : false),
  });
  const { error, mutate } = useMutation({
    mutationFn: async () => request('POST', `/routes/${id}/delivery`, Delivery),
    onSuccess: (delivery) => {
      client.setQueryData(queryKey, delivery);
    },
  });
  return {
    connected,
    error,
    send: () => {
      mutate();
    },
    state: data?.state ?? 'none',
  };
};
