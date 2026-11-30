/**
 * Takes the app screens shown on the landing page (landing/screens/), from the real app on this computer.
 * Three phones: Priya hosts a trip to Phoenix Marketcity, Aman and Rohan join by its code as guests, they
 * drive their real routes, chat, Aman arrives and Priya ends the trip. Their locations are made up.
 *
 *   node scripts/capture-landing.mjs     # needs the stack running (make up, make backend, make frontend)
 *
 * The whole trip runs once in the light theme and once in dark, because the app picks its theme as it
 * loads. Each run creates one throwaway account and one trip in the local database, and ends the trip.
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
// Comes with @vite-pwa/assets-generator, which also draws the app's icons with it.
import sharp from 'sharp';

const WEB = process.env.WEB ?? 'http://localhost:5480';
const OUT = fileURLToPath(new URL('../../landing/screens/', import.meta.url));
const PHONE = { width: 390, height: 844 };
/** Slower than the server's limit (70 m/s), which refuses impossible jumps. */
const METRES_PER_SECOND = 40;
/** Aman drives a little faster than the others, so he arrives first. */
const PACE = { Priya: 1, Aman: 1.6, Rohan: 0.8 };
const START = {
  Priya: { latitude: 18.5478, longitude: 73.9105 },
  Aman: { latitude: 18.5765, longitude: 73.9125 },
  Rohan: { latitude: 18.5362, longitude: 73.8935 },
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Polyline6 to [{ latitude, longitude }]. */
function decode(line) {
  const points = [];
  const at = [0, 0];
  for (let i = 0; i < line.length;) {
    for (const axis of [0, 1]) {
      let value = 0;
      let shift = 0;
      let byte;
      do {
        byte = line.charCodeAt(i++) - 63;
        value |= (byte & 31) << shift;
        shift += 5;
      } while (byte >= 32);
      at[axis] += value & 1 ? ~(value >> 1) : value >> 1;
    }
    points.push({ latitude: at[0] / 1e6, longitude: at[1] / 1e6 });
  }
  return points;
}

function metres(a, b) {
  const north = (b.latitude - a.latitude) * 111_320;
  const east = (b.longitude - a.longitude) * 111_320 * Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(north, east);
}

/** Where someone is after driving this far along the route. */
function along(route, distance) {
  let left = distance;
  for (let i = 1; i < route.length; i++) {
    const step = metres(route[i - 1], route[i]);
    if (step > left) {
      const part = left / step;
      return {
        latitude: route[i - 1].latitude + (route[i].latitude - route[i - 1].latitude) * part,
        longitude: route[i - 1].longitude + (route[i].longitude - route[i - 1].longitude) * part,
      };
    }
    left -= step;
  }
  return route.at(-1);
}

const length = (route) => route.slice(1).reduce((sum, point, i) => sum + metres(route[i], point), 0);

async function capture(browser, scheme) {
  async function phone(name) {
    const context = await browser.newContext({
      viewport: PHONE,
      deviceScaleFactor: 2,
      hasTouch: true,
      colorScheme: scheme,
      locale: 'en-IN',
      timezoneId: 'Asia/Kolkata',
      baseURL: WEB,
      geolocation: { ...START[name], accuracy: 8 },
      permissions: ['geolocation'],
    });
    const page = await context.newPage();
    const it = { name, context, page, token: null };
    page.on('request', (request) => {
      const header = request.headers().authorization;
      if (header && request.url().includes('/api/v1/')) it.token = header;
    });
    page.on('pageerror', (error) => console.warn(`${name} page error:`, error.message));
    return it;
  }

  const priya = await phone('Priya');
  const aman = await phone('Aman');
  const rohan = await phone('Rohan');
  const everyone = [priya, aman, rohan];
  const p = priya.page;
  const moveTo = (who, spot) => who.context.setGeolocation({ ...spot, accuracy: 8 });

  async function read(path) {
    const response = await fetch(`${WEB}/api/v1${path}`, { headers: { authorization: priya.token } });
    return response.json();
  }

  /** One screen, taken with reduced motion so nothing is caught mid-animation. */
  async function still(name, page) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await sleep(1_500);
    const png = await page.screenshot({ type: 'png' });
    await sharp(png).webp({ quality: 84 }).toFile(`${OUT}${name}-${scheme}.webp`);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    console.log(`   ${name}-${scheme}.webp`);
  }

  await p.goto('/signup');
  await p.getByLabel('Name').fill('Priya');
  await p.getByLabel('Email').fill(`landing-${Date.now()}@example.com`);
  await p.getByLabel('Password', { exact: true }).fill(`Kite-7 Rivermoon ${Date.now()}`);
  await p.getByRole('checkbox').check();
  await p.getByRole('button', { name: 'Create account' }).click();
  await p.getByRole('link', { name: 'Your profile, Priya' }).waitFor();

  console.log('1. Priya plans the trip');
  await p.getByRole('link', { name: 'New trip' }).click();
  await p.getByLabel('Search for a place').pressSequentially('Phoenix Marketcity Pune', { delay: 30 });
  const place = p.getByRole('list', { name: 'Places found' }).getByRole('button').first();
  await place.waitFor();
  await place.click();
  await p.getByRole('button', { name: 'Create trip and invite' }).waitFor();
  await still('new-trip', p);
  await p.getByRole('button', { name: 'Create trip and invite' }).click();
  await p.getByRole('heading', { name: 'Trip is live' }).waitFor();
  await still('invite', p);
  const tripId = p.url().match(/trip\/([^/]+)\/invite/)[1];
  const trip = await read(`/trips/${tripId}`);

  console.log('2. Aman and Rohan join');
  for (const guest of [aman, rohan]) {
    const g = guest.page;
    await g.goto(`/join/${trip.code}`);
    await g.getByText('Priya invited you to').waitFor();
    if (guest === aman) await still('join', g);
    await g.getByLabel('Your name').fill(guest.name);
    await g.getByRole('button', { name: 'Continue' }).click();
    await g.getByRole('button', { name: 'Share my location' }).waitFor();
    if (guest === aman) await still('consent', g);
  }
  await p.getByRole('link', { name: 'Open live map' }).click();
  for (const who of everyone) await who.page.getByRole('button', { name: 'Share my location' }).click();
  for (const who of everyone) {
    await who.page.getByText('How are you travelling?').waitFor();
    await who.page.getByText('Car', { exact: true }).click();
  }

  /** Everyone's route, as the app's own directions give it. */
  async function routes() {
    for (let attempt = 0; attempt < 20; attempt++) {
      const members = await read(`/trips/${tripId}/members`);
      const etas = await read(`/trips/${tripId}/eta`);
      const routeOf = (name) => {
        const member = members.find((m) => m.displayName === name);
        const line = etas.find((eta) => eta.memberId === member?.memberId)?.route;
        return line && decode(line);
      };
      const found = Object.fromEntries(everyone.map((who) => [who.name, routeOf(who.name)]));
      if (Object.values(found).every(Boolean)) return found;
      await sleep(1_500);
    }
    throw new Error('No routes: is MAPBOX_SERVER_TOKEN set in backend/.env.local?');
  }
  const way = await routes();
  const driven = { Priya: 0, Aman: 0, Rohan: 0 };

  /** Moves people along their routes for a while. */
  async function drive(seconds, who = everyone) {
    const end = Date.now() + seconds * 1_000;
    while (Date.now() < end) {
      for (const w of who) {
        driven[w.name] += METRES_PER_SECOND * PACE[w.name];
        await moveTo(w, along(way[w.name], driven[w.name]));
      }
      await sleep(1_000);
    }
  }

  console.log('3. On the way');
  await drive(24);
  await p.getByRole('button', { name: 'Show everyone' }).click();
  await still('live-map', p);
  await p.getByRole('link', { name: 'Who’s on the way' }).click();
  await sleep(1_500);
  await still('eta', p);
  await p.goto(`/trip/${tripId}`);

  console.log('4. Chat');
  await p.getByRole('link', { name: /^Trip chat/ }).click();
  await p.getByPlaceholder('Message the group').fill('Meet at gate 2?');
  await p.getByRole('button', { name: 'Send', exact: true }).click();
  await sleep(600);
  await aman.page.getByRole('link', { name: /^Trip chat/ }).click();
  await aman.page.getByPlaceholder('Message the group').fill('Parking now, 2 min');
  await aman.page.getByRole('button', { name: 'Send', exact: true }).click();
  await sleep(600);
  await rohan.page.getByRole('link', { name: /^Trip chat/ }).click();
  await rohan.page.getByRole('button', { name: 'Running late' }).click();
  await sleep(1_500);
  await still('chat', p);
  for (const who of everyone) await who.page.goto(`/trip/${tripId}`);
  await sleep(3_000);

  console.log('5. Aman arrives');
  const left = Math.max(0, length(way.Aman) - driven.Aman);
  await drive(Math.ceil(left / (METRES_PER_SECOND * PACE.Aman)) + 2);
  // The app waits 20 seconds at the spot before it says someone arrived. A small wobble, as a real phone
  // has, keeps readings coming; the others keep driving meanwhile.
  const center = { latitude: trip.destination.lat, longitude: trip.destination.lng };
  for (let i = 0; i < 40 && !aman.page.url().endsWith('/arrived'); i++) {
    await moveTo(aman, { ...center, latitude: center.latitude + (i % 2 ? 0.00012 : -0.00012) });
    await drive(3, [priya, rohan]);
  }
  await aman.page.getByRole('heading', { name: 'You made it!' }).waitFor();
  await still('arrived', aman.page);
  await still('live-map-late', p);

  console.log('6. Priya ends the trip');
  await p.getByLabel('Trip menu').click();
  await p.getByRole('button', { name: 'End trip for everyone' }).click();
  await p.getByRole('button', { name: 'End trip', exact: true }).click();
  await p.waitForURL(/\/ended$/);
  await still('ended', p);

  await Promise.all(everyone.map((who) => who.context.close()));
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
for (const scheme of ['light', 'dark']) {
  console.log(`-- ${scheme} --`);
  await capture(browser, scheme);
}
await browser.close();
