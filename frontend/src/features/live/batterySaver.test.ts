import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GPS_FALLBACK_MS, NORMAL_PACE, SAVER_PACE, saverApplies, useBatterySaver } from './batterySaver';
import { shouldSend, useLocationSharing } from './useLocationSharing';

const here = { lat: 18.5679, lng: 73.9143 };
// About 30 m north.
const there = { lat: 18.5682, lng: 73.9143 };
// About 15 m north: a move at normal pace, standing still for battery saver.
const nearby = { lat: 18.56804, lng: 73.9143 };

describe('when battery saver applies', () => {
  it('on a low battery that is not charging', () => {
    expect(saverApplies(true, { level: 0.15, charging: false }, false)).toBe(true);
    expect(saverApplies(true, { level: 0.15, charging: true }, false)).toBe(false);
    expect(saverApplies(true, { level: 0.2, charging: false }, false)).toBe(false);
  });

  it('whenever the app is in the background', () => {
    expect(saverApplies(true, { level: 0.9, charging: true }, true)).toBe(true);
    // The browser doesn't tell the battery level (Safari, Firefox): only the background counts.
    expect(saverApplies(true, null, true)).toBe(true);
    expect(saverApplies(true, null, false)).toBe(false);
  });

  it('never with the setting off', () => {
    expect(saverApplies(false, { level: 0.05, charging: false }, true)).toBe(false);
  });
});

describe('sending with battery saver', () => {
  it('waits 10 seconds between sends instead of 2', () => {
    expect(shouldSend({ ...here, at: 0 }, there, 2_000, NORMAL_PACE)).toBe(true);
    expect(shouldSend({ ...here, at: 0 }, there, 9_999, SAVER_PACE)).toBe(false);
    expect(shouldSend({ ...here, at: 0 }, there, 10_000, SAVER_PACE)).toBe(true);
  });

  it('counts small moves as standing still, and keeps the dot fresh every 30 seconds', () => {
    expect(shouldSend({ ...here, at: 0 }, nearby, 10_000, NORMAL_PACE)).toBe(true);
    expect(shouldSend({ ...here, at: 0 }, nearby, 10_000, SAVER_PACE)).toBe(false);
    expect(shouldSend({ ...here, at: 0 }, nearby, 29_999, SAVER_PACE)).toBe(false);
    expect(shouldSend({ ...here, at: 0 }, nearby, 30_000, SAVER_PACE)).toBe(true);
  });
});

/** A battery the test sets, as Chrome reports it. */
function withBattery(level: number, charging: boolean) {
  const battery = Object.assign(new EventTarget(), { level, charging });
  Object.defineProperty(navigator, 'getBattery', {
    value: () => Promise.resolve(battery),
    configurable: true,
  });
  return {
    set(next: { level?: number; charging?: boolean }) {
      act(() => {
        Object.assign(battery, next);
        battery.dispatchEvent(new Event(next.charging === undefined ? 'levelchange' : 'chargingchange'));
      });
    },
  };
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'getBattery');
  Reflect.deleteProperty(navigator, 'geolocation');
  Reflect.deleteProperty(document, 'hidden');
  vi.useRealTimers();
});

describe('useBatterySaver', () => {
  it('follows the battery as it drains and charges', async () => {
    const battery = withBattery(0.5, false);
    const { result } = renderHook(() => useBatterySaver(true));
    await waitFor(() => expect(result.current).toBe(false));

    battery.set({ level: 0.18 });
    expect(result.current).toBe(true);
    battery.set({ charging: true });
    expect(result.current).toBe(false);
  });

  it('follows the app going to the background and back', () => {
    const { result } = renderHook(() => useBatterySaver(true));
    expect(result.current).toBe(false);

    setHidden(true);
    expect(result.current).toBe(true);
    setHidden(false);
    expect(result.current).toBe(false);
  });

  it('stays off when the setting is off', async () => {
    withBattery(0.05, false);
    const { result } = renderHook(() => useBatterySaver(false));
    setHidden(true);

    await Promise.resolve();
    expect(result.current).toBe(false);
  });
});

/** A phone whose readings the test hands over, remembering how each watch was asked for. */
function withLocation() {
  const watches: { ok: PositionCallback; options: PositionOptions | undefined }[] = [];
  const watchPosition = vi.fn(
    (ok: PositionCallback, _fail: PositionErrorCallback, options?: PositionOptions) => {
      watches.push({ ok, options });
      return watches.length;
    },
  );
  Object.defineProperty(navigator, 'geolocation', {
    value: { watchPosition, clearWatch: vi.fn(), getCurrentPosition: vi.fn() },
    configurable: true,
  });
  return {
    watches,
    read(lat: number, lng: number, accuracy: number) {
      act(() =>
        watches.at(-1)!.ok({
          coords: { latitude: lat, longitude: lng, accuracy, speed: null, heading: null },
          timestamp: Date.now(),
        } as GeolocationPosition),
      );
    },
  };
}

describe('location sharing with battery saver', () => {
  it('reads without GPS and sends less often', () => {
    vi.useFakeTimers({ now: 0, toFake: ['Date'] });
    const phone = withLocation();
    const send = vi.fn(() => true);
    renderHook(() => useLocationSharing({ enabled: true, connected: true, send, saver: true }));

    expect(phone.watches[0]!.options?.enableHighAccuracy).toBe(false);
    phone.read(here.lat, here.lng, 40);
    vi.setSystemTime(5_000);
    phone.read(there.lat, there.lng, 40);
    vi.setSystemTime(10_000);
    phone.read(there.lat + 0.0003, there.lng, 40);

    expect(send).toHaveBeenCalledTimes(2);
  });

  it('turns GPS back on after a minute of readings too vague to send', () => {
    vi.useFakeTimers({ now: 0, toFake: ['Date'] });
    const phone = withLocation();
    const send = vi.fn(() => true);
    renderHook(() => useLocationSharing({ enabled: true, connected: true, send, saver: true }));

    phone.read(here.lat, here.lng, 900);
    vi.setSystemTime(GPS_FALLBACK_MS - 1);
    phone.read(here.lat, here.lng, 900);
    expect(phone.watches).toHaveLength(1);

    vi.setSystemTime(GPS_FALLBACK_MS);
    phone.read(here.lat, here.lng, 900);
    expect(phone.watches).toHaveLength(2);
    expect(phone.watches[1]!.options?.enableHighAccuracy).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it('goes back to full speed with GPS when saver mode ends', () => {
    const phone = withLocation();
    const { rerender, result } = renderHook(
      ({ saver }) => useLocationSharing({ enabled: true, connected: true, send: () => true, saver }),
      { initialProps: { saver: true } },
    );
    expect(result.current.saving).toBe(true);

    rerender({ saver: false });

    expect(phone.watches.at(-1)!.options?.enableHighAccuracy).toBe(true);
    expect(result.current.saving).toBe(false);
  });
});
