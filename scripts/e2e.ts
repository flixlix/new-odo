import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';

import { chromium, devices } from 'playwright';
import type { BrowserContextOptions, Page } from 'playwright';

/**
 * Rides through the whole web app in a real browser, against the real API and
 * a real (local) Postgres. Only the map, routing and weather services are
 * stand-ins. Pass --live to use the public ones instead.
 */

const CHROMIUM = process.env['CHROMIUM_PATH'];
const LIVE = process.argv.includes('--live');
const ROOT = path.resolve(import.meta.dirname, '..');
const SHOTS = path.join(ROOT, 'e2e-screenshots');
const WEB = 'http://localhost:5173';
const API = 'http://localhost:8787';
const FAKE = 'http://localhost:8788';
/** What the browser asks by itself, without the API in between. */
const BROWSER_SERVICES = [
  'https://photon.komoot.io',
  'https://valhalla1.openstreetmap.de',
  'https://api.open-meteo.com',
  'https://tiles.openfreemap.org',
];
const PASSWORD = 'a-long-test-password';
const STOCKACH = { latitude: 47.8528, longitude: 9.0116 };

const start = (
  command: string,
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): ChildProcess => {
  const child = spawn(command, args, {
    cwd: path.join(ROOT, cwd),
    detached: true,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  return child;
};

const stop = ({ exitCode, pid }: ChildProcess): void => {
  if (pid !== undefined && exitCode === null) {
    process.kill(-pid);
  }
};

const isUp = async (url: string): Promise<boolean> => {
  try {
    const response = await fetch(url);
    return response.status < 500;
  } catch {
    return false;
  }
};

const waitFor = async (url: string, attempts = 60): Promise<void> => {
  if (await isUp(url)) {
    return;
  }
  assert.ok(attempts > 0, `${url} did not start`);
  await wait(500);
  await waitFor(url, attempts - 1);
};

const shoot = async (page: Page, name: string): Promise<void> => {
  await wait(900);
  const device = (page.viewportSize()?.width ?? 0) > 1000 ? 'desk' : 'phone';
  await page.screenshot({ path: path.join(SHOTS, `${device}-${name}.png`) });
  process.stdout.write(`  ${device}: ${name}\n`);
};

const signUp = async (page: Page, email: string): Promise<void> => {
  await page.goto(WEB);
  await page.waitForURL('**/welcome');
  await shoot(page, 'welcome');
  await page.getByLabel('Name').fill('Test Rider');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/onboarding');
};

/** Fills a field without any of the events that typing causes, as some password managers do. */
const fillSilently = async (page: Page, label: string, value: string): Promise<void> => {
  await page.getByLabel(label).evaluate((element, text) => {
    if (element instanceof HTMLInputElement) {
      element.value = text;
    }
  }, value);
};

/** Signs out and in again with a password manager that goes by what the fields say they are. */
const signInAgain = async (page: Page, email: string): Promise<void> => {
  await page.goto(`${WEB}/you`);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL('**/sign-in');
  await page.getByRole('button', { name: 'I am new here' }).click();
  await page.waitForURL('**/welcome');
  await page.locator('input[autocomplete="new-password"]').waitFor();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'I already have an account' }).click();
  await page.waitForURL('**/sign-in');
  await page.locator('input[autocomplete="current-password"]').waitFor();
  assert.equal(await page.getByLabel('Email').inputValue(), email, 'The email comes along');
  // Whoever was here before is asked to sign in, not to sign up.
  await page.goto(WEB);
  await page.waitForURL('**/sign-in');
  await page.locator('form input[autocomplete="username"]').waitFor();
  await shoot(page, 'sign-in');
  await fillSilently(page, 'Email', email);
  await fillSilently(page, 'Password', PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL(`${WEB}/`);
};

const onboard = async (page: Page): Promise<void> => {
  const next = page.getByRole('button', { name: 'Continue' });
  await page.getByText('Regular').click();
  await shoot(page, 'onboarding');
  await next.click();
  await page.getByText('Gravel').click();
  await next.click();
  await page.getByText('Viewpoints').click();
  await next.click();
  await page.getByRole('slider', { name: 'Your average speed' }).fill('24');
  await page.getByText('24 km/h').waitFor();
  await shoot(page, 'onboarding-speed');
  await next.click();
  await page.getByText('Traffic').click();
  await next.click();
  await page.getByRole('searchbox').fill('Stockach');
  await page
    .getByRole('button', { name: /Stockach/u })
    .first()
    .waitFor();
  await page.getByRole('button', { name: 'Use my location' }).click();
  await page.getByText('Home', { exact: true }).waitFor();
  await shoot(page, 'onboarding-summary');
  // Stand-ins answer at once, so hold them back long enough to see what waiting looks like.
  await page.route('**/suggestion', async (route) => {
    await wait(3500);
    await route.continue();
  });
  await page.getByRole('button', { name: 'Find my first rides' }).click();
  await page.waitForURL(`${WEB}/`);
  await page.getByLabel('Looking for a ride').first().waitFor();
  await shoot(page, 'searching');
};

const planRide = async (page: Page): Promise<void> => {
  const first = page.getByRole('article').first();
  await first.getByRole('heading', { level: 2 }).waitFor({ timeout: 90_000 });
  await shoot(page, 'home');
  await first.getByRole('link').click();
  await page.waitForURL('**/route/**');
  await page.getByRole('heading', { name: 'Weather' }).waitFor({ timeout: 60_000 });
  await shoot(page, 'details');

  await page
    .getByRole('button', { name: /^Climb\s*\d/u })
    .first()
    .click();
  await shoot(page, 'details-climb');
  await page.getByRole('button', { name: 'Whole ride' }).click();
  for (const title of ['Surface', 'Roads', 'Wind', 'Shade', 'Weather', 'Prepare']) {
    // One picture after the other, or they would all show the last position.
    // oxlint-disable-next-line no-await-in-loop
    await page.getByRole('heading', { name: title }).evaluate((element) => {
      element.scrollIntoView();
    });
    // oxlint-disable-next-line no-await-in-loop
    await shoot(page, `details-${title.toLowerCase().replaceAll(/\W+/gu, '-')}`);
  }
};

const preview = async (page: Page): Promise<void> => {
  await page.getByRole('link', { name: 'Preview' }).click();
  await shoot(page, 'preview');
  await page.getByRole('button', { name: 'Ride through' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Save this route' }).click();
  await page.getByRole('button', { name: 'Ride this route' }).click();
  await shoot(page, 'ready');
};

const ride = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Start navigation' }).click();
  await page.waitForURL('**/ride/**');
  await page.getByText('to go').waitFor();
  await shoot(page, 'ride');
  // Ending a ride that never began leads back to it, without a question about how it was.
  await page.getByRole('button', { name: 'End' }).click();
  await page.waitForURL('**/route/**');
  await page.getByRole('button', { name: 'Ride this route' }).click();
  await page.getByRole('button', { name: 'Start navigation' }).click();
  await page.getByText('to go').waitFor();
  await page.context().setGeolocation({ latitude: 47.87, longitude: 9.2 });
  await page.getByRole('button', { name: 'Reroute' }).click({ timeout: 30_000 });
  await page.getByText('Find a way back').waitFor({ state: 'detached', timeout: 60_000 });
  await shoot(page, 'ride-rerouted');
  await page.getByRole('button', { name: 'End' }).click();
  await page.getByText('Just right').click();
  await shoot(page, 'feedback');
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.waitForURL(`${WEB}/`);
};

/** Next month, so that it does not matter which day this runs on. */
const pickTime = async (page: Page): Promise<void> => {
  const when = page.getByRole('button', { name: /^When/u });
  await when.click();
  await page.getByRole('button', { name: /next month/iu }).click();
  await page.getByRole('button', { name: / 15th, /u }).click();
  await shoot(page, 'custom-ride-calendar');
  await page.getByRole('radio', { exact: true, name: '09:30' }).click();
  await page.getByRole('radio', { exact: true, name: '09:30' }).waitFor({ state: 'hidden' });
  assert.match((await when.textContent()) ?? '', /15 .*09:30/u, 'The chosen day and time are set');
};

const customRide = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Plan a custom ride' }).click();
  await shoot(page, 'custom-ride');
  await pickTime(page);
  await page.getByText('Hilly').click();
  await page.getByRole('button', { name: 'Find my ride' }).click();
  await page.waitForURL('**/route/**', { timeout: 90_000 });
  await page.getByRole('button', { name: 'Save this route' }).click();
  await page.getByRole('button', { name: 'Ride this route' }).waitFor();
  await page.goto(`${WEB}/you`);
  const saved = page.getByRole('listitem').filter({ hasText: 'km' });
  await saved.first().waitFor();
  assert.ok((await saved.count()) >= 2, 'The saved and the ridden route are both listed');
  await shoot(page, 'you');
};

/** Connects a bike computer, saves a ride and waits until it got there. */
const sendToComputer = async (page: Page): Promise<void> => {
  await page.goto(`${WEB}/you`);
  await page.getByRole('button', { name: 'Connect with Ride with GPS' }).click();
  await page.waitForURL(`${WEB}/you`);
  await page.getByRole('switch', { name: 'Send saved rides' }).scrollIntoViewIfNeeded();
  await shoot(page, 'computer');
  await page.goto(WEB);
  await page.getByRole('article').first().getByRole('link').click();
  await page.waitForURL('**/route/**');
  // This ride was saved before, and only saving sends it.
  await page.getByRole('button', { exact: true, name: 'Saved' }).click();
  await page.getByRole('button', { name: 'Save ride' }).click();
  await page.getByRole('button', { name: 'Sent to bike computer' }).waitFor({ timeout: 30_000 });
  await shoot(page, 'computer-sent');
};

const newProfile = async (page: Page): Promise<void> => {
  await page.getByRole('link', { name: 'Add a profile' }).click();
  await page.getByLabel('Name').fill('After work');
  await shoot(page, 'profile');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await page.waitForURL(`${WEB}/`);
  await page.getByText('After work').waitFor({ state: 'attached' });
};

const openContext = async (
  options: BrowserContextOptions,
  run: (page: Page) => Promise<void>,
): Promise<void> => {
  const browser = await chromium.launch(CHROMIUM === undefined ? {} : { executablePath: CHROMIUM });
  try {
    const context = await browser.newContext({
      ...options,
      geolocation: STOCKACH,
      locale: 'en-GB',
      permissions: ['geolocation'],
      timezoneId: 'Europe/Berlin',
    });
    // CI has no graphics card, and drawing the map there can hold up a click for many seconds.
    context.setDefaultTimeout(LIVE ? 60_000 : 30_000);
    if (!LIVE) {
      for (const service of BROWSER_SERVICES) {
        // oxlint-disable-next-line no-await-in-loop
        await context.route(`${service}/**`, async (route) => {
          const { pathname, search } = new URL(route.request().url());
          await route.fulfill({ response: await route.fetch({ url: `${FAKE}${pathname}${search}` }) });
        });
      }
    }
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') {
        process.stdout.write(`  ! ${message.text()}\n`);
      }
    });
    page.on('pageerror', (error) => problems.push(error.message));
    try {
      await run(page);
    } catch (error) {
      await page.screenshot({ path: path.join(SHOTS, 'failure.png') });
      throw error;
    }
    assert.deepEqual(problems, [], 'The page threw no errors');
  } finally {
    await browser.close();
  }
};

