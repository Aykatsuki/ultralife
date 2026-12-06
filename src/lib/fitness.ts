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
};

export const emptyFitness = (date: string): FitnessDay => ({ date });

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

export const useFitnessDay = (date: string) => useDoc<FitnessDay>('fitness', date, () => emptyFitness(date));
export const useFitnessAll = () => useCollection<FitnessDay>('fitness');
