import { useEffect, useState } from 'react';

/** How often this phone reads and sends its location. */
export type Pace = {
  /** Never two sends closer together than this; the server refuses more than one per 2 seconds. */
  minIntervalMs: number;
  /** Standing still, a reading goes out this often anyway, so friends don't see the dot go stale (60 s). */
  keepFreshMs: number;
  /** Moving less than this between readings counts as standing still. */
  minMoveM: number;
  /** GPS; without it the phone uses Wi-Fi and the mobile network, which costs far less battery. */
  highAccuracy: boolean;
};

export const NORMAL_PACE: Pace = {
  minIntervalMs: 2_000,
  keepFreshMs: 15_000,
  minMoveM: 10,
  highAccuracy: true,
};

/** Battery saver: well inside the 60 seconds after which friends see the dot as stale. */
export const SAVER_PACE: Pace = {
  minIntervalMs: 10_000,
  keepFreshMs: 30_000,
  minMoveM: 25,
  highAccuracy: false,
};

/** Below this level, and not charging, counts as a low battery. */
export const LOW_BATTERY = 0.2;

/** Readings too vague to send for this long, without GPS, turn GPS back on. */
export const GPS_FALLBACK_MS = 60_000;

type BatteryManager = EventTarget & { level: number; charging: boolean };
type WithBattery = Navigator & { getBattery?: () => Promise<BatteryManager> };

/** Whether saver mode applies right now: the setting is on, and the battery is low or the app is hidden. */
export function saverApplies(
  on: boolean,
  battery: { level: number; charging: boolean } | null,
  hidden: boolean,
) {
  if (!on) return false;
  if (hidden) return true;
  return battery !== null && !battery.charging && battery.level < LOW_BATTERY;
}

/**
 * Whether the phone should save battery now. Follows the battery where the browser tells it (Chrome, Edge,
 * Samsung Internet; not Safari or Firefox) and whether the app is in the background.
 */
export function useBatterySaver(on: boolean): boolean {
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);

  useEffect(() => {
    if (!on) return;
    const onVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    onVisibility();

    let manager: BatteryManager | null = null;
    let stopped = false;
    const read = () => manager && setBattery({ level: manager.level, charging: manager.charging });
    const getBattery = (navigator as WithBattery).getBattery;
    if (typeof getBattery === 'function') {
      getBattery
        .call(navigator)
        .then((found) => {
          if (stopped) return;
          manager = found;
          read();
          found.addEventListener('levelchange', read);
          found.addEventListener('chargingchange', read);
        })
        .catch(() => {
          // Not allowed here (some browsers block it): only the background rule applies.
        });
    }
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', onVisibility);
      manager?.removeEventListener('levelchange', read);
      manager?.removeEventListener('chargingchange', read);
    };
  }, [on]);

  return saverApplies(on, battery, hidden);
}
