// Step counting, data merging and the fitness-first dashboard. Run with:  bun test tests/
import { describe, expect, mock, test } from 'bun:test';

mock.module('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
mock.module('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) }, Platform: { OS: 'web' } }));
mock.module('../src/lib/data', () => ({ getDocData: async () => null, setDocData: async () => {}, useCollection: () => ({ rows: [] }), useDoc: () => ({}), listDocs: async () => [], newId: () => 'id' }));

const S = await import('../src/lib/health/stepMath');
const F = await import('../src/lib/fitness');
const D = await import('../src/lib/dashboard');
const DT = await import('../src/lib/dates');

const at = (h: number, m = 0, day = 8) => new Date(2026, 11, day, h, m).getTime();
const BOOT = at(6, 0, 1); // phone booted a week ago

describe('phone step counter → hourly steps', () => {
  test('steps between readings land in the right hours', () => {
    const days = S.binSamples([
      [at(9), 10000, BOOT],
      [at(10), 11200, BOOT],
      [at(10, 30), 13200, BOOT],
    ]);
    const d = days['2026-12-08'];
    expect(d.hourly[9]).toBe(1200);
    expect(d.hourly[10]).toBe(2000);
    expect(d.steps).toBe(3200);
    expect(d.from).toBe(at(9)); // counting started with the first reading
  });

  test('a gap across midnight is split between the two days', () => {
    const days = S.binSamples([
      [at(23, 0, 7), 5000, BOOT],
      [at(1, 0, 8), 5400, BOOT],
    ]);
    expect(days['2026-12-07'].steps).toBe(200);
    expect(days['2026-12-08'].steps).toBe(200);
  });

  test('after a reboot the counter restarts from zero at boot time', () => {
    const boot2 = at(12);
    const days = S.binSamples([
      [at(9), 8000, BOOT],
      [at(11), 9000, BOOT],
      [at(13), 600, boot2],
    ]);
    const d = days['2026-12-08'];
    expect(d.steps).toBe(1000 + 600);
    expect(d.hourly[12]).toBe(600);
  });

  test('impossible jumps are ignored', () => {
    const days = S.binSamples([
      [at(9), 1000, BOOT],
      [at(9, 1), 50000, BOOT],
    ]);
    expect(days['2026-12-08']?.steps ?? 0).toBe(0);
  });

  test('a phone that booted today counts everything since boot', () => {
    const boot = at(7);
    const days = S.binSamples([[at(8), 900, boot]]);
    expect(days['2026-12-08'].steps).toBe(900);
    expect(days['2026-12-08'].from).toBeUndefined();
  });

  test('distance and calories from steps', () => {
    expect(S.stepsToMetres(1000, 180)).toBe(747);
    expect(S.stepsToMetres(1000)).toBe(760);
    expect(S.stepsToKcal(1000, 70)).toBe(40);
  });
});

describe('merging ring, phone and Health Connect', () => {
  const hourly = (h: number, n: number) => {
    const a = new Array(24).fill(0);
    a[h] = n;
    return a;
  };

  test('steps take the larger count each hour (no double counting)', () => {
    const day = F.withSources({
      date: '2026-12-08',
      steps: 3000,
      hourly: hourly(9, 3000),
      phone: { steps: 4500, hourly: [...hourly(9, 2500)].map((v, i) => (i === 14 ? 2000 : v)), distanceM: 3400, kcal: 180, activeMin: 20, at: 0 },
    })!;
    expect(day.steps).toBe(3000 + 2000);
    expect(day.hourly![9]).toBe(3000);
    expect(day.hourly![14]).toBe(2000);
    expect(day.source).toBe('phone');
  });

  test('heart rate and sleep prefer the ring, then Health Connect', () => {
    const hr = new Array(288).fill(0);
    hr[100] = 62;
    hr[101] = 70;
    const sleep = { start: 1, end: 2, stages: [['deep', 60]] as any, total: 60, deep: 60, light: 0, rem: 0, awake: 0 };
    const fromHc = F.withSources({ date: 'd', ext: { at: 0, hr, restingHr: 55, sleep, spo2: { value: 97, at: 1 } } })!;
    expect(fromHc.hr).toBe(hr);
    expect(fromHc.restingHr).toBe(55);
    expect(fromHc.sleep).toBe(sleep);
    expect(fromHc.spot?.spo2?.value).toBe(97);
    expect(fromHc.maxHr).toBe(70);

    const ringHr = new Array(288).fill(0);
    ringHr[5] = 80;
    const both = F.withSources({ date: 'd', hr: ringHr, restingHr: 58, ext: { at: 0, hr, restingHr: 55 } })!;
    expect(both.hr).toBe(ringHr);
    expect(both.restingHr).toBe(58);
  });

  test('days with only ring data are untouched', () => {
    const d = { date: 'd', steps: 10 };
    expect(F.withSources(d)).toBe(d);
  });

  test('step streak counts goal days ending today (or yesterday)', () => {
    const today = '2026-12-08';
    const rows = [
      { id: '2026-12-05', steps: 12000 },
      { id: '2026-12-06', steps: 10500 },
      { id: '2026-12-07', steps: 10001 },
      { id: '2026-12-08', steps: 400 },
    ];
    expect(F.stepStreak(rows, 10000, today, DT.addDays)).toBe(3);
    expect(F.stepStreak(rows, 10000, today, DT.addDays, 10200)).toBe(4);
    expect(F.stepStreak(rows, 20000, today, DT.addDays)).toBe(0);
  });
});

describe('fitness-first dashboard', () => {
  test('new default layout leads with fitness and every size is valid', () => {
    const items = D.sanitize(D.DEFAULT_LAYOUT);
    expect(items[0].type).toBe('steps');
    expect(items.map((i) => i.type)).toContain('workout');
    for (const it of items) expect(D.WIDGET_INFO[it.type].sizes).toContain(it.size);
  });

  test('older saved layouts gain the fitness widgets once, keeping the user’s own order', () => {
    const old = [
      { id: 'todo', type: 'todo', size: 'wide' },
      { id: 'prayer', type: 'prayer', size: 'strip' },
    ] as any;
    const out = D.migrateLayout(old, 2);
    expect(out.map((i) => i.type)).toEqual(['steps', 'workout', 'todo', 'prayer', 'week']);
    expect(D.migrateLayout(out, D.LAYOUT_VERSION)).toBe(out);
    // a user who already has a steps widget doesn't get a second one
    expect(D.migrateLayout([{ id: 's', type: 'steps', size: 'small' }] as any, 2).filter((i) => i.type === 'steps').length).toBe(1);
  });

  test('new layout packs without overlaps', () => {
    const { slots } = D.pack(D.DEFAULT_LAYOUT, 100, 43, 14);
    const r = Object.values(slots);
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++) {
        const a = r[i], b = r[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
  });
});
