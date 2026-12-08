import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { Pedometer } from 'expo-sensors';
import { addDays, fromKey, todayKey } from '../dates';
import { FitnessDay, HealthExtra, patchFitness, PhoneActivity } from '../fitness';
import { binSamples, dayFromHourly, PhoneDay, Sample, stepsToKcal, stepsToMetres } from './stepMath';
import { connectHealthConnect, grantedTypes, healthConnectStatus, HcStatus, openHealthConnect, readHealthDay } from './healthConnect';

/**
 * Health sync: counts steps with the phone itself and (on Android) reads Health Connect, then
 * stores both on each day's fitness record next to the ring's data. See withSources() for how
 * the three are combined.
 */

export type PhoneStatus = 'checking' | 'unavailable' | 'off' | 'denied' | 'counting';

export type HealthState = {
  phone: PhoneStatus;
  /** Steps the phone has counted today up to its last reading, plus live steps since. */
  phoneToday: number;
  /** When counting started today, if the app was installed today. */
  from?: number;
  hc: HcStatus | 'off' | 'on';
  hcTypes: number;
  lastSync?: number;
};

let state: HealthState = { phone: 'checking', phoneToday: 0, hc: 'off', hcTypes: 0 };
const subs = new Set<() => void>();
function set(p: Partial<HealthState>) {
  state = { ...state, ...p };
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const getHealth = () => state;
export const useHealth = () => useSyncExternalStore(subscribe, getHealth, getHealth);

type StepsNative = { isAvailable(): boolean; start(): Promise<number[] | null>; sample(): Promise<number[] | null>; getSamples(): Sample[] };
const native: StepsNative | null = Platform.OS === 'android' ? requireOptionalNativeModule<StepsNative>('UlSteps') : null;

let body: { weightKg?: number; heightCm?: number } = {};
const written = new Map<string, string>();
const DAYS_BACK = 7;
const ASKED = 'ul:health:asked';
const HC_ON = 'ul:health:hc';

/* ------------------------------------------------------------------ phone steps */

async function writePhone(date: string, d: PhoneDay) {
  const sig = `p${d.steps}|${d.activeMin}|${d.from ?? ''}`;
  if (written.get(date) === sig) return;
  written.set(date, sig);
  const activity: PhoneActivity = {
    steps: d.steps,
    hourly: d.hourly,
    distanceM: stepsToMetres(d.steps, body.heightCm),
    kcal: stepsToKcal(d.steps, body.weightKg),
    activeMin: d.activeMin,
    from: d.from,
    at: Date.now(),
  };
  await patchFitness(date, (f: FitnessDay) => ({ ...f, phone: activity }));
}

let base = 0; // phone steps today at the last reading
let live = 0; // steps since then, from the live sensor
let lastLive = 0;
let watch: { remove(): void } | null = null;

function startLive() {
  watch?.remove();
  live = 0;
  try {
    watch = Pedometer.watchStepCount((r) => {
      live = r.steps;
      // at most one UI update a second while walking
      const now = Date.now();
      if (now - lastLive < 1000) return;
      lastLive = now;
      set({ phoneToday: base + live });
    });
  } catch {
    watch = null;
  }
}

async function readAndroid(sampleNow: boolean) {
  if (!native) return;
  if (sampleNow) await native.sample().catch(() => null);
  const days = binSamples(native.getSamples() ?? []);
  const today = todayKey();
  for (let i = 0; i < DAYS_BACK; i++) {
    const k = addDays(today, -i);
    if (days[k]) await writePhone(k, days[k]);
  }
  base = days[today]?.steps ?? 0;
  set({ from: days[today]?.from });
}

let iosHistoryDone = false;
async function hourlyIos(key: string) {
  const start = fromKey(key).getTime();
  const now = Date.now();
  const hours = await Promise.all(
    [...Array(24)].map(async (_, h) => {
      const a = start + h * 3600000;
      if (a >= now) return 0;
      try {
        return (await Pedometer.getStepCountAsync(new Date(a), new Date(Math.min(a + 3600000, now)))).steps;
      } catch {
        return 0;
      }
    }),
  );
  return dayFromHourly(hours);
}

async function readIos() {
  const today = todayKey();
  const d = await hourlyIos(today);
  await writePhone(today, d);
  base = d.steps;
  if (!iosHistoryDone) {
    iosHistoryDone = true;
    for (let i = 1; i < DAYS_BACK; i++) {
      const k = addDays(today, -i);
      const p = await hourlyIos(k);
      if (p.steps) await writePhone(k, p);
    }
  }
}

let busy: Promise<void> | null = null;
/** Re-reads the phone's step counter (and Health Connect) and saves the results. */
export function refreshHealth(sampleNow = true): Promise<void> {
  if (busy) return busy;
  busy = (async () => {
    try {
      if (state.phone === 'counting') {
        if (Platform.OS === 'android') await readAndroid(sampleNow);
        else if (Platform.OS === 'ios') await readIos();
        startLive();
        set({ phoneToday: base, lastSync: Date.now() });
      }
      if (state.hc === 'on') await syncHealthConnect();
    } catch (e) {
      console.warn('health refresh failed', e);
    } finally {
      busy = null;
    }
  })();
  return busy;
}

/** Checks (and, if `ask`, requests) motion permission and starts counting. */
export async function enablePhoneSteps(ask: boolean): Promise<PhoneStatus> {
  let status: PhoneStatus = 'unavailable';
  try {
    const supported = Platform.OS === 'android' ? !!native?.isAvailable() : Platform.OS === 'ios' ? await Pedometer.isAvailableAsync() : false;
    if (supported) {
      let perm = await Pedometer.getPermissionsAsync();
      if (!perm.granted && ask && perm.canAskAgain !== false) perm = await Pedometer.requestPermissionsAsync();
      status = perm.granted ? 'counting' : perm.canAskAgain === false || ask ? 'denied' : 'off';
    }
  } catch {
    status = 'unavailable';
  }
  set({ phone: status });
  if (status === 'counting') {
    if (native) await native.start().catch(() => null);
    await refreshHealth(false);
  }
  return status;
}

/* ------------------------------------------------------------------ Health Connect */

let hcLast = 0;
async function syncHealthConnect(force = false) {
  if (!force && Date.now() - hcLast < 5 * 60000) return;
  hcLast = Date.now();
  const granted = await grantedTypes();
  set({ hcTypes: granted.size });
  if (!granted.size) return;
  const today = todayKey();
  for (let i = 0; i < (force ? DAYS_BACK : 2); i++) {
    const k = addDays(today, -i);
    const ext = await readHealthDay(fromKey(k).getTime(), granted);
    if (!ext) continue;
    const { at, ...rest } = ext;
    const sig = 'h' + JSON.stringify(rest);
    if (written.get('hc:' + k) === sig) continue;
    written.set('hc:' + k, sig);
    const empty = !Object.keys(rest).length;
    await patchFitness(k, (f: FitnessDay) => {
      const { ext: _old, ...rest } = f;
      return empty ? rest : { ...rest, ext: ext as HealthExtra };
    });
  }
}

export async function connectHealth(): Promise<number> {
  const n = await connectHealthConnect();
  if (n > 0) {
    await AsyncStorage.setItem(HC_ON, '1');
    set({ hc: 'on' });
    await syncHealthConnect(true);
  }
  return n;
}

export async function disconnectHealth() {
  await AsyncStorage.removeItem(HC_ON);
  set({ hc: 'off', hcTypes: 0 });
  openHealthConnect();
}

export { openHealthConnect };

/* ------------------------------------------------------------------ app hook */

/** Mounted once while signed in: starts counting, refreshes on resume and every few minutes. */
export function useHealthAutoSync(profileBody?: { weightKg?: number; heightCm?: number }) {
  body = profileBody ?? {};
  useEffect(() => {
    let alive = true;
    (async () => {
      const hcStatus = await healthConnectStatus();
      const hcOn = hcStatus === 'available' && (await AsyncStorage.getItem(HC_ON)) === '1';
      if (!alive) return;
      set({ hc: hcOn ? 'on' : hcStatus === 'available' ? 'off' : hcStatus });
      const asked = await AsyncStorage.getItem(ASKED);
      if (!asked) await AsyncStorage.setItem(ASKED, '1');
      await enablePhoneSteps(!asked);
      if (hcOn) syncHealthConnect(true).catch(() => {});
    })();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshHealth(true);
    }, 3 * 60000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshHealth(true);
      else {
        watch?.remove();
        watch = null;
      }
    });
    return () => {
      alive = false;
      clearInterval(timer);
      sub.remove();
      watch?.remove();
      watch = null;
    };
  }, []);
}

/** Live step count for today: the larger of the ring's live counter and the phone's. */
export function useLivePhoneSteps() {
  return useSyncExternalStore(subscribe, () => state.phoneToday, () => state.phoneToday);
}
