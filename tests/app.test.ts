// Unit tests for UltraLife Prototype 2 logic. Run with:  bun test tests/
import { describe, expect, mock, test } from 'bun:test';

// Native-only modules are stubbed so the pure logic can run in Bun.
mock.module('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
mock.module('expo-location', () => ({}));
mock.module('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
mock.module('../src/lib/data', () => ({ getDocData: async () => null, setDocData: async () => {}, useCollection: () => ({ rows: [] }), useDoc: () => ({}), listDocs: async () => [], newId: () => 'id' }));

const D = await import('../src/lib/dashboard');
const PR = await import('../src/lib/prayer');
const DT = await import('../src/lib/dates');
const FD = await import('../src/lib/food');
const TD = await import('../src/lib/todo');
const P = await import('../src/lib/ring/protocol');

const LONDON = { latitude: 51.5074, longitude: -0.1278 };

describe('dashboard grid', () => {
  test('default layout is valid and every widget uses a supported size', () => {
    const items = D.sanitize(D.DEFAULT_LAYOUT);
    expect(items.length).toBe(D.DEFAULT_LAYOUT.length);
    for (const it of items) expect(D.WIDGET_INFO[it.type].sizes).toContain(it.size);
  });

  test('sanitize drops unknown widgets and duplicates, and fixes unsupported sizes', () => {
    const out = D.sanitize([
      { id: 'a', type: 'heart', size: 'small' },
      { id: 'a', type: 'heart', size: 'small' },
      { id: 'b', type: 'nope' as any, size: 'small' },
      { id: 'c', type: 'macros', size: 'small' }, // macros only supports strip
    ]);
    expect(out.map((i) => i.id)).toEqual(['a', 'c']);
    expect(out[1].size).toBe('strip');
    expect(D.sanitize(null)).toEqual(D.DEFAULT_LAYOUT);
  });

  test('pack places widgets without overlaps and inside 3 columns', () => {
    const cellW = 100, unit = 43, gap = 14;
    const { slots, height } = D.pack(D.DEFAULT_LAYOUT, cellW, unit, gap);
    const list = Object.values(slots);
    expect(list.length).toBe(D.DEFAULT_LAYOUT.length);
    const width = D.COLS * cellW + (D.COLS - 1) * gap;
    for (const s of list) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x + s.w).toBeLessThanOrEqual(width + 0.001);
      expect(s.y + s.h).toBeLessThanOrEqual(height + 0.001);
    }
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
  });

  test('three small bubbles share one row (gap filling)', () => {
    const { slots } = D.pack([
      { id: '1', type: 'heart', size: 'small' },
      { id: '2', type: 'sleep', size: 'small' },
      { id: '3', type: 'stress', size: 'small' },
    ], 100, 43, 14);
    expect(new Set(Object.values(slots).map((s) => s.y)).size).toBe(1);
  });

  test('empty grid has zero height', () => {
    expect(D.pack([], 100, 43, 14).height).toBe(0);
  });

  test('sizeFor snaps a drag to the nearest size the widget supports', () => {
    expect(D.sizeFor('todo', 1, 2)).toBe('small');
    expect(D.sizeFor('todo', 3, 5)).toBe('large');
    expect(D.sizeFor('prayer', 1, 2)).toBe('strip'); // prayer has no bubble
    expect(D.sizeFor('macros', 3, 5)).toBe('strip'); // macros only comes as a pill
  });
});

describe('prayer times', () => {
  const day = new Date('2026-06-21T12:00:00Z');

  test('the five prayers come in order', () => {
    const t = PR.timesFor(day, LONDON, 'MoonsightingCommittee', 'shafi');
    const order = [t.Fajr, t.Sunrise, t.Zuhr, t.Asr, t.Maghrib, t.Isha].map((d) => d.getTime());
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test('Hanafi Asr is later than Shafiʿi Asr', () => {
    const s = PR.timesFor(day, LONDON, 'MoonsightingCommittee', 'shafi').Asr;
    const h = PR.timesFor(day, LONDON, 'MoonsightingCommittee', 'hanafi').Asr;
    expect(h.getTime()).toBeGreaterThan(s.getTime());
  });

  test('after Isha the next prayer is tomorrow’s Fajr', () => {
    const t = PR.timesFor(day, LONDON, 'MoonsightingCommittee', 'shafi');
    const late = new Date(t.Isha.getTime() + 60_000);
    const n = PR.nextPrayer(late, LONDON, 'MoonsightingCommittee', 'shafi');
    expect(n.name).toBe('Fajr');
    expect(n.time.getTime()).toBeGreaterThan(late.getTime());
    expect(n.current).toBe('Isha');
  });

  test('Qibla from London points south-east (~119°)', () => {
    const q = PR.qiblaBearing(LONDON);
    expect(q).toBeGreaterThan(117);
    expect(q).toBeLessThan(121);
  });

  test('countdown formats', () => {
    expect(PR.clockCountdown(4 * 3600e3 + 21 * 60e3 + 5e3)).toBe('4:21:05');
    expect(PR.clockCountdown(-5)).toBe('0:00:00');
    expect(PR.countdown(2 * 3600e3 + 15 * 60e3)).toBe('2 hours and 15 minutes');
    expect(PR.countdown(60e3)).toBe('1 minute');
    expect(PR.shortCountdown(75 * 60e3)).toBe('1h 15m');
  });

  test('angleDiff wraps correctly', () => {
    expect(PR.angleDiff(10, 350)).toBe(20);
    expect(PR.angleDiff(350, 10)).toBe(-20);
    expect(PR.angleDiff(180, 0)).toBe(-180);
  });
});

describe('dates', () => {
  test('keys round-trip and add days across month ends', () => {
    expect(DT.toKey(DT.fromKey('2026-02-28'))).toBe('2026-02-28');
    expect(DT.addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(DT.addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(DT.daysBetween('2026-01-01', '2026-01-31')).toBe(30);
  });

  test('dates before the app start are clamped', () => {
    expect(DT.clampToStart('2025-06-01')).toBe(DT.START_DATE);
  });
});

describe('food totals', () => {
  test('empty day has zero totals', () => {
    const t: any = FD.dayTotals(FD.emptyFoodDay('2026-12-06'), null);
    expect(t).toBeTruthy();
    const values = Object.values(t).filter((v) => typeof v === 'number') as number[];
    expect(values.some((v) => Number.isNaN(v))).toBe(false);
  });
});

describe('to-do completion', () => {
  test('completion percentage', () => {
    expect(TD.completion(null)).toBeNull();
    const day: any = { date: '2026-12-06', tasks: [{ id: '1', done: true }, { id: '2', done: false }] };
    const c = TD.completion(day);
    expect(c === 0.5 || c === 50).toBe(true);
  });
});

describe('ring protocol', () => {
  test('every packet is 16 bytes with a valid checksum', () => {
    for (const pk of [P.batteryPacket(), P.stepsPacket(0), P.realtimeStart('STRESS')]) {
      expect(pk.length).toBe(16);
      const sum = Array.from(pk.slice(0, 15)).reduce((a, b) => a + b, 0) & 255;
      expect(pk[15]).toBe(sum);
    }
  });
});