const onPhone = async (page: Page): Promise<void> => {
  const email = `phone-${Date.now()}@example.com`;
  await signUp(page, email);
  await onboard(page);
  await planRide(page);
  await preview(page);
  await ride(page);
  await customRide(page);
  await newProfile(page);
  await signInAgain(page, email);
};

/** The map has to show what a warning is about. */
const showCobblestones = async (page: Page): Promise<void> => {
  await page.getByRole('button', { exact: true, name: 'Climbs' }).click();
  // Not every real ride has cobblestones.
  const cobblestones = page.getByRole('button', { name: /^Cobblestones, /u }).first();
  if (!LIVE || (await cobblestones.isVisible())) {
    await cobblestones.click();
    await page.getByRole('button', { exact: true, name: 'Surface', pressed: true }).waitFor();
    await shoot(page, 'planner-cobblestones');
    await page.getByRole('button', { name: 'Whole ride' }).click();
  }
};

/** Starts tomorrow at noon, because the sun may be down when this runs. */
const startAtNoon = async (page: Page): Promise<void> => {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60_000).toLocaleDateString('sv');
  await page.getByRole('button', { name: /^Starts/u }).click();
  await page.locator(`[data-day="${tomorrow}"] button`).click();
  await page.getByRole('radio', { exact: true, name: '12:00' }).click();
  await page.getByRole('button', { name: 'Set start time' }).click();
  await page.getByRole('button', { name: /^Starts .*12:00/u }).waitFor();
};

