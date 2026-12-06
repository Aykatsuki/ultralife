/**
 * Colmi R02 / R03 / R06 / R09 / R10 smart ring protocol (and the many rings sold
 * under other names that use the same firmware, e.g. "QRing" app rings).
 *
 * Independent TypeScript implementation. The ring's command format is publicly documented
 * by the Gadgetbridge and colmi_r02_client projects; no code from them is included here.
 * Commands are 16-byte packets: [command, ...14 bytes of data, checksum].
 * Larger "big data" (sleep, SpO2 history) uses a second service with variable-length packets.
 *
 * The ring's clock is set to local time, so every day/time it reports is local.
 */

export const UART_SERVICE = '6e40fff0-b5a3-f393-e0a9-e50e24dcca9e';
export const UART_WRITE = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
export const UART_NOTIFY = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
export const BIG_SERVICE = 'de5bf728-d711-4e47-af26-65e3012a5dc7';
export const BIG_WRITE = 'de5bf72a-d711-4e47-af26-65e3012a5dc7';
export const BIG_NOTIFY = 'de5bf729-d711-4e47-af26-65e3012a5dc7';

export const CMD = {
  SET_TIME: 0x01,
  BATTERY: 0x03,
  BLINK: 0x10,
  HR_LOG: 0x15,
  HR_LOG_SETTINGS: 0x16,
  SPO2_AUTO: 0x2c,
  HRV_AUTO: 0x38,
  HRV_LOG: 0x39,
  STRESS_AUTO: 0x36,
  STRESS_LOG: 0x37,
  STEPS: 0x43,
  FIND: 0x50,
  REALTIME: 0x69,
  REALTIME_STOP: 0x6a,
  NOTIFY: 0x73,
  BIG_DATA: 0xbc,
} as const;

export const BIG = { SLEEP: 0x27, SPO2: 0x2a } as const;
export const REALTIME = { HR: 1, SPO2: 3, STRESS: 8, HRV: 10 } as const;
export type RealtimeKind = keyof typeof REALTIME;

/** Names these rings advertise with, so they can be shown first when scanning. */
export const RING_NAME = /^(R0\d|R1\d|COLMI|QRING|SMART ?RING|RING)/i;

const bcd = (n: number) => ((Math.floor(n / 10) & 0xf) << 4) | n % 10;
const fromBcd = (b: number) => ((b >> 4) & 0xf) * 10 + (b & 0xf);

export function packet(cmd: number, data: number[] = []): Uint8Array {
  const p = new Uint8Array(16);
  p[0] = cmd;
  data.slice(0, 14).forEach((b, i) => (p[i + 1] = b & 0xff));
  let sum = 0;
  for (let i = 0; i < 15; i++) sum += p[i];
  p[15] = sum & 0xff;
  return p;
}

