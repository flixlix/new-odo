import type { Rider } from '@odo/contract';
import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from '@tanstack/react-router';
import { z } from 'zod';

import { ApiFailureError } from './lib/api.ts';
import { wasHere } from './lib/known.ts';
import { queryClient, riderQuery } from './lib/queries.ts';
import { ComputerScreen } from './screens/computer.tsx';
import { Home } from './screens/home.tsx';
import { Broken, Lost } from './screens/lost.tsx';
import { Onboarding } from './screens/onboarding.tsx';
import { ProfileScreen } from './screens/profile.tsx';
import { RideScreen } from './screens/ride.tsx';
import { RouteScreen } from './screens/route.tsx';
import { SignIn, Welcome } from './screens/welcome.tsx';
import { You } from './screens/you.tsx';

const signedInRider = async (): Promise<Rider> => {
  try {
    return await queryClient.query({ ...riderQuery, staleTime: 'static' });
  } catch (error) {
    if (error instanceof ApiFailureError && error.code === 'unauthorized') {
      throw redirect({ to: wasHere() ? '/sign-in' : '/welcome' });
    }
    throw error;
  }
};

const requireOnboarded = async (): Promise<void> => {
  const rider = await signedInRider();
  if (!rider.onboarded) {
    throw redirect({ to: '/onboarding' });
  }
};

// Zod's `catch` is a fallback value, not a promise.
// oxlint-disable-next-line promise/prefer-await-to-then, unicorn/prefer-top-level-await
const View = z.object({ view: z.enum(['details', 'preview']).catch('details').default('details') });

const root = createRootRoute({ errorComponent: Broken, notFoundComponent: () => <Lost /> });
const home = createRoute({
  beforeLoad: requireOnboarded,
  component: Home,
  getParentRoute: () => root,
  path: '/',
});
/** Whoever is signed in already has nothing to do on the first page. */
const requireStranger = async (): Promise<void> => {
  // Another page has just found out that nobody is signed in, and sent them here for that.
  if (queryClient.getQueryState(riderQuery.queryKey)?.status === 'error') {
    return;
  }
  const rider = await queryClient.query({ ...riderQuery, staleTime: 'static' }).catch(() => null);
  if (rider !== null) {
    throw redirect({ to: '/' });
  }
};

const welcome = createRoute({
  beforeLoad: requireStranger,
  component: Welcome,
  getParentRoute: () => root,
  path: '/welcome',
});
/** An address of its own, because password managers look at a form once for each address. */
const signIn = createRoute({
  beforeLoad: requireStranger,
  component: SignIn,
  getParentRoute: () => root,
  path: '/sign-in',
});
const onboarding = createRoute({
  beforeLoad: signedInRider,
  component: Onboarding,
  getParentRoute: () => root,
  path: '/onboarding',
});
const you = createRoute({
  beforeLoad: requireOnboarded,
  component: You,
  getParentRoute: () => root,
  path: '/you',
});

/** Where Ride with GPS sends riders back to. */
const computer = createRoute({
  beforeLoad: requireOnboarded,
  component: ComputerScreen,
  getParentRoute: () => root,
  path: '/computer',
});

const profile = createRoute({
  beforeLoad: requireOnboarded,
  component: () => {
    const { id } = profile.useParams();
    return <ProfileScreen key={id} id={id} />;
  },
  getParentRoute: () => root,
  path: '/profile/$id',
});

const route = createRoute({
  beforeLoad: requireOnboarded,
  component: () => {
    const { id } = route.useParams();
    const { view } = route.useSearch();
    return <RouteScreen key={id} source={{ id, kind: 'own' }} view={view} />;
  },
  getParentRoute: () => root,
  path: '/route/$id',
  validateSearch: View,
});

/** Loaded only by those who draw, because it brings a lot along. */
const Planner = lazyRouteComponent(async () => import('./planner/planner.tsx'), 'Planner');

const draw = createRoute({
  beforeLoad: requireOnboarded,
  component: () => <Planner id={null} />,
  getParentRoute: () => root,
  path: '/draw',
});
const redraw = createRoute({
  beforeLoad: requireOnboarded,
  component: () => {
    const { id } = redraw.useParams();
    return <Planner key={id} id={id} />;
  },
  getParentRoute: () => root,
  path: '/draw/$id',
});

const ride = createRoute({
  beforeLoad: requireOnboarded,
  component: () => {
    const { id } = ride.useParams();
    return <RideScreen id={id} />;
  },
  getParentRoute: () => root,
  path: '/ride/$id',
});

/** A shared ride opens for anyone with the link. */
const shared = createRoute({
  component: () => {
    const { shareId } = shared.useParams();
    const { view } = shared.useSearch();
    return <RouteScreen source={{ id: shareId, kind: 'shared' }} view={view} />;
  },
  getParentRoute: () => root,
  path: '/r/$shareId',
  validateSearch: View,
});

export const router = createRouter({
  defaultPreload: false,
  routeTree: root.addChildren([
    home,
    welcome,
    signIn,
    onboarding,
    you,
    computer,
    profile,
    route,
    draw,
    redraw,
    ride,
    shared,
  ]),
  scrollRestoration: true,
});

declare module '@tanstack/react-router' {
  // Merging into the router's own declaration only works with an interface.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface Register {
    router: typeof router;
  }

  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface HistoryState {
    /** What was typed on the sign-up page, for the sign-in page, and the other way round. */
    readonly email?: string;
  }
}