const showTopics = async (page: Page): Promise<void> => {
  await startAtNoon(page);
  await page.getByRole('button', { exact: true, name: 'Shade' }).click();
  await page.getByRole('button', { name: /^In the shade/u }).waitFor();
  await shoot(page, 'planner-shade');
  await page.getByRole('button', { exact: true, name: 'Surface' }).click();
  await shoot(page, 'planner-surface');
};

/** Finds out what a button does, and what the roads should be like. */
const pickRoads = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Undo' }).hover();
  await page.getByRole('tooltip', { name: 'Undo' }).waitFor();
  await shoot(page, 'draw');
  const roads = page.getByRole('region', { name: 'Surface and roads' });
  await roads.getByRole('button', { name: 'Surface and roads' }).click();
  await roads.getByText('Road', { exact: true }).click();
  const found = page.waitForResponse((response) => response.url().endsWith('/api/lines'));
  await roads.getByText('Road over cycle path').click();
  const { status } = await found.then((response) => ({ status: response.status() }));
  assert.equal(status, 200, 'A road bike finds its way on the road');
  await shoot(page, 'draw-road-bike');
  await roads.getByText('Unpaved', { exact: true }).click();
  assert.equal(await roads.getByText('Road over cycle path').count(), 0, 'Gravel is not found on the road');
  await shoot(page, 'draw-roads');
  await roads.getByRole('button', { name: 'Surface and roads' }).click();
};