const u32le = (n: number) => [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
const u16 = (p: Uint8Array, i: number) => p[i] | (p[i + 1] << 8);

export const setTimePacket = (d = new Date()) =>
  packet(CMD.SET_TIME, [bcd(d.getFullYear() % 2000), bcd(d.getMonth() + 1), bcd(d.getDate()), bcd(d.getHours()), bcd(d.getMinutes()), bcd(d.getSeconds()), 1]);

export const batteryPacket = () => packet(CMD.BATTERY);
export const findPacket = () => packet(CMD.FIND, [0x55, 0xaa]);
/** Ask the ring to measure heart rate automatically every `minutes`. */
export const hrLogSettingsPacket = (enabled: boolean, minutes: number) => packet(CMD.HR_LOG_SETTINGS, [2, enabled ? 1 : 2, minutes]);
export const autoPacket = (cmd: number, enabled: boolean) => packet(cmd, [2, enabled ? 1 : 0]);
export const stepsPacket = (daysAgo: number) => packet(CMD.STEPS, [daysAgo, 0x0f, 0x00, 0x5f, 0x01]);
export const hrvPacket = (daysAgo: number) => packet(CMD.HRV_LOG, u32le(daysAgo));
/** Today's stress log (the ring keeps one reading every 30 minutes). */
export const stressPacket = () => packet(CMD.STRESS_LOG);
export const realtimeStart = (kind: RealtimeKind) => packet(CMD.REALTIME, [REALTIME[kind], 1]);
export const realtimeStop = (kind: RealtimeKind) => packet(CMD.REALTIME_STOP, [REALTIME[kind], 0, 0]);

/** Heart-rate log request: local midnight of the day, encoded as if it were UTC. */
export function hrLogPacket(day: Date) {
  const midnight = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const ts = Math.floor((midnight.getTime() - midnight.getTimezoneOffset() * 60000) / 1000);
  return packet(CMD.HR_LOG, u32le(ts));
}

export const bigDataRequest = (type: number) => new Uint8Array([CMD.BIG_DATA, type, 0x01, 0x00, 0xff, 0x00, 0xff]);

/* ------------------------------------------------------------------ parsers */
/**
 * Each parser is fed packets until it returns a result. `undefined` = keep waiting.
 */

export type StepSlot = { date: string; slot: number; steps: number; kcal: number; distanceM: number };

export function stepsParser() {
  let newCalories = false;
  let started = false;
  const slots: StepSlot[] = [];
  return (p: Uint8Array): StepSlot[] | undefined => {
    if (!started && p[1] === 0xff) return [];
    if (!started && p[1] === 0xf0) {
      newCalories = p[3] === 1;
      started = true;
      return undefined;
    }
    started = true;
    const y = 2000 + fromBcd(p[1]);
    const m = fromBcd(p[2]);
    const d = fromBcd(p[3]);
    const raw = u16(p, 7);
    slots.push({
      date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      slot: p[4],
      // reported in small calories; newer firmware sends tens of calories
      kcal: (raw * (newCalories ? 10 : 1)) / 1000,
      steps: u16(p, 9),
      distanceM: u16(p, 11),
    });
    if (p[5] >= p[6] - 1) return slots;
    return undefined;
  };
}

/** 288 values, one per 5 minutes from midnight (0 = no reading). */
export function hrLogParser() {
  let size = 0;
  let values: number[] = [];
  let index = 0;
  return (p: Uint8Array): number[] | undefined => {
    const sub = p[1];
    if (sub === 0xff) return [];
    if (sub === 0) {
      size = p[2];
      values = new Array(Math.max(288, size * 13)).fill(0);
      index = 0;
      return size <= 1 ? values.slice(0, 288) : undefined;
    }
    if (sub === 1) {
      for (let i = 6; i < 15; i++) values[index++] = p[i];
    } else {
      for (let i = 2; i < 15; i++) values[index++] = p[i];
    }
    if (sub >= size - 1) return values.slice(0, 288);
    return undefined;
  };
}

/**
 * 48 values, one per 30 minutes from midnight (0 = none). Used for HRV (milliseconds)
 * and stress (1–100). Packet 1 carries 12 values from byte 3, later packets 13 from byte 2.
 */
export function halfHourParser() {
  let total = 0;
  const values = new Array(48).fill(0);
  return (p: Uint8Array): number[] | undefined => {
    const n = p[1];
    if (n === 0xff) return [];
    if (n === 0) {
      total = p[2];
      return total === 1 ? values : undefined;
    }
    const start = n === 1 ? 3 : 2;
    const offset = n === 1 ? 0 : 12 + (n - 2) * 13;
    for (let i = start; i < 15; i++) {
      const idx = offset + (i - start);
      if (idx < 48) values[idx] = p[i];
    }
    // 48 values fill packets 1–4; some firmware doesn't say how many packets follow.
    if ((total > 1 && n >= total - 1) || offset + 13 >= 48) return values;
    return undefined;
  };
}
export const hrvParser = halfHourParser;
export const stressParser = halfHourParser;

export type SleepStageType = 'light' | 'deep' | 'rem' | 'awake';
export type SleepNight = {
  date: string; // the morning you woke up
  start: number; // epoch ms
  end: number;
  stages: [SleepStageType, number][]; // in order, minutes each
};

const STAGE: Record<number, SleepStageType> = { 2: 'light', 3: 'deep', 4: 'rem', 5: 'awake' };

/** Accumulates big-data chunks; returns the full payload once complete. */
export function bigDataAssembler(type: number) {
  let buf: number[] = [];
  let need = -1;
  return (chunk: Uint8Array): Uint8Array | undefined => {
    if (!buf.length && (chunk[0] !== CMD.BIG_DATA || chunk[1] !== type)) return undefined;
    buf.push(...Array.from(chunk));
    if (need < 0 && buf.length >= 4) need = (buf[2] | (buf[3] << 8)) + 6;
    if (need >= 0 && buf.length >= need) return new Uint8Array(buf.slice(0, need));
    return undefined;
  };
}

export function parseSleep(v: Uint8Array, today = new Date()): SleepNight[] {
  const length = v[2] | (v[3] << 8);
  if (length < 2) return [];
  const days = v[6];
  const nights: SleepNight[] = [];
  let i = 7;
  for (let d = 0; d < days && i + 6 <= v.length; d++) {
    const daysAgo = v[i++];
    const dayBytes = v[i++];
    const startMin = u16(v, i);
    i += 2;
    const endMin = u16(v, i);
    i += 2;
    const base = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysAgo);
    const start = new Date(base);
    start.setMinutes(startMin > endMin ? startMin - 1440 : startMin);
    const end = new Date(base);
    end.setMinutes(endMin);
    const stages: [SleepStageType, number][] = [];
    for (let j = 4; j < dayBytes && i + 1 < v.length; j += 2) {
      const type = STAGE[v[i]];
      const min = v[i + 1];
      if (type && min > 0) stages.push([type, min]);
      i += 2;
    }
    const pad = (n: number) => String(n).padStart(2, '0');
    nights.push({
      date: `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`,
      start: start.getTime(),
      end: end.getTime(),
      stages,
    });
  }
  return nights;
}

export type RealtimeReading = { kind: number; value: number } | { kind: number; error: number };
export function parseRealtime(p: Uint8Array): RealtimeReading {
  return p[2] !== 0 ? { kind: p[1], error: p[2] } : { kind: p[1], value: p[3] };
}

export const parseBattery = (p: Uint8Array) => ({ level: p[1], charging: p[2] === 1 });

/** Live step counter the ring pushes while connected (notification 0x73 / 0x12). */
export function parseLiveActivity(p: Uint8Array) {
  if (p[0] !== CMD.NOTIFY || p[1] !== 0x12) return null;
  return {
    steps: (p[2] << 16) | (p[3] << 8) | p[4],
    distanceM: (p[8] << 16) | (p[9] << 8) | p[10],
  };
}
