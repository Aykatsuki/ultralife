import { mock } from 'bun:test';
const store = new Map<string, any>();
mock.module('react-native', () => ({ NativeModules: {}, Platform: { OS: 'android', Version: 34 }, PermissionsAndroid: {}, AppState: { addEventListener: () => ({ remove() {} }) } }));
mock.module('react', () => ({ useEffect: () => {}, useState: (v: any) => [v, () => {}] }));
mock.module('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
const notes: string[] = [];
mock.module('../src/lib/notifications', () => ({ notifyNow: async (t: string, b: string) => { notes.push(t + ': ' + b); return true; } }));
mock.module('../src/lib/data', () => ({
  getDocData: async (c: string, id: string) => store.get(c + '/' + id) ?? null,
  setDocData: async (c: string, id: string, d: any) => { store.set(c + '/' + id, JSON.parse(JSON.stringify(d))); },
  useCollection: () => ({ rows: [] }), useDoc: () => ({}),
}));
const R = await import('../src/lib/ring/ring');
const { todayKey, addDays } = await import('../src/lib/dates');
let ok = true;
const check = (name: string, cond: boolean, extra = '') => { console.log(cond ? 'PASS' : 'FAIL', name, extra); ok &&= cond; };

check('no real Bluetooth here', !R.ringSupported && !R.ringAvailable());
await R.enableDemo();
check('demo makes ring available', R.ringAvailable() && R.getRing().status === 'unpaired');

const found: any[] = await new Promise(async (res) => { let last: any[] = []; await R.scan((l) => (last = l), () => res(last)); setTimeout(() => res(last), 3000); });
check('scan finds demo ring first', found[0]?.name === R.DEMO_RING_NAME && found[0].likely, found.map((f) => f.name).join(', '));

const stages: string[] = [];
const iv = setInterval(() => { const s = R.getRing().pairing?.stage; if (s && stages[stages.length - 1] !== s) stages.push(s); }, 20);
const t0 = Date.now();
await R.pair(found[0]);
clearInterval(iv);
if (stages[stages.length - 1] !== R.getRing().pairing?.stage) stages.push(R.getRing().pairing!.stage);
const p = R.getRing().pairing!;
check('pairing stages in order', stages.join('>') === 'connecting>connected>setup>syncing>ready', stages.join(' > ') + ` (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
check('pairing ready & notified', p.stage === 'ready' && p.progress === 1 && p.notified === true);
check('notification sent', notes.length === 1, notes[0]);
check('battery read', R.getRing().battery === 82);

const today = store.get('fitness/' + todayKey());
const nights = [...store.keys()].filter((k) => k.startsWith('fitness/') && store.get(k).sleep).length;
check('today steps synced (if any yet today)', today?.steps > 0 || new Date().getHours() < 7, `steps ${today?.steps}, kcal ${today?.kcal}, active ${today?.activeMin}m`);
check('today heart rate', today?.restingHr > 40 && today?.restingHr < 70, `resting ${today?.restingHr}, avg ${today?.avgHr}, max ${today?.maxHr}`);
check('today stress', today?.stressAvg > 0, `avg ${today?.stressAvg}`);
const week = [1,2,3,4,5,6].map((d) => store.get('fitness/' + addDays(todayKey(), -d))?.steps ?? 0);
check('6 past days of realistic steps', week.every((s) => s > 6000 && s < 14000), week.join(', '));
check('sleep nights', nights >= 6, `${nights} nights; last night ${today?.sleep?.total} min (deep ${today?.sleep?.deep}, REM ${today?.sleep?.rem})`);

const hr = await R.measure('HR');
check('live heart-rate reading', hr >= 60 && hr <= 85, `${hr} bpm`);
const st = await R.measure('STRESS');
check('live stress reading', st >= 20 && st <= 50, `${st}`);
await new Promise((r) => setTimeout(r, 3500));
check('live steps ticking', (R.getRing().liveSteps ?? 0) > (today.steps ?? 0), `${R.getRing().liveSteps} vs synced ${today.steps}`);
await R.disableDemo();
check('demo off', !R.getRing().demo && R.getRing().status === 'unsupported');
console.log(ok ? '\nDEMO FLOW PASS' : '\nDEMO FLOW FAIL');
process.exit(0);
