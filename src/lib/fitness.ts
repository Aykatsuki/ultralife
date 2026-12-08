import { useMemo } from 'react';
import { getDocData, setDocData, useCollection, useDoc } from './data';
import type { Profile } from './types';
import type { SleepNight, SleepStageType, StepSlot } from './ring/protocol';

/* ------------------------------------------------------------------ goals */

export type FitnessGoals = {
  steps: number;
  activeKcal: number;
  activeMin: number;
  sleepHours: number;
  workoutsPerWeek: number;
};

export const defaultFitnessGoals: FitnessGoals = { steps: 10000, activeKcal: 400, activeMin: 30, sleepHours: 8, workoutsPerWeek: 3 };

export function fitnessGoals(p?: Profile | null): FitnessGoals {
  return { ...defaultFitnessGoals, ...(p?.fitnessGoals ?? {}) };
}

/* ------------------------------------------------------------------ types */

export type WorkoutType = 'walk' | 'run' | 'cycle' | 'gym' | 'swim' | 'football' | 'hiit' | 'yoga' | 'other';

export const WORKOUTS: Record<WorkoutType, { label: string; icon: string; met: number }> = {
  walk: { label: 'Walk', icon: 'walk', met: 3.8 },
  run: { label: 'Run', icon: 'speedometer', met: 9.8 },
  cycle: { label: 'Cycle', icon: 'bicycle', met: 7.5 },
  gym: { label: 'Strength', icon: 'barbell', met: 5 },
  swim: { label: 'Swim', icon: 'water', met: 7 },
  football: { label: 'Football', icon: 'football', met: 8 },
  hiit: { label: 'HIIT', icon: 'flash', met: 8.5 },
  yoga: { label: 'Yoga', icon: 'body', met: 2.8 },
  other: { label: 'Other', icon: 'fitness', met: 5 },
};

export type Workout = {
  id: string;
  type: WorkoutType;
  start: number; // epoch ms
  minutes: number;
  kcal: number;
  avgHr?: number;
  maxHr?: number;
  hr?: number[]; // one reading every ~10 s during a live workout (trimmed)
  steps?: number; // counted by the phone during a live workout
  distanceM?: number;
  notes?: string;
  source: 'manual' | 'live';
};

export type Spot = { value: number; at: number };

export type SleepSummary = {
  start: number;
  end: number;
  stages: [SleepStageType, number][];
  total: number; // minutes asleep (excludes awake)
  deep: number;
  light: number;
  rem: number;
  awake: number;
};

export type FitnessDay = {
  date: string;
  steps?: number;
  distanceM?: number;
  kcal?: number;
  activeMin?: number;
  hourly?: number[]; // 24 step totals
  hr?: number[]; // 288 values, every 5 minutes, 0 = none
  restingHr?: number;
  minHr?: number;
  maxHr?: number;
  avgHr?: number;
  hrv?: number[]; // 48 values, every 30 minutes, 0 = none
  hrvAvg?: number;
  stress?: number[]; // 48 values, every 30 minutes, 1–100 (0 = none)
  stressAvg?: number;
  sleep?: SleepSummary;
  spot?: { hr?: Spot; spo2?: Spot; hrv?: Spot; stress?: Spot };
  workouts?: Workout[];
  syncedAt?: number;
  /** Steps counted by the phone itself (hardware step counter / Core Motion). */
  phone?: PhoneActivity;
  /** Data read from Android Health Connect (other apps and wearables). */
  ext?: HealthExtra;
};

export type PhoneActivity = { steps: number; hourly: number[]; distanceM: number; kcal: number; activeMin: number; from?: number; at: number };

export type HealthExtra = {
  at: number;
  steps?: number;
  hourly?: number[];
  distanceM?: number;
  kcal?: number;
  hr?: number[];
  lastHr?: Spot;
  restingHr?: number;
  spo2?: Spot;
  hrv?: Spot;
  hrvAvg?: number;
  sleep?: SleepSummary;
};

export type ActivitySource = 'ring' | 'phone' | 'health';

export const emptyFitness = (date: string): FitnessDay => ({ date });

/**
 * One view of a day from every source: the Flow 1 ring, the phone's own step counter and
 * Health Connect. Steps take the larger count hour by hour (so carrying the phone and wearing
 * the ring never double counts); heart, sleep and blood oxygen prefer the ring and fall back
 * to Health Connect.
 */
