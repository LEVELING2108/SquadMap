import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeClient, lastClient } from '../../test/fakeStomp';
import { jsonResponse, renderApp, sampleTrip, testUser } from '../../test/renderApp';
import { useSession } from '../auth/session';
import { DEFAULT_SETTINGS } from '../profile/settingsApi';
import type { Eta, LiveMember } from './liveTypes';
import { useLiveStore } from './liveStore';
import { toArea } from '../../lib/map/geo';

const fetchMock = vi.fn<typeof fetch>();
const LOCATIONS = '/topic/trip.trip-1.locations';
const EVENTS = '/topic/trip.trip-1.events';
const ETAS = '/topic/trip.trip-1.eta';
const CHAT = '/topic/trip.trip-1.chat';
const ERRORS = '/user/queue/errors';

const priya: LiveMember = {
  memberId: 'm-priya',
  displayName: 'Priya',
  color: '#0F6E56',
  role: 'host',
  you: true,
  sharing: true,
  location: null,
  arrivedAt: null,
  travelMode: null,
  pausedAt: null,
  canHost: true,
};
const aman: LiveMember = {
  memberId: 'm-aman',
  displayName: 'Aman',
  color: '#993C1D',
  role: 'member',
  you: false,
  sharing: true,
  location: { lat: 18.56, lng: 73.91, acc: 10, ts: new Date().toISOString() },
  arrivedAt: null,
  travelMode: null,
  pausedAt: null,
  canHost: true,
};
const rohan: LiveMember = {
  ...aman,
  memberId: 'm-rohan',
  displayName: 'Rohan',
  sharing: false,
  location: null,
};

type Routes = Record<string, () => Response>;

