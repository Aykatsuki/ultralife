import { Platform } from 'react-native';
import type { SleepStageType } from '../ring/protocol';
import type { HealthExtra } from '../fitness';

/**
 * Android Health Connect: reads steps, heart rate, sleep, blood oxygen and HRV recorded by
 * other apps and wearables (Samsung Health, Google Fit, Fitbit, Galaxy Watch, Oura…).
 * Loaded lazily so the web build and Expo Go never touch the native module.
 */

let lib: any | null | undefined;
function hc(): any | null {
  if (lib !== undefined) return lib;
  lib = null;
  if (Platform.OS !== 'android') return lib;
  try {
    lib = require('react-native-health-connect');
  } catch {
    lib = null;
  }
  return lib;
}

const TYPES = ['Steps', 'Distance', 'ActiveCaloriesBurned', 'HeartRate', 'RestingHeartRate', 'HeartRateVariabilityRmssd', 'OxygenSaturation', 'SleepSession'] as const;
type HcType = (typeof TYPES)[number];

export type HcStatus = 'unsupported' | 'not-installed' | 'update-required' | 'available';

let initialised = false;
async function init(): Promise<HcStatus> {
  const m = hc();
  if (!m) return 'unsupported';
  try {
    const s = await m.getSdkStatus();
    if (s === 1) return 'not-installed';
    if (s === 2) return 'update-required';
    if (!initialised) initialised = await m.initialize();
    return initialised ? 'available' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export const healthConnectStatus = init;

/** Which record types the user has let UltraLife read. */
export async function grantedTypes(): Promise<Set<HcType>> {
  if ((await init()) !== 'available') return new Set();
  try {
    const list: { accessType: string; recordType: HcType }[] = await hc().getGrantedPermissions();
    return new Set(list.filter((p) => p.accessType === 'read').map((p) => p.recordType));
  } catch {
    return new Set();
  }
}

/** Shows Health Connect's own permission screen. Returns how many types were granted. */
export async function connectHealthConnect(): Promise<number> {
  const status = await init();
  if (status !== 'available') throw new Error(status === 'not-installed' ? 'Install Health Connect from the Play Store first.' : status === 'update-required' ? 'Update Health Connect from the Play Store first.' : 'Health Connect is not available on this phone.');
  const granted = await hc().requestPermission(TYPES.map((recordType) => ({ accessType: 'read', recordType })));
  return Array.isArray(granted) ? granted.length : 0;
}

export function openHealthConnect() {
  try {
    hc()?.openHealthConnectSettings();
  } catch {}
}

/* ------------------------------------------------------------------ reading */

const iso = (t: number) => new Date(t).toISOString();
const between = (a: number, b: number) => ({ operator: 'between', startTime: iso(a), endTime: iso(b) });

async function readAll(type: HcType, a: number, b: number): Promise<any[]> {
  const out: any[] = [];
  let pageToken: string | undefined;
  for (let i = 0; i < 10; i++) {
    const res = await hc().readRecords(type, { timeRangeFilter: between(a, b), pageSize: 1000, pageToken });
    out.push(...(res?.records ?? []));
    pageToken = res?.pageToken;
    if (!pageToken) break;
  }
  return out;
}

const HC_STAGE: Record<number, SleepStageType | undefined> = { 1: 'awake', 2: 'light', 3: 'awake', 4: 'light', 5: 'deep', 6: 'rem', 7: 'awake' };

/** Reads one local day (midnight → midnight, plus last night's sleep) from Health Connect. */
export async function readHealthDay(dayStart: number, granted: Set<HcType>): Promise<HealthExtra | null> {
  if (!granted.size || (await init()) !== 'available') return null;
  const m = hc();
  const dayEnd = dayStart + 24 * 3600000;
  const now = Date.now();
  const end = Math.min(dayEnd, now);
  const out: HealthExtra = { at: now };
  const safe = async (fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      console.warn('health connect read failed', e);
    }
  };

  if (granted.has('Steps'))
    await safe(async () => {
      // Aggregated per hour so Health Connect removes double counting between phone and watch.
      const buckets = await m.aggregateGroupByDuration({ recordType: 'Steps', timeRangeFilter: between(dayStart, end), timeRangeSlicer: { duration: 'HOURS', length: 1 } });
      const hourly = new Array(24).fill(0);
      for (const b of buckets ?? []) {
        const h = new Date(b.startTime).getHours();
        hourly[h] += b.result?.COUNT_TOTAL ?? 0;
      }
      out.hourly = hourly;
      out.steps = hourly.reduce((a, v) => a + v, 0);
    });
  if (granted.has('Distance'))
    await safe(async () => {
      const r = await m.aggregateRecord({ recordType: 'Distance', timeRangeFilter: between(dayStart, end) });
      if (r?.DISTANCE?.inMeters) out.distanceM = Math.round(r.DISTANCE.inMeters);
    });
  if (granted.has('ActiveCaloriesBurned'))
    await safe(async () => {
      const r = await m.aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter: between(dayStart, end) });
      if (r?.ACTIVE_CALORIES_TOTAL?.inKilocalories) out.kcal = Math.round(r.ACTIVE_CALORIES_TOTAL.inKilocalories);
    });
  if (granted.has('HeartRate'))
    await safe(async () => {
      const recs = await readAll('HeartRate', dayStart, end);
      const sum = new Array(288).fill(0);
      const n = new Array(288).fill(0);
      let last: { value: number; at: number } | undefined;
      for (const r of recs)
        for (const s of r.samples ?? []) {
          const t = new Date(s.time).getTime();
          const slot = Math.floor((t - dayStart) / 300000);
          if (slot < 0 || slot >= 288 || !(s.beatsPerMinute > 25 && s.beatsPerMinute < 230)) continue;
          sum[slot] += s.beatsPerMinute;
          n[slot]++;
          if (!last || t > last.at) last = { value: Math.round(s.beatsPerMinute), at: t };
        }
      if (n.some((x) => x)) {
        out.hr = sum.map((v, i) => (n[i] ? Math.round(v / n[i]) : 0));
        out.lastHr = last;
      }
    });
  if (granted.has('RestingHeartRate'))
    await safe(async () => {
      const recs = await readAll('RestingHeartRate', dayStart, end);
      const latest = recs.sort((a, b) => +new Date(b.time) - +new Date(a.time))[0];
      if (latest?.beatsPerMinute) out.restingHr = Math.round(latest.beatsPerMinute);
    });
  if (granted.has('OxygenSaturation'))
    await safe(async () => {
      const recs = await readAll('OxygenSaturation', dayStart, end);
      const latest = recs.sort((a, b) => +new Date(b.time) - +new Date(a.time))[0];
      if (latest?.percentage) out.spo2 = { value: Math.round(latest.percentage), at: +new Date(latest.time) };
    });
  if (granted.has('HeartRateVariabilityRmssd'))
    await safe(async () => {
      const recs = await readAll('HeartRateVariabilityRmssd', dayStart, end);
      if (recs.length) {
        const sorted = recs.sort((a, b) => +new Date(b.time) - +new Date(a.time));
        out.hrv = { value: Math.round(sorted[0].heartRateVariabilityMillis), at: +new Date(sorted[0].time) };
        out.hrvAvg = Math.round(recs.reduce((a, r) => a + r.heartRateVariabilityMillis, 0) / recs.length);
      }
    });
  if (granted.has('SleepSession'))
    await safe(async () => {
      // the night that ends on this day: from 6 pm the evening before to 2 pm
      const recs = await readAll('SleepSession', dayStart - 6 * 3600000, Math.min(dayStart + 14 * 3600000, now));
      const s = recs.filter((r) => +new Date(r.endTime) > dayStart).sort((a, b) => +new Date(b.endTime) - +new Date(a.endTime))[0];
      if (!s) return;
      const start = +new Date(s.startTime);
      const stop = +new Date(s.endTime);
      const stages: [SleepStageType, number][] = [];
      const list = [...(s.stages ?? [])].sort((a, b) => +new Date(a.startTime) - +new Date(b.startTime));
      for (const st of list) {
        const type = HC_STAGE[st.stage];
        const min = Math.round((+new Date(st.endTime) - +new Date(st.startTime)) / 60000);
        if (!type || min <= 0) continue;
        const prev = stages[stages.length - 1];
        if (prev && prev[0] === type) prev[1] += min;
        else stages.push([type, min]);
      }
      if (!stages.length) stages.push(['light', Math.round((stop - start) / 60000)]);
      const sum = (t: SleepStageType) => stages.filter(([x]) => x === t).reduce((a, [, v]) => a + v, 0);
      const deep = sum('deep');
      const light = sum('light');
      const rem = sum('rem');
      const awake = sum('awake');
      out.sleep = { start, end: stop, stages, total: deep + light + rem, deep, light, rem, awake };
    });
  return out;
}
