/**
 * Turns readings of the phone's hardware step counter into steps per hour.
 *
 * Android's step counter is a running total since the phone last booted. We store a reading
 * [time, total, bootTime] every ~15 minutes (and whenever the app opens). Steps between two
 * readings are spread evenly over that gap and dropped into hourly buckets in local time.
 * After a reboot the counter restarts from zero at the boot time.
 */

export type Sample = [t: number, total: number, boot: number];

export type PhoneDay = {
  steps: number;
  hourly: number[]; // 24 buckets, local time
  activeMin: number;
  /** When counting started on this day (first reading), if it started after midnight. */
  from?: number;
};

const HOUR = 3600000;
/** Faster than ~4 steps a second for a whole interval is a sensor glitch, not walking. */
const MAX_PER_MIN = 240;
/** Boot times are worked out from two clocks, so allow some jitter when comparing them. */
const SAME_BOOT_MS = 120000;

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKeyOf = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

function startOfHour(t: number) {
  const d = new Date(t);
  d.setMinutes(0, 0, 0);
  return d.getTime();
}

export function binSamples(samples: Sample[]): Record<string, PhoneDay> {
  const days: Record<string, PhoneDay> = {};
  const day = (key: string) => (days[key] ??= { steps: 0, hourly: new Array(24).fill(0), activeMin: 0 });

  const spread = (t0: number, t1: number, steps: number) => {
    if (steps <= 0 || t1 <= t0) return;
    const minutes = (t1 - t0) / 60000;
    if (steps / Math.max(1, minutes) > MAX_PER_MIN) return;
    // brisk walking is ~100+ steps a minute; count those minutes as exercise
    const active = Math.min(minutes, steps / 110) * (minutes <= 30 ? 1 : 0.6);
    let a = t0;
    while (a < t1) {
      const b = Math.min(t1, startOfHour(a) + HOUR);
      const share = ((b - a) / (t1 - t0));
      const d = day(dayKeyOf(a));
      d.hourly[new Date(a).getHours()] += steps * share;
      d.activeMin += active * share;
      a = b;
    }
  };

  const sorted = [...samples].filter((s) => Array.isArray(s) && s.length >= 3 && isFinite(s[0]) && isFinite(s[1])).sort((a, b) => a[0] - b[0]);
  let prev: Sample | null = null;
  for (const s of sorted) {
    if (!prev) {
      // First reading ever: counting starts now (unless the phone booted today, then we know everything since boot).
      if (dayKeyOf(s[2]) === dayKeyOf(s[0]) && s[2] < s[0]) spread(s[2], s[0], s[1]);
      else day(dayKeyOf(s[0])).from = s[0];
      prev = s;
      continue;
    }
    const sameBoot = Math.abs(s[2] - prev[2]) < SAME_BOOT_MS && s[1] >= prev[1];
    if (sameBoot) spread(prev[0], s[0], s[1] - prev[1]);
    else spread(Math.max(s[2], prev[0]), s[0], s[1]); // rebooted: counter restarted at boot
    prev = s;
  }

  for (const d of Object.values(days)) {
    d.hourly = d.hourly.map((v) => Math.round(v));
    d.steps = d.hourly.reduce((a, b) => a + b, 0);
    d.activeMin = Math.round(d.activeMin);
  }
  return days;
}

/** Hourly step counts from per-hour queries (iOS CoreMotion), to the same shape. */
export function dayFromHourly(hourly: number[]): PhoneDay {
  const h = hourly.map((v) => Math.max(0, Math.round(v || 0)));
  return { steps: h.reduce((a, b) => a + b, 0), hourly: h, activeMin: Math.round(h.reduce((a, v) => a + Math.min(60, v / 110), 0)) };
}

/** Walking distance from steps: stride ≈ 41.5% of height (or 0.76 m if unknown). */
export const stepsToMetres = (steps: number, heightCm?: number) => Math.round(steps * (heightCm ? (heightCm * 0.415) / 100 : 0.76));

/** Walking calories from steps, scaled by body weight (≈0.04 kcal a step at 70 kg). */
export const stepsToKcal = (steps: number, weightKg?: number) => Math.round(steps * 0.04 * ((weightKg ?? 70) / 70));
