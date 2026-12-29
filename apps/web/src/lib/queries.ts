import { Conditions, Photo, RideLight, Rider, Route, RouteProfile, RouteSummary } from '@odo/contract';
import type {
  DrawnInput,
  GenerateInput,
  LatLon,
  RouteProfileInput,
  RouteUpdate,
  SearchStep,
} from '@odo/contract';
import {
  QueryClient,
  queryOptions,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { z } from 'zod';

import { ApiFailureError, request, searchRide } from './api.ts';
import { toOffsetTime } from './format.ts';
import { rememberVisit } from './known.ts';
import { searchPlaces } from './places.ts';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        count < 2 &&
        !(error instanceof ApiFailureError && ['no_route', 'not_found', 'unauthorized'].includes(error.code)),
      staleTime: 5 * 60_000,
    },
  },
});

/** A route opened by its owner, or by anyone through a shared link. */
export type RouteSource = { readonly kind: 'own' | 'shared'; readonly id: string };

const pathOf = ({ kind, id }: RouteSource): string => (kind === 'own' ? `/routes/${id}` : `/shared/${id}`);

export const gpxHref = (source: RouteSource): string => `/api${pathOf(source)}/gpx`;

export const riderQuery = queryOptions({
  queryFn: async () => {
    const rider = await request('GET', '/rider', Rider);
    rememberVisit();
    return rider;
  },
  queryKey: ['rider'],
});

export const profilesQuery = queryOptions({
  queryFn: async () => request('GET', '/profiles', z.array(RouteProfile)),
  queryKey: ['profiles'],
});

export const savedQuery = queryOptions({
  queryFn: async () => request('GET', '/routes', z.array(RouteSummary)),
  queryKey: ['saved'],
});

// Query options keep their full type only when it is inferred.
/* oxlint-disable typescript/explicit-function-return-type, typescript/explicit-module-boundary-types */

export const routeQuery = (source: RouteSource) =>
  queryOptions({
    queryFn: async () => request('GET', pathOf(source), Route),
    queryKey: ['route', source.kind, source.id],
  });

export const conditionsQuery = (source: RouteSource, startTime: string) =>
  queryOptions({
    queryFn: async () =>
      request(
        'GET',
        `${pathOf(source)}/conditions?${new URLSearchParams({ startTime }).toString()}`,
        Conditions,
      ),
    queryKey: ['conditions', source.kind, source.id, startTime],
    staleTime: 15 * 60_000,
  });

/** `null` where the heights of trees are not known. */
export const lightQuery = (source: RouteSource, startTime: string) =>
  queryOptions({
    queryFn: async () =>
      request(
        'GET',
        `${pathOf(source)}/light?${new URLSearchParams({ startTime }).toString()}`,
        RideLight.nullable(),
      ),
    queryKey: ['light', source.kind, source.id, startTime],
    staleTime: 60 * 60_000,
  });

export const photosQuery = (source: RouteSource) =>
  queryOptions({
    queryFn: async () => request('GET', `${pathOf(source)}/photos`, z.array(Photo)),
    queryKey: ['photos', source.kind, source.id],
  });

/** What odo did so far to find a ride. `subject` tells one search from another. */
const searchQuery = (subject: string) =>
  queryOptions<SearchStep[]>({
    queryFn: skipToken,
    queryKey: ['search', subject],
    staleTime: Number.POSITIVE_INFINITY,
  });

/** Finds a ride while `useSearch` shows the way there. */
const searchFor = async (
  subject: string,
  path: string,
  input: unknown,
  signal?: AbortSignal,
): Promise<Route> => {
  const { queryKey } = searchQuery(subject);
  queryClient.setQueryData<SearchStep[]>(queryKey, []);
  return searchRide(
    path,
    input,
    (step) => {
      queryClient.setQueryData<SearchStep[]>(queryKey, (steps = []) => [...steps, step]);
    },
    signal,
  );
};

const suggestionFor = async (profileId: string, start: LatLon | null, refresh: boolean): Promise<Route> =>
  searchFor(profileId, `/profiles/${profileId}/suggestion`, {
    refresh,
    start,
    startTime: toOffsetTime(new Date()),
  });

