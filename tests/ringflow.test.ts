import { mock } from 'bun:test';
const store = new Map<string, any>();
mock.module('react-native', () => ({
  NativeModules: { BlePlx: {} },
  Platform: { OS: 'ios', Version: 17 },
  PermissionsAndroid: {},
  AppState: { addEventListener: () => ({ remove() {} }) },
}));
mock.module('../src/lib/notifications', () => ({ notifyNow: async () => false }));
mock.module('react', () => ({ useEffect: () => {}, useState: (v: any) => [v, () => {}] }));
mock.module('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
mock.module('../src/lib/data', () => ({
  getDocData: async (c: string, id: string) => store.get(c + '/' + id) ?? null,
  setDocData: async (c: string, id: string, d: any) => { store.set(c + '/' + id, JSON.parse(JSON.stringify(d))); },
  useCollection: () => ({ rows: [] }), useDoc: () => ({}),
}));

const P = await import('../src/lib/ring/protocol');
const b = (s: string) => new Uint8Array([...Buffer.from(s, 'latin1')]);
const pkt = (cmd: number, data: number[]) => P.packet(cmd, data);
const log: string[] = [];

// ---------- fake ring ----------
class FakeManager {
  monitors: Record<string, (e: any, c: any) => void> = {};
  async state() { return 'PoweredOn'; }
  onStateChange() { return { remove() {} }; }
  async connectToDevice(id: string) {
    return { id, discoverAllServicesAndCharacteristics: async () => {}, services: async () => [{ uuid: P.UART_SERVICE }, { uuid: P.BIG_SERVICE }] };
  }
  onDeviceDisconnected() { return { remove() {} }; }
  monitorCharacteristicForDevice(_id: string, _s: string, ch: string, cb: any) { this.monitors[ch] = cb; return { remove() {} }; }
  async cancelDeviceConnection() {}
  send(ch: string, bytes: Uint8Array) { setTimeout(() => this.monitors[ch]?.(null, { value: Buffer.from(bytes).toString('base64') }), 5); }
  async writeCharacteristicWithResponseForDevice(id: string, s: string, c: string, v: string) { return this.writeCharacteristicWithoutResponseForDevice(id, s, c, v); }
  async writeCharacteristicWithoutResponseForDevice(_id: string, _s: string, ch: string, v: string) {
    const p = new Uint8Array(Buffer.from(v, 'base64'));
    log.push(p[0].toString(16));
    const U = P.UART_NOTIFY;
    switch (p[0]) {
      case 0x01: return this.send(U, pkt(1, [0]));
      case 0x03: return this.send(U, pkt(3, [77, 0]));
      case 0x16: case 0x2c: case 0x38: case 0x36: return this.send(U, pkt(p[0], [2, 1]));
      case 0x43:
        if (p[1] !== 0) return this.send(U, pkt(0x43, [0xff]));
        // today: header + 2 slots dated today
        { const d = new Date(); const bcd = (n: number) => ((Math.floor(n / 10)) << 4) | (n % 10);
          const Y = bcd(d.getFullYear() % 100), M = bcd(d.getMonth() + 1), D = bcd(d.getDate());
          this.send(U, pkt(0x43, [0xf0, 0x02, 0x01]));
          setTimeout(() => this.send(U, pkt(0x43, [Y, M, D, 32, 0, 2, 0xb6, 0x18, 0xaa, 0x04, 0x69, 0x03])), 10);
          setTimeout(() => this.send(U, pkt(0x43, [Y, M, D, 33, 1, 2, 0x38, 0x04, 0xe1, 0x00, 0x95, 0x00])), 20); }
        return;
      case 0x15:
        this.send(U, pkt(0x15, [0, 2, 5]));
        setTimeout(() => this.send(U, pkt(0x15, [1, 0, 0, 0, 0, 58, 61, 64, 70, 0, 66, 90, 120, 72])), 10);
        return;
      case 0x39: return this.send(U, pkt(0x39, [0xff]));
      case 0x37: {
        // header (no packet count, as Gadgetbridge treats it) + 4 data packets
        this.send(U, pkt(0x37, [0, 0]));
        setTimeout(() => this.send(U, pkt(0x37, [1, 0, 20, 25, 30, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 8);
        setTimeout(() => this.send(U, pkt(0x37, [2, 40, 55, 62, 85, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 16);
        setTimeout(() => this.send(U, pkt(0x37, [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 24);
        setTimeout(() => this.send(U, pkt(0x37, [4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 32);
        return;
      }
      case 0x69:
        if (p[1] === 1) { let n = 0; const iv = setInterval(() => { this.send(U, pkt(0x69, [1, n < 2 ? 2 : 0, n < 2 ? 0 : 70 + n])); if (++n > 10) clearInterval(iv); }, 8); }
        if (p[1] === 3) this.send(U, pkt(0x69, [3, 1, 0])); // not worn
        if (p[1] === 8) { [2, 0, 0].forEach((e, n) => setTimeout(() => this.send(U, pkt(0x69, [8, e, e ? 0 : 44 + n])), 8 * (n + 1))); }
        return;
      case 0x6a: return;
      case 0x50: return;
      case 0xbc: {
        const stages = [2, 60, 3, 90, 4, 45, 5, 10, 2, 200, 3, 75];
        const payload = [1, 0, 4 + stages.length, 1380 & 255, 1380 >> 8, 420 & 255, 420 >> 8, ...stages];
        const full = new Uint8Array([0xbc, 0x27, payload.length, 0, 0, 0, ...payload]);
        this.send(P.BIG_NOTIFY, full.slice(0, 12));
        setTimeout(() => this.send(P.BIG_NOTIFY, full.slice(12)), 10);
        return;
      }
    }
  }
}
mock.module('react-native-ble-plx', () => ({ BleManager: FakeManager }));

const R = await import('../src/lib/ring/ring');
const { todayKey } = await import('../src/lib/dates');
console.log('supported', R.ringSupported);
const t0 = Date.now();
await R.pair({ id: 'AA:BB', name: 'R02_3A1F', rssi: -50, likely: true });
const st = R.getRing();
console.log('state', st.status, 'battery', st.battery, 'lastSync set', !!st.lastSync, 'error', st.error ?? '-', `${Date.now() - t0}ms`);
const today = store.get('fitness/' + todayKey());
console.log('today steps', today?.steps, 'kcal', today?.kcal, 'activeMin', today?.activeMin, 'dist', today?.distanceM);
console.log('today stress', JSON.stringify(today?.stress?.slice(0, 18)), 'avg', today?.stressAvg);
console.log('today HR', today?.restingHr, today?.avgHr, today?.minHr, today?.maxHr, 'sleep', today?.sleep?.total, today?.sleep?.deep);
console.log('commands sent', log.join(' '));
const hr = await R.measure('HR');
console.log('measured HR', hr, 'spot', store.get('fitness/' + todayKey())?.spot?.hr?.value);
const sm = await R.measure('STRESS');
console.log('measured stress', sm, 'spot', store.get('fitness/' + todayKey())?.spot?.stress?.value);
try { await R.measure('SPO2'); } catch (e: any) { console.log('spo2 error OK:', e.message); }
const okAll = st.status === 'connected' && st.battery === 77 && today?.steps === 1194 + 225 && today?.sleep?.total === 470 && hr > 70 && today?.stress?.[0] === 20 && today?.stress?.[15] === 85 && today?.stressAvg === 45 && sm >= 44;
console.log(okAll ? '\nRING FLOW PASS' : '\nRING FLOW FAIL');
process.exit(0);