const lookAtMarks = async (page: Page): Promise<void> => {
  const mark = await page.locator('.maplibregl-marker', { hasText: 'Start' }).first().boundingBox();
  assert.ok(mark !== null && Math.abs(mark.width - mark.height) < 1, 'The mark of the start is round');
  assert.equal(await page.locator('[title]').count(), 0, 'Tooltips are those of odo');
};

/** Draws a ride by hand, lets odo turn it into a loop, and keeps it. */
const drawRide = async (page: Page): Promise<void> => {
  await page.getByRole('link', { name: 'Draw it yourself' }).click();
  await page.waitForURL('**/draw');
  const points = page.getByRole('region', { name: 'Points' }).getByRole('listitem');
  await points.first().waitFor();
  const map = page.locator('.maplibregl-canvas');
  await map.click({ position: { x: 640, y: 260 } });
  await page.getByRole('button', { exact: true, name: 'Wind' }).waitFor();
  await map.click({ position: { x: 700, y: 420 } });
  await page.getByRole('button', { name: 'Back to the start' }).click();
  assert.equal(await points.count(), 3, 'Every click is a point');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+Shift+z');
  await page.getByText('steepest bit').waitFor();
  await pickRoads(page);
  await page.getByRole('button', { name: 'Let odo find a loop' }).click();
  await page.getByRole('button', { name: /^Find a loop through your 2 points/u }).click();
  await page.getByRole('button', { name: /^Best match/u }).waitFor({ timeout: 60_000 });
  await page.getByRole('button', { exact: true, name: 'Wind' }).click();
  await page.getByRole('button', { name: 'Cafés and bakeries on the way' }).click();
  await shoot(page, 'draw-loop');
  await page.getByLabel('Name of the ride').fill('My own way');
  await page.getByRole('button', { name: 'Save ride' }).click();
  await page.waitForURL('**/route/**');
  await page.getByRole('heading', { level: 1, name: 'My own way' }).waitFor();
  await lookAtMarks(page);
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Edit on map' }).click();
  await points.nth(2).waitFor();
  await page.getByText('steepest bit').waitFor();
};