export const suggestionQuery = (profileId: string, start: LatLon | null) =>
  queryOptions({
    enabled: start !== null,
    queryFn: async () => {
      const route = await suggestionFor(profileId, start, false);
      queryClient.setQueryData(routeQuery({ id: route.id, kind: 'own' }).queryKey, route);
      return route;
    },
    queryKey: ['suggestion', profileId, start?.lat.toFixed(2), start?.lon.toFixed(2)],
    staleTime: 60 * 60_000,
  });

export const placesQuery = (text: string, near: LatLon | null) =>
  queryOptions({
    enabled: text.trim().length > 2,
    queryFn: async ({ signal }) => searchPlaces(text.trim(), near, signal),
    queryKey: ['places', text.trim()],
  });

/* oxlint-enable typescript/explicit-function-return-type, typescript/explicit-module-boundary-types */

const NOTHING_YET: readonly SearchStep[] = [];

/** The steps of the latest search for a profile, or for a custom ride. */
export const useSearch = (subject: string): readonly SearchStep[] =>
  useQuery(searchQuery(subject)).data ?? NOTHING_YET;

export const rememberRoute = (client: QueryClient, route: Route): void => {
  client.setQueryData(routeQuery({ id: route.id, kind: 'own' }).queryKey, route);
};

export const useRefreshSuggestion = (
  profileId: string,
  start: LatLon | null,
): UseMutationResult<Route, Error, void> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => suggestionFor(profileId, start, true),
    mutationKey: ['refresh', profileId],
    onSuccess: (route) => {
      rememberRoute(client, route);
      client.setQueryData(suggestionQuery(profileId, start).queryKey, route);
    },
  });
};

export const useUpdateRoute = (id: string): UseMutationResult<Route, Error, RouteUpdate> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (update) => request('PATCH', `/routes/${id}`, Route, update),
    onMutate: (update) => {
      const key = routeQuery({ id, kind: 'own' }).queryKey;
      const route = client.getQueryData(key);
      if (route !== undefined) {
        client.setQueryData(key, {
          ...route,
          name: update.name ?? route.name,
          saved: update.saved ?? route.saved,
          startTime: update.startTime ?? route.startTime,
        });
      }
    },
    onSettled: async () => {
      await client.invalidateQueries({ queryKey: ['saved'] });
    },
    onSuccess: async (route) => {
      rememberRoute(client, route);
      // Saving can put the ride on its way to the bike computer.
      await client.invalidateQueries({ queryKey: ['delivery', id] });
    },
  });
};

/** The subject of a search that belongs to no profile. */
export const CUSTOM = 'custom';

type Generate = { readonly input: GenerateInput; readonly signal: AbortSignal };

export const useGenerate = (): UseMutationResult<Route, Error, Generate> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ input, signal }) => searchFor(CUSTOM, '/routes', input, signal),
    onSuccess: (route) => {
      rememberRoute(client, route);
    },
  });
};

/** Keeps a route that was drawn in the editor. */
export const useSaveDrawn = (): UseMutationResult<Route, Error, DrawnInput> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input) => request('POST', '/drawn', Route, input),
    onSuccess: async (route) => {
      rememberRoute(client, route);
      client.removeQueries({ queryKey: ['conditions', 'own', route.id] });
      await client.invalidateQueries({ queryKey: ['saved'] });
    },
  });
};

type SaveProfile = { readonly id: string | null; readonly input: RouteProfileInput };

export const useSaveProfile = (): UseMutationResult<RouteProfile, Error, SaveProfile> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }) =>
      id === null
        ? request('POST', '/profiles', RouteProfile, input)
        : request('PUT', `/profiles/${id}`, RouteProfile, input),
    onSuccess: async ({ id }) => {
      client.removeQueries({ queryKey: ['suggestion', id] });
      await client.invalidateQueries({ queryKey: ['profiles'] });
    },
  });
};

export const useDeleteProfile = (): UseMutationResult<null, Error, string> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id) => request('DELETE', `/profiles/${id}`, z.null()),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['profiles'] });
    },
  });
};
