import { toBase64, fromBase64 } from './base64';
import * as P from './protocol';

/**
 * A simulated Colmi R03 smart ring for demos and testing without hardware.
 *
 * It behaves like the Bluetooth library the app uses (react-native-ble-plx) and answers
 * the real ring protocol with realistic, repeatable data — so pairing, syncing, live
 * steps and on-demand readings all run through exactly the same code as a real ring.
 */

export const DEMO_RING_NAME = 'R03_D3M0';
const DEMO_ID = 'DE:M0:R1:NG:00:03';

type Cb = (error: any, value: any) => void;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Small seeded random generator so each day's demo data is stable. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const bcd = (n: number) => ((Math.floor(n / 10) & 0xf) << 4) | n % 10;
const dayOf = (daysAgo: number) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
};
const keyOf = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const nowSlot = (minutes: number) => {
  const n = new Date();
  return Math.floor((n.getHours() * 60 + n.getMinutes()) / minutes);
};

/** Steps per 15-minute slot for a day (96 slots). */
function stepSlots(daysAgo: number): number[] {
  const r = rng('steps' + keyOf(dayOf(daysAgo)));
  const limit = daysAgo === 0 ? nowSlot(15) : 96;
  const workoutHour = 17 + Math.floor(r() * 3);
  return [...Array(96)].map((_, s) => {
    if (s >= limit) return 0;
    const h = s / 4;
    if (h < 7 || h >= 23) return r() < 0.05 ? Math.floor(r() * 40) : 0;
    let v = 30 + r() * 110;
    if (h >= 8 && h < 9) v += 240; // commute
    if (h >= 12.5 && h < 13.5) v += 200; // lunch walk
    if (Math.floor(h) === workoutHour) v += 480 + r() * 260;
    return Math.floor(v);
  });
}

function hrValues(daysAgo: number): number[] {
  const r = rng('hr' + keyOf(dayOf(daysAgo)));
  const limit = daysAgo === 0 ? nowSlot(5) + 1 : 288;
  const workoutHour = 17 + Math.floor(rng('steps' + keyOf(dayOf(daysAgo)))() * 3);
  return [...Array(288)].map((_, s) => {
    if (s >= limit) return 0;
    const h = (s * 5) / 60;
    if (r() < 0.06) return 0;
    let v = h < 6.5 ? 54 + 4 * Math.sin(s / 6) : 70 + 7 * Math.sin(s / 13);
    if (Math.floor(h) === workoutHour) v = 125 + 25 * Math.sin(s / 2);
    return Math.round(v + (r() - 0.5) * 6);
  });
}

function halfHourly(kind: 'hrv' | 'stress', daysAgo: number): number[] {
  const r = rng(kind + keyOf(dayOf(daysAgo)));
  const limit = daysAgo === 0 ? nowSlot(30) + 1 : 48;
  return [...Array(48)].map((_, i) => {
    if (i >= limit) return 0;
    const h = i / 2;
    if (kind === 'hrv') return Math.round(h < 7 ? 55 + r() * 15 : 38 + r() * 18);
    if (h < 7) return 12 + Math.floor(r() * 14);
    if (h >= 9 && h < 12) return 42 + Math.floor(r() * 32);
    if (h >= 14 && h < 16) return 50 + Math.floor(r() * 38);
    return 26 + Math.floor(r() * 30);
  });
}

function sleepPayload(): number[] {
  const out: number[] = [];
  const nights = 7;
  out.push(nights);
  for (let d = 0; d < nights; d++) {
    const r = rng('sleep' + keyOf(dayOf(d)));
    const start = 1380 + Math.floor(r() * 50) - 20; // around 23:00
    const stages: [number, number][] = [];
    let total = 0;
    const target = 400 + Math.floor(r() * 80);
    while (total < target) {
      const cycle: [number, number][] = [
        [2, 25 + Math.floor(r() * 25)],
        [3, 20 + Math.floor(r() * 30)],
        [2, 15 + Math.floor(r() * 20)],
        [4, 15 + Math.floor(r() * 25)],
      ];
      if (r() < 0.35) cycle.push([5, 3 + Math.floor(r() * 10)]);
      for (const c of cycle) {
        stages.push(c);
        total += c[1];
      }
    }
    const end = (start + total) % 1440;
    out.push(d, 4 + stages.length * 2, start & 0xff, (start >> 8) & 0xff, end & 0xff, (end >> 8) & 0xff);
    stages.forEach(([t, m]) => out.push(t, m));
  }
  return out;
}