export function withSources(day: FitnessDay | null | undefined): (FitnessDay & { source?: ActivitySource }) | null | undefined {
  if (!day || (!day.phone && !day.ext)) return day;
  const ring = { steps: day.steps ?? 0, hourly: day.hourly, distanceM: day.distanceM, kcal: day.kcal, activeMin: day.activeMin };
  const cands: [ActivitySource, { steps: number; hourly?: number[]; distanceM?: number; kcal?: number; activeMin?: number }][] = [['ring', ring]];
  if (day.phone) cands.push(['phone', day.phone]);
  if (day.ext?.steps != null) cands.push(['health', { steps: day.ext.steps, hourly: day.ext.hourly, distanceM: day.ext.distanceM, kcal: day.ext.kcal }]);
  const hourly = new Array(24).fill(0);
  let anyHourly = false;
  for (const [, c] of cands)
    if (c.hourly?.length === 24) {
      anyHourly = true;
      for (let i = 0; i < 24; i++) hourly[i] = Math.max(hourly[i], c.hourly[i] || 0);
    }
  const [source, best] = cands.reduce((a, b) => (b[1].steps > a[1].steps ? b : a));
  const steps = Math.max(best.steps, anyHourly ? hourly.reduce((a, v) => a + v, 0) : 0);
  const scale = best.steps ? steps / best.steps : 1;
  const x = day.ext;
  return {
    ...day,
    steps,
    hourly: anyHourly ? hourly : day.hourly,
    distanceM: Math.round((best.distanceM ?? day.phone?.distanceM ?? 0) * scale) || day.distanceM,
    kcal: Math.round((best.kcal ?? day.phone?.kcal ?? 0) * scale) || day.kcal,
    activeMin: Math.max(day.activeMin ?? 0, day.phone?.activeMin ?? 0),
    source: steps ? source : undefined,
    hr: day.hr?.some((v) => v > 0) ? day.hr : x?.hr ?? day.hr,
    ...(day.hr?.some((v) => v > 0) || !x?.hr ? {} : summariseHr(x.hr)),
    restingHr: day.restingHr ?? x?.restingHr ?? (x?.hr ? summariseHr(x.hr).restingHr : undefined),
    hrvAvg: day.hrvAvg ?? x?.hrvAvg,
    sleep: day.sleep ?? x?.sleep,
    spot: {
      ...day.spot,
      hr: day.spot?.hr ?? x?.lastHr,
      spo2: day.spot?.spo2 ?? x?.spo2,
      hrv: day.spot?.hrv ?? x?.hrv,
    },
  };
}

/* ------------------------------------------------------------------ maths */

export function summariseSteps(slots: StepSlot[], weightKg = 70) {
  const hourly = new Array(24).fill(0);
  let steps = 0;
  let distanceM = 0;
  let kcal = 0;
  let activeMin = 0;
  for (const s of slots) {
    steps += s.steps;
    distanceM += s.distanceM;
    kcal += s.kcal;
    // ~100 steps a minute is brisk walking: count those minutes as exercise
    activeMin += Math.min(15, Math.floor(s.steps / 100));
    hourly[Math.min(23, Math.floor(s.slot / 4))] += s.steps;
  }
  // Some firmware reports calories in other units — fall back to an estimate if it looks wrong.
  const estimate = steps * 0.04 * (weightKg / 70);
  if (steps > 300 && (kcal < estimate * 0.3 || kcal > estimate * 4)) kcal = estimate;
  return { steps, distanceM, kcal: Math.round(kcal), activeMin, hourly };
}

export function summariseHr(values: number[]) {
  const v = values.filter((x) => x >= 30 && x <= 220);
  if (!v.length) return {};
  const sorted = [...v].sort((a, b) => a - b);
  const low = sorted.slice(0, Math.max(3, Math.floor(sorted.length * 0.15)));
  return {
    restingHr: Math.round(low.reduce((a, b) => a + b, 0) / low.length),
    minHr: sorted[0],
    maxHr: sorted[sorted.length - 1],
    avgHr: Math.round(v.reduce((a, b) => a + b, 0) / v.length),
  };
}

export function summariseSleep(n: SleepNight): SleepSummary {
  const sum = (t: SleepStageType) => n.stages.filter(([s]) => s === t).reduce((a, [, m]) => a + m, 0);
  const deep = sum('deep');
  const light = sum('light');
  const rem = sum('rem');
  const awake = sum('awake');
  const total = deep + light + rem || Math.max(0, Math.round((n.end - n.start) / 60000) - awake);
  return { start: n.start, end: n.end, stages: n.stages, total, deep, light, rem, awake };
}

