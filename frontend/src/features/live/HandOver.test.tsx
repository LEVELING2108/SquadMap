import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastClient } from '../../test/fakeStomp';
import { jsonResponse, renderApp, sampleTrip, testUser } from '../../test/renderApp';
import { useSession } from '../auth/session';
import type { Trip } from '../trip/types';
import type { LiveMember } from './liveTypes';
import { useLiveStore } from './liveStore';

const fetchMock = vi.fn<typeof fetch>();
const EVENTS = '/topic/trip.trip-1.events';
const HOUR = 3_600_000;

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
const aman: LiveMember = { ...priya, memberId: 'm-aman', displayName: 'Aman', role: 'member', you: false };
const rohan: LiveMember = { ...aman, memberId: 'm-rohan', displayName: 'Rohan', canHost: false };

type Answer = (init: RequestInit | undefined) => Response | Promise<Response>;

/** A trip that started an hour ago and shares for `leftMs` more. */
function tripWith(leftMs: number, extra: Partial<Trip> = {}): Trip {
  const now = Date.now();
  return {
    ...sampleTrip,
    startsAt: new Date(now - HOUR).toISOString(),
    expiresAt: new Date(now + leftMs).toISOString(),
    ...extra,
  };
}

function serve(
  trip: Trip,
  routes: Record<string, Answer> = {},
  members: LiveMember[] = [priya, aman, rohan],
) {
  let current = trip;
  const all: Record<string, Answer> = {
    'GET /trips/trip-1': () => jsonResponse(200, current),
    'GET /trips/trip-1/members': () => jsonResponse(200, members),
    'GET /trips/trip-1/eta': () => jsonResponse(200, []),
    'GET /trips/trip-1/summary': () =>
      jsonResponse(200, {
        id: 'trip-1',
        name: current.name,
        destination: current.destination,
        status: 'ended',
        role: current.role,
        startsAt: current.startsAt,
        endedAt: new Date().toISOString(),
        durationSeconds: 600,
        friendCount: 1,
        distanceM: null,
        arrivedAt: null,
      }),
    'GET /trips/trip-1/messages?limit=50': () =>
      jsonResponse(200, { items: [], nextBefore: null, unread: 0, memberId: 'm-priya' }),
    ...routes,
  };
  fetchMock.mockImplementation(async (input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input).replace('/api/v1', '')}`;
    const answer = all[key];
    if (!answer) throw new Error(`Unexpected call: ${key}`);
    return answer(init);
  });
  return { setTrip: (next: Trip) => (current = next) };
}

const calls = (key: string) =>
  fetchMock.mock.calls.filter(([input, init]) => `${init?.method ?? 'GET'} ${String(input)}` === key);

async function open(path: string) {
  renderApp(path);
  await waitFor(() => expect(lastClient().connected).toBe(true));
  return lastClient();
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  useSession.setState({ status: 'signedIn', user: testUser, guest: null, accessToken: 't' });
  useLiveStore.setState({ tripId: null, positions: {} });
  sessionStorage.clear();
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

const handedOver = (trip: Trip) => () => jsonResponse(200, { ...trip, role: 'member' });

describe('Hand over host', () => {
  it('is offered to the host only', async () => {
    serve(tripWith(3 * HOUR, { role: 'member' }));
    await open('/trip/trip-1/menu');

    const menu = await screen.findByRole('region', { name: 'Saturday at Phoenix' });
    expect(within(menu).queryByRole('button', { name: /Hand over host/ })).not.toBeInTheDocument();
  });

  it('lists friends with an account, not guests, and hands over to the one picked', async () => {
    const user = userEvent.setup();
    const trip = tripWith(3 * HOUR);
    serve(trip, { 'POST /trips/trip-1/host': handedOver(trip) });
    await open('/trip/trip-1/menu');

    await user.click(await screen.findByRole('button', { name: /Hand over host/ }));
    const dialog = screen.getByRole('dialog', { name: 'Hand over the trip' });
    expect(within(dialog).getByRole('radio', { name: 'Aman' })).toBeChecked();
    expect(within(dialog).queryByRole('radio', { name: 'Rohan' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Make Aman host' }));

    await waitFor(() => expect(calls('POST /api/v1/trips/trip-1/host')).toHaveLength(1));
    expect(JSON.parse(String(calls('POST /api/v1/trips/trip-1/host')[0]![1]!.body))).toEqual({
      memberId: 'm-aman',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // Not the host any more: the menu offers leaving instead of ending.
    expect(await screen.findByRole('button', { name: 'Leave trip' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hand over host/ })).not.toBeInTheDocument();
  });

  it('can hand over and leave in one go', async () => {
    const user = userEvent.setup();
    const trip = tripWith(3 * HOUR);
    serve(trip, {
      'POST /trips/trip-1/host': handedOver(trip),
      'DELETE /trips/trip-1/members/me': () => new Response(null, { status: 204 }),
      'GET /trips?status=active': () => jsonResponse(200, []),
    });
    await open('/trip/trip-1/menu');

    await user.click(await screen.findByRole('button', { name: /Hand over host/ }));
    const dialog = screen.getByRole('dialog', { name: 'Hand over the trip' });
    await user.click(within(dialog).getByRole('switch', { name: 'Also leave the trip' }));
    await user.click(within(dialog).getByRole('button', { name: 'Make Aman host and leave' }));

    await waitFor(() => expect(calls('DELETE /api/v1/trips/trip-1/members/me')).toHaveLength(1));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/home$/));
  });

  it('says so when nobody on the trip can host', async () => {
    const user = userEvent.setup();
    serve(tripWith(3 * HOUR), {}, [priya, rohan]);
    await open('/trip/trip-1/menu');

    await user.click(await screen.findByRole('button', { name: /Hand over host/ }));
    const dialog = screen.getByRole('dialog', { name: 'Hand over the trip' });
    expect(within(dialog).getByText(/Nobody here can host yet/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument();
  });

  it('shows why a handover failed and stays the host', async () => {
    const user = userEvent.setup();
    serve(tripWith(3 * HOUR), {
      'POST /trips/trip-1/host': () =>
        jsonResponse(409, {
          code: 'TOO_MANY_TRIPS',
          detail: 'Aman already runs 3 trips, the most anyone can.',
          status: 409,
        }),
    });
    await open('/trip/trip-1/menu');

    await user.click(await screen.findByRole('button', { name: /Hand over host/ }));
    const dialog = screen.getByRole('dialog', { name: 'Hand over the trip' });
    await user.click(within(dialog).getByRole('button', { name: 'Make Aman host' }));

    expect(await within(dialog).findByText(/already runs 3 trips/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'End trip for everyone' })).toBeInTheDocument();
  });

  it('tells everyone who the host is now, and the new host in their own words', async () => {
    serve(tripWith(3 * HOUR, { role: 'member' }));
    const client = await open('/trip/trip-1');

    act(() =>
      client.deliver(EVENTS, { type: 'HOST_CHANGED', memberId: 'm-aman', displayName: 'Aman', at: '' }),
    );
    expect(await screen.findByText('Aman is the host now')).toBeInTheDocument();

    act(() =>
      client.deliver(EVENTS, { type: 'HOST_CHANGED', memberId: 'm-priya', displayName: 'Priya', at: '' }),
    );
    expect(await screen.findByText("You're the host now")).toBeInTheDocument();
  });
});