function serve(members: LiveMember[], extra: Routes = {}) {
  const routes: Routes = {
    'GET /trips/trip-1': () =>
      jsonResponse(200, { ...sampleTrip, expiresAt: new Date(Date.now() + 3 * 3_600_000).toISOString() }),
    'GET /trips/trip-1/members': () => jsonResponse(200, members),
    'GET /trips/trip-1/eta': () => jsonResponse(200, []),
    'GET /trips/trip-1/summary': () =>
      jsonResponse(200, {
        id: 'trip-1',
        name: sampleTrip.name,
        destination: sampleTrip.destination,
        status: 'ended',
        role: 'host',
        startsAt: sampleTrip.startsAt,
        endedAt: new Date().toISOString(),
        durationSeconds: 1_140,
        friendCount: 1,
        distanceM: 8_100,
        arrivedAt: null,
      }),
    'GET /trips/trip-1/messages?limit=50': () =>
      jsonResponse(200, { items: [], nextBefore: null, unread: 0, memberId: 'm-priya' }),
    ...extra,
  };
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input).replace('/api/v1', '')}`;
    const answer = routes[key];
    if (!answer) throw new Error(`Unexpected call: ${key}`);
    return answer();
  });
}

const calls = (key: string) =>
  fetchMock.mock.calls.filter(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);

/** A phone whose location the test moves by hand. */
function withLocation() {
  let onReading: PositionCallback | null = null;
  let onFailure: PositionErrorCallback | null = null;
  // The options say whether GPS was asked for (battery saver reads without it).
  const watchPosition = vi.fn<
    (ok: PositionCallback, fail: PositionErrorCallback, options?: PositionOptions) => number
  >((ok, fail) => {
    onReading = ok;
    onFailure = fail;
    return 7;
  });
  Object.defineProperty(navigator, 'geolocation', {
    value: { watchPosition, clearWatch: vi.fn(), getCurrentPosition: vi.fn() },
    configurable: true,
  });
  return {
    watchPosition,
    moveTo(lat: number, lng: number, accuracy = 8) {
      act(() =>
        onReading?.({
          coords: { latitude: lat, longitude: lng, accuracy, speed: null, heading: null },
          timestamp: Date.now(),
        } as GeolocationPosition),
      );
    },
    deny() {
      act(() => onFailure?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError));
    },
  };
}

async function openLiveMap() {
  renderApp('/trip/trip-1');
  await screen.findByText('K7QX2P9T');
  await waitFor(() => expect(lastClient().connected).toBe(true));
  return lastClient();
}

const friendsList = () => screen.getByRole('list', { name: 'Friends on this trip' });

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  useSession.setState({ status: 'signedIn', user: testUser, guest: null, accessToken: 't' });
  useLiveStore.setState({ tripId: null, positions: {} });
});

afterEach(() => {
  // An "offline" event also pauses TanStack Query, for every later test too.
  onlineManager.setOnline(true);
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('Live map', () => {
  it('shows the trip code, how long it has left, and who is on the way', async () => {
    withLocation();
    serve([priya, aman, rohan]);
    await openLiveMap();

    expect(await screen.findByText(/Live · 3 h left/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '2 friends on the way' })).toBeInTheDocument();
    expect(screen.getByText('Rohan hasn’t shared yet')).toBeInTheDocument();
    expect(within(friendsList()).getByText('Aman, live on the map')).toBeInTheDocument();
    expect(within(friendsList()).getByText('Rohan, not sharing their location yet')).toBeInTheDocument();
  });

  it('subscribes to the trip, its events, its chat and its own error queue', async () => {
    withLocation();
    serve([priya]);
    const client = await openLiveMap();

    expect([...client.listeners.keys()]).toEqual([LOCATIONS, EVENTS, ETAS, CHAT, ERRORS]);
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer t' });
  });

  it('moves a friend when their location arrives', async () => {
    withLocation();
    serve([priya, { ...aman, location: null }]);
    const client = await openLiveMap();
    await within(friendsList()).findByText('Aman, waiting for their location');

    act(() =>
      client.deliver(LOCATIONS, {
        memberId: 'm-aman',
        lat: 18.57,
        lng: 73.92,
        acc: 9,
        ts: new Date().toISOString(),
      }),
    );

    expect(within(friendsList()).getByText('Aman, live on the map')).toBeInTheDocument();
    expect(useLiveStore.getState().positions['m-aman']?.lat).toBe(18.57);
  });

  it('marks a friend who stopped updating', async () => {
    withLocation();
    const old = new Date(Date.now() - 3 * 60_000).toISOString();
    serve([priya, { ...aman, location: { ...aman.location!, ts: old } }]);
    await openLiveMap();

    expect(await within(friendsList()).findByText('Aman, last seen 3 min ago')).toBeInTheDocument();
  });

  it('with precise location off, sends only the rough area and nothing that narrows it down', async () => {
    const phone = withLocation();
    serve([priya]);
    renderApp('/trip/trip-1', { settings: { ...DEFAULT_SETTINGS, preciseLocation: false } });
    await screen.findByText('K7QX2P9T');
    await waitFor(() => expect(lastClient().connected).toBe(true));
    const client = lastClient();
    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());

    act(() =>
      (navigator.geolocation.watchPosition as ReturnType<typeof vi.fn>).mock.calls[0]![0]({
        coords: { latitude: 18.56123, longitude: 73.91234, accuracy: 8, speed: 4.2, heading: 90 },
        timestamp: Date.now(),
      } as GeolocationPosition),
    );

    const sent = JSON.parse(client.published[0]!.body);
    expect(sent).toMatchObject({ ...toArea(18.56123, 73.91234), acc: 8, approximate: true });
    expect(sent).not.toHaveProperty('speed');
    expect(sent).not.toHaveProperty('heading');
  });

  it('sends this phone’s location, at most once per 2 seconds', async () => {
    const phone = withLocation();
    serve([priya]);
    const client = await openLiveMap();
    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());

    phone.moveTo(18.5679, 73.9143);
    phone.moveTo(18.569, 73.9143);

    expect(client.published).toHaveLength(1);
    expect(client.published[0]!.destination).toBe('/app/trip.trip-1.loc');
    expect(JSON.parse(client.published[0]!.body)).toMatchObject({ lat: 18.5679, lng: 73.9143, acc: 8 });
  });

  it('on a low battery, says battery saver is on and reads without GPS', async () => {
    const battery = Object.assign(new EventTarget(), { level: 0.12, charging: false });
    Object.defineProperty(navigator, 'getBattery', {
      value: () => Promise.resolve(battery),
      configurable: true,
    });
    const phone = withLocation();
    serve([priya]);
    await openLiveMap();

    expect(await screen.findByText('Battery saver on · fewer location updates')).toBeInTheDocument();
    expect(screen.getByText(', battery saver on')).toBeInTheDocument();
    await waitFor(() =>
      expect(phone.watchPosition.mock.calls.at(-1)![2]).toMatchObject({ enableHighAccuracy: false }),
    );
    Reflect.deleteProperty(navigator, 'getBattery');
  });

  it('keeps full speed on a low battery when battery saver is turned off', async () => {
    const battery = Object.assign(new EventTarget(), { level: 0.12, charging: false });
    Object.defineProperty(navigator, 'getBattery', {
      value: () => Promise.resolve(battery),
      configurable: true,
    });
    const phone = withLocation();
    serve([priya]);
    renderApp('/trip/trip-1', { settings: { ...DEFAULT_SETTINGS, batterySaver: false } });
    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expect(screen.queryByText(', battery saver on')).not.toBeInTheDocument();
    expect(phone.watchPosition.mock.calls.at(-1)![2]).toMatchObject({ enableHighAccuracy: true });
    Reflect.deleteProperty(navigator, 'getBattery');
  });

  it('does not send readings too rough to show', async () => {
    const phone = withLocation();
    serve([priya]);
    const client = await openLiveMap();
    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());

    phone.moveTo(18.5679, 73.9143, 900);

    expect(client.published).toHaveLength(0);
  });

  it('keeps the newest reading while offline and sends it on reconnecting, then reloads everyone', async () => {
    const phone = withLocation();
    serve([priya]);
    const client = await openLiveMap();
    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());
    act(() => client.drop());

    phone.moveTo(18.5679, 73.9143);
    expect(client.published).toHaveLength(0);
    const loads = calls('GET /api/v1/trips/trip-1/members').length;
    await act(() => client.connect());

    expect(client.published).toHaveLength(1);
    await waitFor(() => expect(calls('GET /api/v1/trips/trip-1/members').length).toBe(loads + 1));
  });

  it('shows the offline banner when the connection stays down, and Retry reconnects', async () => {
    withLocation();
    serve([priya, aman]);
    const client = await openLiveMap();
    vi.useFakeTimers({ shouldAdvanceTime: true });

    act(() => client.drop());
    expect(screen.queryByText('No connection, showing last known spots')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3_100));

    expect(screen.getByText('No connection, showing last known spots')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();
    vi.useRealTimers();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(client.connected).toBe(true));
    expect(screen.queryByText('No connection, showing last known spots')).not.toBeInTheDocument();
  });

  it('drops the connection as soon as the phone says it is offline', async () => {
    withLocation();
    serve([priya]);
    const client = await openLiveMap();

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(client.connected).toBe(false);
    expect(screen.getByText('Connecting…')).toBeInTheDocument();
  });

  it('announces who joined and reloads the list', async () => {
    withLocation();
    serve([priya]);
    const client = await openLiveMap();
    serve([priya, aman]);

    act(() =>
      client.deliver(EVENTS, { type: 'MEMBER_JOINED', memberId: 'm-aman', displayName: 'Aman', at: 'x' }),
    );

    expect(screen.getByText('Aman joined the trip')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '1 friend on the way' })).toBeInTheDocument();
  });

  it('removes someone’s spot as soon as they leave', async () => {
    withLocation();
    serve([priya, aman]);
    const client = await openLiveMap();
    await waitFor(() => expect(useLiveStore.getState().positions['m-aman']).toBeDefined());
    serve([priya]);

    act(() =>
      client.deliver(EVENTS, { type: 'MEMBER_LEFT', memberId: 'm-aman', displayName: 'Aman', at: 'x' }),
    );

    expect(useLiveStore.getState().positions['m-aman']).toBeUndefined();
    expect(screen.getByText('Aman left the trip')).toBeInTheDocument();
  });

  it('stops everything when the trip ends', async () => {
    withLocation();
    serve([priya, aman]);
    const client = await openLiveMap();

    act(() => client.deliver(EVENTS, { type: 'TRIP_ENDED', at: 'x' }));

    // Everyone moves on to how the trip went.
    expect(await screen.findByRole('heading', { name: 'Trip complete' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toBeInTheDocument();
    expect(useLiveStore.getState().positions).toEqual({});
    expect(client.active).toBe(false);
  });

  it('shows the trip as ended when the server refuses it as over', async () => {
    withLocation();
    serve([priya]);
    const client = await openLiveMap();

    act(() => client.refuse('TRIP_EXPIRED'));

    expect(await screen.findByRole('heading', { name: 'Trip complete' })).toBeInTheDocument();
  });

  it('signs in again before reconnecting when the token ran out', async () => {
    withLocation();
    serve([priya], {
      'POST /auth/refresh': () => jsonResponse(200, { user: testUser, accessToken: 'fresh', expiresIn: 900 }),
    });
    const client = await openLiveMap();

    act(() => client.refuse('UNAUTHENTICATED'));
    await act(() => client.connect());

    expect(calls('POST /api/v1/auth/refresh')).toHaveLength(1);
    expect(client.connectHeaders).toEqual({ Authorization: 'Bearer fresh' });
  });
});

describe('Live map, ETAs and arrivals', () => {
  const etaFor = (memberId: string, minutes: number, metres: number): Eta => ({
    memberId,
    distanceM: metres,
    durationS: minutes * 60,
    mode: 'car',
    progress: 0.2,
    estimated: false,
    computedAt: new Date().toISOString(),
  });
  const sara: LiveMember = { ...aman, memberId: 'm-sara', displayName: 'Sara', color: '#534AB7' };

  it('says who arrives next, and keeps it up to date', async () => {
    withLocation();
    serve([priya, aman, sara], {
      'GET /trips/trip-1/eta': () => jsonResponse(200, [etaFor('m-aman', 4, 1600)]),
    });
    const client = await openLiveMap();

    expect(await screen.findByText('Next: Aman in 4 min · by car')).toBeInTheDocument();
    expect(within(friendsList()).getByText('Aman, live on the map, 4 min away by car')).toBeInTheDocument();

    act(() => client.deliver(ETAS, etaFor('m-sara', 2, 700)));

    expect(screen.getByText('Next: Sara in 2 min · by car')).toBeInTheDocument();
  });

  it('announces an arrival and marks it', async () => {
    withLocation();
    serve([priya, aman]);
    const client = await openLiveMap();
    serve([priya, { ...aman, arrivedAt: new Date().toISOString() }]);

    act(() => client.deliver(EVENTS, { type: 'ARRIVED', memberId: 'm-aman', displayName: 'Aman', at: 'x' }));

    expect(screen.getByText('Aman arrived at Phoenix Marketcity')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Everyone has arrived' })).toBeInTheDocument();
    expect(screen.getByText('All at Phoenix Marketcity')).toBeInTheDocument();
    expect(within(friendsList()).getByText('Aman, arrived')).toBeInTheDocument();
  });

  it('lists who’s on the way, soonest first and arrivals last, on the same connection', async () => {
    const user = userEvent.setup();
    withLocation();
    serve([priya, aman, sara, { ...rohan, sharing: true, arrivedAt: new Date().toISOString() }], {
      'GET /trips/trip-1/eta': () =>
        jsonResponse(200, [
          etaFor('m-aman', 14, 6200),
          etaFor('m-sara', 4, 1600),
          etaFor('m-priya', 19, 8100),
        ]),
    });
    await openLiveMap();

    await user.click(await screen.findByRole('link', { name: 'Who’s on the way' }));

    expect(await screen.findByRole('heading', { name: 'Who’s on the way' })).toBeInTheDocument();
    expect(screen.getByText('To Phoenix Marketcity')).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Everyone on this trip' })).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'SSara1.6 km · by carArrives in 4 min',
      'AAman6.2 km · by carArrives in 14 min',
      'PYou8.1 km · by carArrives in 19 min',
      'RRohanAt destinationArrived',
    ]);
    expect(screen.getByRole('link', { name: 'Invite more friends' })).toHaveAttribute(
      'href',
      '/trip/trip-1/invite',
    );
    // The map and its live connection carried on.
    expect(FakeClient.instances).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Sort by name' }));
    expect(
      within(screen.getByRole('list', { name: 'Everyone on this trip' }))
        .getAllByRole('listitem')
        .map((row) => row.textContent?.charAt(1)),
    ).toEqual(['A', 'R', 'S', 'Y']);

    await user.click(screen.getByRole('link', { name: 'Back to the map' }));
    expect(await screen.findByRole('heading', { name: '2 friends on the way' })).toBeInTheDocument();
  });
});

describe('Live map, a friend’s details', () => {
  const moving: LiveMember = {
    ...aman,
    location: { lat: 18.56, lng: 73.91, acc: 10, speed: 10, ts: new Date().toISOString() },
  };
  const amanEta: Eta = {
    memberId: 'm-aman',
    distanceM: 1600,
    durationS: 240,
    mode: 'car',
    progress: 0.82,
    estimated: false,
    computedAt: new Date().toISOString(),
  };

  it('opens from “Who’s on the way” with status, numbers, progress and directions', async () => {
    const user = userEvent.setup();
    withLocation();
    serve([priya, moving], { 'GET /trips/trip-1/eta': () => jsonResponse(200, [amanEta]) });
    await openLiveMap();
    await user.click(await screen.findByRole('link', { name: 'Who’s on the way' }));

    await user.click(await screen.findByRole('link', { name: /Aman/ }));

    expect(await screen.findByRole('heading', { name: 'Aman' })).toBeInTheDocument();
    expect(screen.getByText('Moving · updated just now')).toBeInTheDocument();
    const numbers = screen.getByLabelText('Aman’s numbers');
    expect(within(numbers).getByText('1.6 km')).toBeInTheDocument();
    expect(within(numbers).getByText('36 km/h')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Aman’s progress' })).toHaveAttribute(
      'aria-valuenow',
      '82',
    );
    expect(screen.getByText('Progress to Phoenix Marketcity')).toBeInTheDocument();
    expect(within(numbers).getByText('ETA by car')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Directions to Aman' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=18.56,73.91&travelmode=driving',
    );
    expect(screen.getByRole('link', { name: 'Back to the map' })).toHaveAttribute('href', '/trip/trip-1');
    expect(FakeClient.instances).toHaveLength(1);
  });

  it('follows the friend until stopped', async () => {
    const user = userEvent.setup();
    withLocation();
    serve([priya, moving]);
    renderApp('/trip/trip-1/friend/m-aman');

    await user.click(await screen.findByRole('button', { name: 'Follow' }));

    expect(screen.getByRole('button', { name: 'Following' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Following Aman')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.queryByText('Following Aman')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Follow' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('says when a friend has stopped, arrived, or isn’t sharing', async () => {
    withLocation();
    serve([priya, { ...aman, location: { ...moving.location!, speed: 0 } }]);
    const view = renderApp('/trip/trip-1/friend/m-aman');
    expect(await screen.findByText('Stopped · updated just now')).toBeInTheDocument();
    view.unmount();

    serve([priya, { ...aman, arrivedAt: new Date().toISOString() }]);
    const arrived = renderApp('/trip/trip-1/friend/m-aman');
    expect(await screen.findByText('Arrived at Phoenix Marketcity')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Follow' })).not.toBeInTheDocument();
    arrived.unmount();

    serve([priya, rohan]);
    renderApp('/trip/trip-1/friend/m-rohan');
    expect(await screen.findByText('Not sharing their location yet')).toBeInTheDocument();
  });

  it('explains when the person isn’t on the trip', async () => {
    withLocation();
    serve([priya]);
    renderApp('/trip/trip-1/friend/m-gone');

    expect(await screen.findByRole('heading', { name: 'Not on this trip' })).toBeInTheDocument();
  });
});

describe('Live map, layers', () => {
  it('saves an account’s choice as its map style setting', async () => {
    const user = userEvent.setup();
    withLocation();
    serve([priya], {
      'PATCH /me/settings': () => jsonResponse(200, { ...DEFAULT_SETTINGS, mapStyle: 'satellite' }),
    });
    await openLiveMap();

    await user.click(screen.getByRole('button', { name: 'Map style' }));
    await user.click(
      within(screen.getByRole('group', { name: 'Map style' })).getByRole('button', { name: 'Satellite' }),
    );

    await waitFor(() => expect(calls('PATCH /api/v1/me/settings')).toHaveLength(1));
    expect(JSON.parse(String(calls('PATCH /api/v1/me/settings')[0]![1]?.body))).toEqual({
      mapStyle: 'satellite',
    });
    await user.click(screen.getByRole('button', { name: 'Map style' }));
    expect(screen.getByRole('button', { name: 'Satellite' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps a guest’s choice on this page without saving anything', async () => {
    const user = userEvent.setup();
    withLocation();
    useSession.setState({
      status: 'guest',
      user: null,
      guest: { tripId: 'trip-1', memberId: 'm-priya', displayName: 'Priya', color: '#0F6E56' },
      accessToken: 'g',
    });
    serve([priya]);
    await openLiveMap();

    await user.click(screen.getByRole('button', { name: 'Map style' }));
    await user.click(screen.getByRole('button', { name: 'Outdoors' }));
    await user.click(screen.getByRole('button', { name: 'Map style' }));

    expect(screen.getByRole('button', { name: 'Outdoors' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls('PATCH /api/v1/me/settings')).toHaveLength(0);
  });
});

describe('Live map, how you travel', () => {
  it('says what was guessed and lets you change it', async () => {
    const user = userEvent.setup();
    withLocation();
    serve([{ ...priya, travelMode: null }, aman], {
      'GET /trips/trip-1/eta': () =>
        jsonResponse(200, [
          {
            memberId: 'm-priya',
            distanceM: 18000,
            durationS: 2700,
            mode: 'car',
            progress: 0,
            estimated: false,
            computedAt: new Date().toISOString(),
          },
        ]),
      'PUT /trips/trip-1/members/me/travel-mode': () => new Response(null, { status: 204 }),
    });
    await openLiveMap();

    const group = await screen.findByRole('radiogroup', { name: 'How are you travelling?' });
    expect(within(group).getByRole('radio', { name: 'Car' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('We guessed by car from the distance. Tap to change it.')).toBeInTheDocument();

    await user.click(within(group).getByRole('radio', { name: 'Walk' }));

    await waitFor(() => expect(calls('PUT /api/v1/trips/trip-1/members/me/travel-mode')).toHaveLength(1));
    const [, init] = calls('PUT /api/v1/trips/trip-1/members/me/travel-mode')[0]!;
    expect(JSON.parse(String(init?.body))).toEqual({ mode: 'walk' });
  });

  it('is not offered on a trip without a destination', async () => {
    withLocation();
    serve([priya], {
      'GET /trips/trip-1': () =>
        jsonResponse(200, {
          ...sampleTrip,
          destination: null,
          expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        }),
    });
    await openLiveMap();

    expect(screen.queryByRole('radiogroup', { name: 'How are you travelling?' })).not.toBeInTheDocument();
  });
});

describe('Live map, sharing', () => {
  it('asks the host to share first, and only then watches the location', async () => {
    const user = userEvent.setup();
    const phone = withLocation();
    let sharing = false;
    serve([priya], {
      'GET /trips/trip-1/members': () => jsonResponse(200, [{ ...priya, sharing }]),
      'POST /trips/trip-1/sharing': () => {
        sharing = true;
        return new Response(null, { status: 204 });
      },
    });
    await openLiveMap();

    await user.click(await screen.findByRole('button', { name: 'Share my location' }));

    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());
    expect(calls('POST /api/v1/trips/trip-1/sharing')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Share my location' })).not.toBeInTheDocument();
  });

  it('never watches the location of someone who hasn’t agreed', async () => {
    const phone = withLocation();
    serve([{ ...priya, sharing: false }]);
    await openLiveMap();

    await screen.findByRole('button', { name: 'Share my location' });
    expect(phone.watchPosition).not.toHaveBeenCalled();
  });

  it('explains how to fix a blocked location', async () => {
    const phone = withLocation();
    serve([priya]);
    await openLiveMap();
    await waitFor(() => expect(phone.watchPosition).toHaveBeenCalled());

    phone.deny();

    expect(screen.getByRole('alert')).toHaveTextContent(/Location is blocked for this site/);
  });
});