/** 0–100: hitting your sleep goal, enough deep + REM, and little time awake. */
export function sleepScore(s: SleepSummary, goalHours: number) {
  if (!s.total) return 0;
  const duration = Math.min(1, s.total / (goalHours * 60));
  const quality = Math.min(1, (s.deep + s.rem) / s.total / 0.4);
  const restless = Math.min(1, (s.awake / (s.total + s.awake)) * 5);
  return Math.round(100 * (0.6 * duration + 0.3 * quality + 0.1 * (1 - restless)));
}

/** Calories for a workout: heart-rate formula (Keytel 2005) when we have HR + your stats, otherwise MET. */
export function workoutKcal(type: WorkoutType, minutes: number, body: Profile['body'] = {}, avgHr?: number) {
  const w = body.weightKg ?? 70;
  if (avgHr && body.age && body.sex) {
    const perMin =
      body.sex === 'male'
        ? (-55.0969 + 0.6309 * avgHr + 0.1988 * w + 0.2017 * body.age) / 4.184
        : (-20.4022 + 0.4472 * avgHr - 0.1263 * w + 0.074 * body.age) / 4.184;
    if (perMin > 0) return Math.round(perMin * minutes);
  }
  return Math.round((WORKOUTS[type].met * 3.5 * w * minutes) / 200);
}

/** Totals for the activity rings, combining ring data with logged workouts. */
export function dayTotals(day?: FitnessDay | null) {
  const workouts = day?.workouts ?? [];
  const wMin = workouts.reduce((a, w) => a + w.minutes, 0);
  const wKcal = workouts.reduce((a, w) => a + w.kcal, 0);
  return {
    steps: day?.steps ?? 0,
    distanceKm: (day?.distanceM ?? 0) / 1000,
    activeKcal: Math.round((day?.kcal ?? 0) + wKcal),
    activeMin: Math.round((day?.activeMin ?? 0) + wMin),
    workouts,
  };
}

export const fmtDuration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

/**
 * Stress level bands used by QRing-firmware rings (1–100, estimated from heart-rate
 * variability). This is an estimate of physiological stress, not a cortisol measurement.
 */
export function stressLevel(v?: number) {
  if (!v) return null;
  if (v < 30) return { label: 'Relaxed', color: '#30D158' };
  if (v < 60) return { label: 'Normal', color: '#64D2FF' };
  if (v < 80) return { label: 'Medium', color: '#FF9F0A' };
  return { label: 'High', color: '#FF453A' };
}

/* ------------------------------------------------------------------ storage */

const queues = new Map<string, Promise<unknown>>();

/** Merge fields into one day's fitness record (serialised so ring sync and the UI can't clobber each other). */
export function patchFitness(date: string, fn: (d: FitnessDay) => FitnessDay) {
  const prev = queues.get(date) ?? Promise.resolve();
  const next = prev
    .catch(() => {})
    .then(async () => {
      const cur = (await getDocData<FitnessDay>('fitness', date)) ?? emptyFitness(date);
      await setDocData('fitness', date, fn({ ...cur, date }));
    });
  queues.set(date, next);
  return next;
}

/** A day's fitness record with phone, Health Connect and ring data merged (see withSources). */
export function useFitnessDay(date: string) {
  const r = useDoc<FitnessDay>('fitness', date, () => emptyFitness(date));
  const data = useMemo(() => withSources(r.data), [r.data]);
  return { ...r, data };
}

export function useFitnessAll() {
  const r = useCollection<FitnessDay>('fitness');
  const rows = useMemo(() => r.rows.map((d) => withSources(d) as FitnessDay & { id: string }), [r.rows]);
  return { ...r, rows };
}

/** Days in a row (ending today, or yesterday if today isn't done yet) that hit the step goal. */
export function stepStreak(rows: { id: string; steps?: number }[], goal: number, today: string, addDaysFn: (k: string, n: number) => string, liveToday = 0) {
  const by = new Map(rows.map((r) => [r.id, r.steps ?? 0]));
  const hit = (k: string) => Math.max(by.get(k) ?? 0, k === today ? liveToday : 0) >= goal;
  let k = hit(today) ? today : addDaysFn(today, -1);
  let n = 0;
  while (hit(k) && n < 3650) {
    n++;
    k = addDaysFn(k, -1);
  }
  return n;
}
