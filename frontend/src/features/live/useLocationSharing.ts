import { useEffect, useRef, useState } from 'react';
import { toArea } from '../../lib/map/geo';
import { GPS_FALLBACK_MS, NORMAL_PACE, SAVER_PACE, type Pace } from './batterySaver';
import type { LocationReading } from './liveTypes';

/** Standing still at normal pace, a reading goes out this often anyway. */
export const KEEP_FRESH_MS = NORMAL_PACE.keepFreshMs;
/** The server refuses readings vaguer than this. */
export const MAX_ACCURACY_M = 200;
/** A reading kept while offline is still worth sending for this long (the server's own limit). */
export const MAX_QUEUED_AGE_MS = 5 * 60_000;

export type Sharing =
  { kind: 'off' } | { kind: 'asking' } | { kind: 'on' } | { kind: 'denied' } | { kind: 'unavailable' };

type Sent = { lat: number; lng: number; at: number };

/** Great-circle distance in metres. */
export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Whether a new reading is worth sending: never within 2 seconds of the last one (10 with battery saver);
 * then when the person has moved 10 m (25 m), or every 15 seconds (30 s) when they haven't. Saves battery
 * and data while standing still.
 */
export function shouldSend(
  last: Sent | null,
  next: { lat: number; lng: number },
  now: number,
  pace: Pace = NORMAL_PACE,
): boolean {
  if (!last) return true;
  const elapsed = now - last.at;
  if (elapsed < pace.minIntervalMs) return false;
  return metresBetween(last, next) >= pace.minMoveM || elapsed >= pace.keepFreshMs;
}

function toReading(position: GeolocationPosition): LocationReading {
  const { latitude, longitude, accuracy, speed, heading } = position.coords;
  return {
    lat: latitude,
    lng: longitude,
    acc: accuracy,
    ...(speed !== null && Number.isFinite(speed) ? { speed } : {}),
    ...(heading !== null && Number.isFinite(heading) ? { heading } : {}),
    ts: new Date(position.timestamp).toISOString(),
  };
}

/** What friends get when precise location is off: the area's centre, and nothing that narrows it down. */
export function roughly(reading: LocationReading): LocationReading {
  return { ...toArea(reading.lat, reading.lng), acc: reading.acc, ts: reading.ts, approximate: true };
}

/**
 * Watches this phone's location while `enabled` and hands readings to `send`. With `approximate`, only the
 * rough area is sent; this phone still shows its own exact spot. The browser asks for
 * permission the first time. While the live connection is down, the newest reading is kept and sent once it
 * is back (older ones would be ignored anyway). With `saver`, it reads and sends less often and without
 * GPS; if the readings are then too vague to send for a minute, GPS comes back on until saver mode ends.
 */
export function useLocationSharing({
  enabled,
  connected,
  send,
  approximate = false,
  saver = false,
}: {
  enabled: boolean;
  connected: boolean;
  send: (reading: LocationReading) => boolean;
  approximate?: boolean;
  saver?: boolean;
}) {
  // What the browser said; before it says anything, the state is worked out below.
  const [answer, setAnswer] = useState<'on' | 'denied' | null>(null);
  const [you, setYou] = useState<LocationReading | null>(null);
  const lastSent = useRef<Sent | null>(null);
  const pending = useRef<LocationReading | null>(null);
  const sendRef = useRef(send);
  const approximateRef = useRef(approximate);
  const [needGps, setNeedGps] = useState(false);
  const pace: Pace = saver ? { ...SAVER_PACE, highAccuracy: needGps } : NORMAL_PACE;
  const paceRef = useRef(pace);
  useEffect(() => {
    sendRef.current = send;
    approximateRef.current = approximate;
    paceRef.current = pace;
  });
  // GPS stays on for the rest of a saver spell once it was needed; the next spell tries without again.
  const [saverBefore, setSaverBefore] = useState(saver);
  if (saver !== saverBefore) {
    setSaverBefore(saver);
    if (!saver) setNeedGps(false);
  }

  const supported =
    typeof navigator !== 'undefined' && typeof navigator.geolocation?.watchPosition === 'function';

  const highAccuracy = pace.highAccuracy;
  useEffect(() => {
    if (!enabled || !supported) return;
    const geolocation = navigator.geolocation;
    // When this watch last had a reading good enough to send (or started).
    let usableAt = Date.now();
    const watch = geolocation.watchPosition(
      (position) => {
        const reading = toReading(position);
        setAnswer('on');
        setYou(reading);
        const now = Date.now();
        if (reading.acc > MAX_ACCURACY_M) {
          if (!highAccuracy && now - usableAt >= GPS_FALLBACK_MS) setNeedGps(true);
          return;
        }
        usableAt = now;
        if (!shouldSend(lastSent.current, reading, now, paceRef.current)) return;
        const outgoing = approximateRef.current ? roughly(reading) : reading;
        if (sendRef.current(outgoing)) {
          lastSent.current = { lat: reading.lat, lng: reading.lng, at: now };
          pending.current = null;
        } else {
          pending.current = outgoing;
        }
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) setAnswer('denied');
        // A timeout or no fix yet: the watch keeps trying by itself.
      },
      highAccuracy
        ? { enableHighAccuracy: true, maximumAge: 5_000, timeout: 20_000 }
        : { enableHighAccuracy: false, maximumAge: 15_000, timeout: 30_000 },
    );
    return () => geolocation.clearWatch(watch);
  }, [enabled, supported, highAccuracy]);

  // Back online: send the reading kept while offline, if it is still recent enough.
  useEffect(() => {
    const kept = pending.current;
    if (!connected || !kept) return;
    pending.current = null;
    if (Date.now() - Date.parse(kept.ts) > MAX_QUEUED_AGE_MS) return;
    if (sendRef.current(kept)) lastSent.current = { lat: kept.lat, lng: kept.lng, at: Date.now() };
  }, [connected]);

  const sharing: Sharing = !enabled
    ? { kind: 'off' }
    : !supported
      ? { kind: 'unavailable' }
      : answer
        ? { kind: answer }
        : { kind: 'asking' };
  return { sharing, you, saving: enabled && saver };
}
