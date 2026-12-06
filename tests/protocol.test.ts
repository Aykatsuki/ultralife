import * as P from '../src/lib/ring/protocol';
import { toBase64, fromBase64 } from '../src/lib/ring/base64';
import { mock } from 'bun:test';
mock.module('../src/lib/data', () => ({ getDocData: async () => null, setDocData: async () => {}, useCollection: () => ({ rows: [] }), useDoc: () => ({}) }));
const { summariseSteps, summariseSleep, summariseHr } = await import('../src/lib/fitness');
const b = (s: string) => new Uint8Array([...Buffer.from(s, 'latin1')]);
let ok = 0, bad = 0;
const eq = (name: string, a: any, e: any) => { const pass = JSON.stringify(a) === JSON.stringify(e); pass ? ok++ : bad++; console.log(pass ? 'PASS' : 'FAIL', name, pass ? '' : JSON.stringify(a) + ' vs ' + JSON.stringify(e)); };

// packet + checksum: battery packet from colmi client = 0x03 ... checksum 0x03
eq('battery packet', Array.from(P.batteryPacket()), [3,0,0,0,0,0,0,0,0,0,0,0,0,0,0,3]);
eq('steps packet', Array.from(P.stepsPacket(0)), [0x43,0,0x0f,0,0x5f,1,0,0,0,0,0,0,0,0,0,(0x43+0x0f+0x5f+1)&255]);
eq('battery parse', P.parseBattery(b('\x03@\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00C')), { level: 64, charging: false });

// steps: real packets from colmi_r02_client docstring
const pk = [
  '\x43\xf0\x05\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x009',
  'C#\x08\x13\x10\x00\x05\xc8\x000\x00\x1b\x00\x00\x00\xa9',
  'C#\x08\x13\x14\x01\x05\xb6\x18\xaa\x04i\x03\x00\x00\x83',
  'C#\x08\x13\x18\x02\x058\x04\xe1\x00\x95\x00\x00\x00R',
  'C#\x08\x13\x1c\x03\x05\x05\x02l\x00H\x00\x00\x00`',
  'C#\x08\x13L\x04\x05\xef\x01c\x00D\x00\x00\x00m',
].map(b);
const sp = P.stepsParser(); let res: any;
for (const p of pk) { res = sp(p); }
eq('steps count', res.length, 5);
eq('steps date', res[0].date, '2023-08-13');
eq('steps first', [res[0].slot, res[0].steps, res[0].distanceM], [16, 48, 27]);
eq('steps total', res.reduce((a: number, s: any) => a + s.steps, 0), 48 + 1194 + 225 + 108 + 99);
const sum = summariseSteps(res, 70);
console.log('  summary', JSON.stringify({ steps: sum.steps, kcal: sum.kcal, activeMin: sum.activeMin, distanceM: sum.distanceM }));
eq('hourly', sum.hourly[4] + sum.hourly[5] + sum.hourly[6] + sum.hourly[7] + sum.hourly[19], sum.steps);
eq('steps empty', P.stepsParser()(b('\x43\xff' + '\x00'.repeat(14))), []);

// HR log: header + 2 packets
const hp = P.hrLogParser();
eq('hr header waits', hp(b('\x15\x00\x03\x05' + '\x00'.repeat(12))), undefined);
const p1 = new Uint8Array(16); p1[0]=0x15; p1[1]=1; for (let i=6;i<15;i++) p1[i]=60+i;
eq('hr p1 waits', hp(p1), undefined);
const p2 = new Uint8Array(16); p2[0]=0x15; p2[1]=2; for (let i=2;i<15;i++) p2[i]=70;
const hr = hp(p2)!;
eq('hr length', hr.length, 288);
eq('hr values', hr.slice(0, 11), [66,67,68,69,70,71,72,73,74,70,70]);
console.log('  hr summary', JSON.stringify(summariseHr(hr)));

// HR request timestamp = local midnight as UTC
const req = P.hrLogPacket(new Date(2026, 10, 30, 15, 0));
const ts = req[1] | (req[2] << 8) | (req[3] << 16) | (req[4] << 24);
eq('hr request ts', new Date(ts * 1000).toISOString(), '2026-11-30T00:00:00.000Z');

// set time BCD
const st = P.setTimePacket(new Date(2026, 10, 30, 21, 45, 9));
eq('set time', Array.from(st.slice(0, 8)), [1, 0x26, 0x11, 0x30, 0x21, 0x45, 0x09, 1]);

// Sleep big data (synthesised in Gadgetbridge's format): 1 day, 0 days ago, start 23:00 (1380), end 07:00 (420)
const stages = [2, 60, 3, 90, 4, 45, 5, 10, 2, 200, 3, 75];
const day = [0, 4 + stages.length, 1380 & 255, 1380 >> 8, 420 & 255, 420 >> 8, ...stages];
const payload = [1, ...day];
const len = payload.length;
const full = new Uint8Array([0xbc, 0x27, len & 255, len >> 8, 0, 0, ...payload]);
const asm = P.bigDataAssembler(P.BIG.SLEEP);
eq('sleep chunk1 waits', asm(full.slice(0, 10)), undefined);
const raw = asm(full.slice(10))!;
const nights = P.parseSleep(raw, new Date(2026, 10, 30, 9));
eq('sleep nights', nights.length, 1);
eq('sleep date', nights[0].date, '2026-11-30');
eq('sleep start', new Date(nights[0].start).getHours() + ':' + new Date(nights[0].start).getDate(), '23:29');
const ss = summariseSleep(nights[0]);
eq('sleep totals', [ss.total, ss.deep, ss.light, ss.rem, ss.awake], [470, 165, 260, 45, 10]);

// HRV parser
const hv = P.hrvParser();
hv(b('\x39\x00\x03' + '\x00'.repeat(13)));
const h1 = new Uint8Array(16); h1[0]=0x39; h1[1]=1; h1[3]=40; h1[4]=42;
hv(h1);
const h2 = new Uint8Array(16); h2[0]=0x39; h2[1]=2; h2[2]=50;
const hrv = hv(h2)!;
eq('hrv', [hrv[0], hrv[1], hrv[12]], [40, 42, 50]);

// realtime
eq('rt value', P.parseRealtime(b('\x69\x01\x00\x48' + '\x00'.repeat(12))), { kind: 1, value: 72 });
eq('rt error', P.parseRealtime(b('\x69\x01\x01\x00' + '\x00'.repeat(12))), { kind: 1, error: 1 });

// base64 round trip vs Buffer
const rnd = Uint8Array.from({ length: 37 }, (_, i) => (i * 73) & 255);
for (const n of [0, 1, 2, 3, 16, 37]) eq('b64 ' + n, toBase64(rnd.slice(0, n)), Buffer.from(rnd.slice(0, n)).toString('base64'));
eq('b64 decode', Array.from(fromBase64(Buffer.from(rnd).toString('base64'))), Array.from(rnd));

eq('ring name', ['R02_3A1F', 'R06_C2', 'COLMI R10', 'Galaxy Buds'].map((n) => P.RING_NAME.test(n)), [true, true, true, false]);
console.log(`\n${ok} passed, ${bad} failed`);
