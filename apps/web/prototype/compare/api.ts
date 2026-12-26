import chill from '../data/chill.json';
import fast from '../data/fast.json';
import swim from '../data/swim.json';

export const rides = [swim, chill, fast];
const { lat, lon } = swim.route.start;
const rider = {
  averageSpeed: null, avoid: [], bike: 'gravel',
  calibration: { capacity: 1, rides: 0, speed: 1, trafficTolerance: 0, unpavedTaste: 0 },
  email: 'rider@example.com', home: { label: 'Stockach', lat, lon }, id: 'rider', level: 'intermediate',
  name: 'Rider', onboarded: true, priorities: [], usualMinutes: 120,
};
const profiles = rides.map(({ route: r }, position) => ({
  color: r.color, id: r.profileId, moment: null, name: r.profileName, position, wishes: r.wishes,
}));
const json = (body: unknown, status = 200): Response => Response.json(body, { status });

/** Answers the app from the recording. Nothing leaves the page. */
const answer = (path: string, method: string, body: unknown): Response => {
  if (path === '/api/rider') return json(rider);
  if (path === '/api/profiles') return json(profiles);
  if (path === '/api/routes' && method === 'GET') return json([]);
  const ride = rides.find(({ route }) => path.includes(route.id) || path.includes(route.profileId));
  if (ride) {
    if (path.endsWith('/conditions')) return json(ride.conditions);
    if (path.endsWith('/photos')) return json([]);
    if (method === 'PATCH') Object.assign(ride.route, body);
    return json(ride.route);
  }
  return json({ error: { code: 'not_found', message: 'This part is not in the preview.' } }, 404);
};

const real = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith('/api/')) return real(input, init);
  return answer(url.split('?')[0]!, init?.method ?? 'GET', typeof init?.body === 'string' ? JSON.parse(init.body) : null);
};