/* ------------------------------------------------------------------ fake BLE manager */

export class DemoBleManager {
  private monitors = new Map<string, Cb>();
  private disconnectCbs = new Set<() => void>();
  private timers: ReturnType<typeof setTimeout>[] = [];
  private scanTimers: ReturnType<typeof setTimeout>[] = [];
  private live: ReturnType<typeof setInterval> | null = null;
  private connected = false;
  private liveSteps = 0;
  private battery = 82;

  async state() {
    return 'PoweredOn';
  }
  onStateChange(cb: (s: string) => void, emitNow?: boolean) {
    if (emitNow) setTimeout(() => cb('PoweredOn'), 0);
    return { remove() {} };
  }

  startDeviceScan(_uuids: any, _opts: any, cb: Cb) {
    const found = [
      { at: 900, d: { id: DEMO_ID, name: DEMO_RING_NAME, rssi: -46, serviceUUIDs: [P.UART_SERVICE] } },
      { at: 1700, d: { id: '4C:87:5D:11:2A:90', name: 'Galaxy Buds2 Pro', rssi: -71, serviceUUIDs: [] } },
      { at: 2400, d: { id: 'C8:47:8C:02:5E:13', name: 'Mi Smart Band 8', rssi: -80, serviceUUIDs: [] } },
    ];
    found.forEach(({ at, d }) => this.scanTimers.push(setTimeout(() => cb(null, { ...d, localName: d.name }), at)));
  }
  stopDeviceScan() {
    this.scanTimers.forEach(clearTimeout);
    this.scanTimers = [];
    return Promise.resolve();
  }

  async connectToDevice(id: string) {
    await wait(1300);
    if (id !== DEMO_ID) throw Object.assign(new Error('Device connection timed out'), { errorCode: 201 });
    this.connected = true;
    this.liveSteps = stepSlots(0).reduce((a, b) => a + b, 0);
    return {
      id,
      name: DEMO_RING_NAME,
      discoverAllServicesAndCharacteristics: async () => {
        await wait(500);
      },
      services: async () => [{ uuid: P.UART_SERVICE }, { uuid: P.BIG_SERVICE }],
    };
  }
  onDeviceDisconnected(_id: string, cb: () => void) {
    this.disconnectCbs.add(cb);
    return { remove: () => this.disconnectCbs.delete(cb) };
  }
  async cancelDeviceConnection() {
    this.connected = false;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    if (this.live) clearInterval(this.live);
    this.live = null;
    this.disconnectCbs.forEach((c) => c());
    this.disconnectCbs.clear();
  }
  async isDeviceConnected() {
    return this.connected;
  }

  monitorCharacteristicForDevice(_id: string, _s: string, ch: string, cb: Cb) {
    this.monitors.set(ch.toLowerCase(), cb);
    if (ch.toLowerCase() === P.UART_NOTIFY && !this.live) {
      // While connected the ring pushes its live step count every few seconds.
      this.live = setInterval(() => {
        if (!this.connected) return;
        this.liveSteps += 3 + Math.floor(Math.random() * 14);
        const s = this.liveSteps;
        const dist = Math.floor(s * 0.74);
        this.notify(P.UART_NOTIFY, P.packet(P.CMD.NOTIFY, [0x12, (s >> 16) & 255, (s >> 8) & 255, s & 255, 0, 0, 0, (dist >> 16) & 255, (dist >> 8) & 255, dist & 255]));
      }, 3000);
    }
    return { remove: () => this.monitors.delete(ch.toLowerCase()) };
  }

  private notify(ch: string, bytes: Uint8Array, delay = 0) {
    const timer = setTimeout(() => {
      this.timers = this.timers.filter((x) => x !== timer);
      if (this.connected) this.monitors.get(ch)?.(null, { value: toBase64(bytes) });
    }, delay);
    this.timers.push(timer);
  }
  /** Send a series of packets with a little spacing, like a real ring. */
  private stream(ch: string, packets: Uint8Array[], start = 60, gap = 6) {
    packets.forEach((p, i) => this.notify(ch, p, start + i * gap));
  }

  writeCharacteristicWithResponseForDevice(id: string, s: string, ch: string, v: string) {
    return this.writeCharacteristicWithoutResponseForDevice(id, s, ch, v);
  }