const onDesk = async (page: Page): Promise<void> => {
  await signUp(page, `desk-${Date.now()}@example.com`);
  await onboard(page);
  await page.getByRole('article').first().getByRole('heading', { level: 2 }).waitFor({ timeout: 90_000 });
  await shoot(page, 'home');
  await page.getByRole('article').first().getByRole('link').click();
  await page.getByRole('heading', { name: 'Weather' }).waitFor({ timeout: 60_000 });
  await shoot(page, 'planner');
  await showTopics(page);
  await showCobblestones(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Pause' }).click();
  await shoot(page, 'planner-preview');
  await page.getByRole('button', { name: 'Save ride' }).click();
  await page.getByRole('button', { name: 'Saved' }).waitFor();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('link', { name: 'Start navigation' }).waitFor();
  await shoot(page, 'planner-menu');
  await page.goto(WEB);
  await page.getByRole('button', { name: 'Plan a custom ride' }).click();
  await shoot(page, 'custom-ride');
  await pickTime(page);
  await drawRide(page);
  await page.goto(`${WEB}/you`);
  await page.getByRole('listitem').filter({ hasText: 'km' }).first().waitFor();
  await shoot(page, 'you');
  if (!LIVE) {
    await sendToComputer(page);
  }
};

const data = await mkdtemp(path.join(tmpdir(), 'odo-e2e-'));
await mkdir(SHOTS, { recursive: true });
const fakes = {
  AI_GATEWAY_URL: FAKE,
  BROUTER_URL: FAKE,
  HOUSES_URL: `${FAKE}/houses`,
  OPEN_METEO_URL: FAKE,
  TERRAIN_URL: FAKE,
  TREES_URL: `${FAKE}/trees`,
  OVERPASS_URL: FAKE,
  PHOTON_URL: FAKE,
  WIKIMEDIA_URL: FAKE,
  RIDE_WITH_GPS_URL: FAKE,
  RIDE_WITH_GPS_CLIENT_ID: 'odo',
  RIDE_WITH_GPS_CLIENT_SECRET: 'only-for-tests',
};
const servers = [
  start('node', ['src/testing/main.ts'], 'apps/api', { PORT: '8788' }),
  start('node', ['src/main.ts'], 'apps/api', { LOCAL_DATA: data, ...(LIVE ? {} : fakes) }),
  start('pnpm', ['exec', 'vp', 'preview'], 'apps/web', {}),
];

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    for (const server of servers) {
      stop(server);
    }
    process.exit(1);
  });
}

try {
  await Promise.all([waitFor(`${API}/api/health`), waitFor(WEB)]);
  await Promise.all([
    openContext(devices['iPhone 15'] ?? {}, onPhone),
    openContext({ deviceScaleFactor: 2, viewport: { height: 900, width: 1440 } }, onDesk),
  ]);
  process.stdout.write('Everything works.\n');
} finally {
  for (const server of servers) {
    stop(server);
  }
  await rm(data, { force: true, recursive: true });
}
