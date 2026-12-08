import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { CalculationMethod, Coordinates, HighLatitudeRule, Madhab as AdhanMadhab, PrayerTimes, Qibla } from 'adhan';
import type { CalcMethodId, Madhab } from './types';

export type PrayerName = 'Fajr' | 'Sunrise' | 'Zuhr' | 'Asr' | 'Maghrib' | 'Isha';
export const FIVE: PrayerName[] = ['Fajr', 'Zuhr', 'Asr', 'Maghrib', 'Isha'];

export const METHODS: { id: CalcMethodId; label: string }[] = [
  { id: 'MoonsightingCommittee', label: 'Moonsighting Committee (UK default)' },
  { id: 'MuslimWorldLeague', label: 'Muslim World League' },
  { id: 'NorthAmerica', label: 'ISNA (North America)' },
  { id: 'Egyptian', label: 'Egyptian General Authority' },
  { id: 'Karachi', label: 'University of Islamic Sciences, Karachi' },
  { id: 'UmmAlQura', label: 'Umm al-Qura, Makkah' },
  { id: 'Dubai', label: 'Dubai' },
  { id: 'Turkey', label: 'Diyanet, Turkey' },
  { id: 'Singapore', label: 'Singapore' },
];

export type Coords = { latitude: number; longitude: number; city?: string };
export type DayTimes = Record<PrayerName, Date>;

function params(method: CalcMethodId, madhab: Madhab, coords: Coordinates) {
  const p = (CalculationMethod as any)[method]?.() ?? CalculationMethod.MoonsightingCommittee();
  p.madhab = madhab === 'hanafi' ? AdhanMadhab.Hanafi : AdhanMadhab.Shafi;
  // UK latitudes have very short nights in summer; this keeps Fajr/Isha sensible.
  if (Math.abs(coords.latitude) > 48) p.highLatitudeRule = HighLatitudeRule.SeventhOfTheNight;
  return p;
}

// The countdowns tick every second; the times only change once a day, so remember them.
const timesCache = new Map<string, DayTimes>();

export function timesFor(date: Date, c: Coords, method: CalcMethodId, madhab: Madhab): DayTimes {
  const k = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}|${c.latitude.toFixed(4)}|${c.longitude.toFixed(4)}|${method}|${madhab}`;
  const hit = timesCache.get(k);
  if (hit) return hit;
  const coords = new Coordinates(c.latitude, c.longitude);
  const pt = new PrayerTimes(coords, date, params(method, madhab, coords));
  const out = { Fajr: pt.fajr, Sunrise: pt.sunrise, Zuhr: pt.dhuhr, Asr: pt.asr, Maghrib: pt.maghrib, Isha: pt.isha };
  if (timesCache.size > 200) timesCache.clear();
  timesCache.set(k, out);
  return out;
}

/** The next of the five daily prayers after `now` (rolls into tomorrow after Isha). */
export function nextPrayer(now: Date, c: Coords, method: CalcMethodId, madhab: Madhab): { name: PrayerName; time: Date; current: PrayerName | null } {
  const today = timesFor(now, c, method, madhab);
  let current: PrayerName | null = null;
  for (const n of FIVE) if (today[n] <= now) current = n;
  for (const n of FIVE) if (today[n] > now) return { name: n, time: today[n], current };
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  return { name: 'Fajr', time: timesFor(tomorrow, c, method, madhab).Fajr, current: 'Isha' };
}

export function qiblaBearing(c: Coords): number {
  return Qibla(new Coordinates(c.latitude, c.longitude));
}

/** "2 hours and 15 minutes" */
export function countdown(ms: number): string {
  const totalMin = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  const hs = h ? `${h} hour${h === 1 ? '' : 's'}` : '';
  const mstr = `${m} minute${m === 1 ? '' : 's'}`;
  if (h && m) return `${hs} and ${mstr}`;
  return h ? hs : mstr;
}

/** Ticking clock-style countdown, e.g. "4:21:05" (use with tabular figures). */
export function clockCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${h}:${two(m)}:${two(sec)}`;
}

/** "2h 15m" */
export function shortCountdown(ms: number): string {
  const totalMin = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Smallest signed difference between two bearings, in degrees (-180..180). */
export const angleDiff = (a: number, b: number) => ((a - b + 540) % 360) - 180;

/* ---------- shared location store (one permission prompt for the whole app) ---------- */

const LOC_KEY = 'ul:lastLocation';
let current: Coords | null = null;
let status: 'idle' | 'loading' | 'denied' | 'ready' | 'error' = 'idle';
const subs = new Set<() => void>();
const notify = () => subs.forEach((s) => s());

export async function refreshLocation(force = false) {
  if (status === 'loading' || (status === 'ready' && !force)) return;
  status = 'loading';
  notify();
  try {
    if (!current) {
      const cached = await AsyncStorage.getItem(LOC_KEY);
      if (cached) {
        current = JSON.parse(cached);
        notify();
      }
    }
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      status = current ? 'ready' : 'denied';
      return notify();
    }
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 })) ||
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const next: Coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    try {
      const [place] = await Location.reverseGeocodeAsync(next);
      next.city = place?.city || place?.subregion || place?.region || undefined;
    } catch {}
    current = next;
    status = 'ready';
    AsyncStorage.setItem(LOC_KEY, JSON.stringify(next)).catch(() => {});
  } catch (e) {
    status = current ? 'ready' : 'error';
  }
  notify();
}

export function useLocation() {
  const [, force] = useState(0);
  useEffect(() => {
    const s = () => force((n) => n + 1);
    subs.add(s);
    refreshLocation();
    return () => {
      subs.delete(s);
    };
  }, []);
  return { coords: current, status, refresh: () => refreshLocation(true) };
}

/** Re-render every `ms` (and when the app returns to the foreground). */
export function useNow(ms = 30000, active = true) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = setInterval(() => {
      if (AppState.currentState === 'active') setNow(new Date());
    }, ms);
    const s = AppState.addEventListener('change', (st) => st === 'active' && setNow(new Date()));
    return () => {
      clearInterval(id);
      s.remove();
    };
  }, [ms, active]);
  return now;
}