  async writeCharacteristicWithoutResponseForDevice(_id: string, _s: string, _ch: string, b64: string) {
    if (!this.connected) throw Object.assign(new Error('Device is not connected'), { errorCode: 201 });
    const p = fromBase64(b64);
    const U = P.UART_NOTIFY;
    const cmd = p[0];
    switch (cmd) {
      case P.CMD.SET_TIME:
        return this.notify(U, P.packet(cmd, [0]), 80);
      case P.CMD.BATTERY:
        return this.notify(U, P.packet(cmd, [this.battery, 0]), 80);
      case P.CMD.HR_LOG_SETTINGS:
      case P.CMD.SPO2_AUTO:
      case P.CMD.HRV_AUTO:
      case P.CMD.STRESS_AUTO:
        return this.notify(U, P.packet(cmd, [2, 1]), 120);
      case P.CMD.FIND:
        return;
      case P.CMD.STEPS: {
        const daysAgo = p[1];
        const day = dayOf(daysAgo);
        const slots = stepSlots(daysAgo)
          .map((steps, slot) => ({ steps, slot }))
          .filter((x) => x.steps > 0);
        if (!slots.length) return this.notify(U, P.packet(cmd, [0xff]), 80);
        const Y = bcd(day.getFullYear() % 100);
        const M = bcd(day.getMonth() + 1);
        const D = bcd(day.getDate());
        const packets = [P.packet(cmd, [0xf0, slots.length, 1])];
        slots.forEach(({ steps, slot }, i) => {
          const cal = Math.round(steps * 4.6); // tens of calories
          const dist = Math.round(steps * 0.74);
          packets.push(P.packet(cmd, [Y, M, D, slot, i, slots.length, cal & 255, cal >> 8, steps & 255, steps >> 8, dist & 255, dist >> 8]));
        });
        return this.stream(U, packets);
      }
      case P.CMD.HR_LOG: {
        const ts = p[1] | (p[2] << 8) | (p[3] << 16) | (p[4] << 24);
        const daysAgo = Math.max(0, Math.round((dayOf(0).setHours(0, 0, 0, 0) - (ts * 1000 + new Date(ts * 1000).getTimezoneOffset() * 60000)) / 86400000));
        const v = hrValues(daysAgo);
        const packets = [P.packet(cmd, [0, 24, 5])];
        packets.push(P.packet(cmd, [1, p[1], p[2], p[3], p[4], ...v.slice(0, 9)]));
        for (let i = 2; i < 24; i++) packets.push(P.packet(cmd, [i, ...v.slice(9 + (i - 2) * 13, 9 + (i - 1) * 13)]));
        return this.stream(U, packets);
      }
      case P.CMD.HRV_LOG:
      case P.CMD.STRESS_LOG: {
        const daysAgo = cmd === P.CMD.HRV_LOG ? p[1] : 0;
        const v = halfHourly(cmd === P.CMD.HRV_LOG ? 'hrv' : 'stress', daysAgo);
        const packets = [P.packet(cmd, [0, 5])];
        packets.push(P.packet(cmd, [1, 30, ...v.slice(0, 12)]));
        for (let i = 2; i <= 4; i++) packets.push(P.packet(cmd, [i, ...v.slice(12 + (i - 2) * 13, 12 + (i - 1) * 13)]));
        return this.stream(U, packets);
      }
      case P.CMD.BIG_DATA: {
        const payload = sleepPayload();
        const full = [P.CMD.BIG_DATA, P.BIG.SLEEP, payload.length & 255, payload.length >> 8, 0, 0, ...payload];
        const chunks: Uint8Array[] = [];
        for (let i = 0; i < full.length; i += 20) chunks.push(new Uint8Array(full.slice(i, i + 20)));
        return this.stream(P.BIG_NOTIFY, chunks, 120, 12);
      }
      case P.CMD.REALTIME: {
        const kind = p[1];
        const value = (n: number) =>
          kind === P.REALTIME.HR ? 66 + Math.round(Math.random() * 8) + (n % 3) :
          kind === P.REALTIME.SPO2 ? 97 + (n % 2) :
          kind === P.REALTIME.STRESS ? 28 + Math.round(Math.random() * 14) :
          48 + Math.round(Math.random() * 10);
        // A couple of "still measuring" updates, then readings once a second.
        for (let n = 0; n < 24; n++) this.notify(U, P.packet(cmd, [kind, n < 2 ? 2 : 0, n < 2 ? 0 : value(n)]), 700 + n * 900);
        return;
      }
      case P.CMD.REALTIME_STOP:
        return;
    }
  }
}
