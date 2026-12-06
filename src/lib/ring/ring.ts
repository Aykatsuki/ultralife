import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { addDays, todayKey } from '../dates';
import { patchFitness, summariseHr, summariseSleep, summariseSteps } from '../fitness';
import { fromBase64, toBase64 } from './base64';
import * as P from './protocol';

/* ------------------------------------------------------------------ library */

/**
 * The Bluetooth library is native code that Expo Go doesn't include, so it's only
 * loaded when present (the installed APK / iOS build). Everything else in the app
 * works without it.
 */
function loadBle(): any | null {
  if (!NativeModules.BlePlx) return null;
  try {
    return require('react-native-ble-plx');
  } catch {
    return null;
  }
}
const Ble = loadBle();
export const ringSupported = !!Ble;

let manager: any = null;
function mgr() {
  if (!Ble) return null;
  if (!manager) {
    try {
      manager = new Ble.BleManager();
    } catch {
      return null;
    }
  }
  return manager;
}

/* ------------------------------------------------------------------ state */

export type RingStatus = 'unsupported' | 'unpaired' | 'disconnected' | 'connecting' | 'connected' | 'syncing';
export type RingState = {
  status: RingStatus;
  device?: { id: string; name: string };
  battery?: number;
  charging?: boolean;
  lastSync?: number;
  error?: string;
  progress?: string;
  liveSteps?: number;
  measuring?: P.RealtimeKind | null;
  streaming?: boolean;
};

let state: RingState = { status: ringSupported ? 'unpaired' : 'unsupported' };
const subs = new Set<() => void>();
function set(p: Partial<RingState>) {
  state = { ...state, ...p };
  subs.forEach((s) => s());
}
export const getRing = () => state;

export function useRing() {
  const [, force] = useState(0);
  useEffect(() => {
    const s = () => force((n) => n + 1);
    subs.add(s);
    loadPaired();
    return () => {
      subs.delete(s);
    };
  }, []);
  return state;
}

const KEY = 'ul:ring';
let loaded: Promise<void> | null = null;
function loadPaired() {
  if (!loaded)
    loaded = AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const d = JSON.parse(raw);
        if (d.device) set({ device: d.device, lastSync: d.lastSync, status: ringSupported ? 'disconnected' : 'unsupported' });
      })
      .catch(() => {});
  return loaded;
}
const persist = () => AsyncStorage.setItem(KEY, JSON.stringify({ device: state.device, lastSync: state.lastSync })).catch(() => {});

let weightKg = 70;
/** Body weight improves the calorie estimate when the ring's own figure looks wrong. */
export const setRingWeight = (kg?: number) => {
  if (kg) weightKg = kg;
};

/* ------------------------------------------------------------------ helpers */

function friendly(e: any): string {
  const code = e?.errorCode;
  const msg: string = e?.message || String(e);
  if (code === 102 || /powered ?off/i.test(msg)) return 'Bluetooth is off. Turn it on and try again.';
  if (code === 101 || /unauthori[sz]ed|permission/i.test(msg)) return 'UltraLife needs Bluetooth permission. Allow it in your phone’s settings.';
  if (code === 201 || /disconnected/i.test(msg)) return 'The ring disconnected. Keep it close to your phone and try again.';
  if (/timed out|timeout|did not respond/i.test(msg)) return 'The ring didn’t respond. Make sure it’s charged and nearby.';
  if (/not connected/i.test(msg)) return 'The ring isn’t connected.';
  return msg;
}

async function askPermissions() {
  if (Platform.OS !== 'android') return true;
  const api = Number(Platform.Version);
  const P_ = PermissionsAndroid.PERMISSIONS as any;
  const perms: string[] = api >= 31 ? [P_.BLUETOOTH_SCAN, P_.BLUETOOTH_CONNECT, P_.ACCESS_FINE_LOCATION] : [P_.ACCESS_FINE_LOCATION];
  const res = await PermissionsAndroid.requestMultiple(perms as any);
  const ok = (p: string) => (res as any)[p] === PermissionsAndroid.RESULTS.GRANTED;
  return api >= 31 ? ok(P_.BLUETOOTH_SCAN) && ok(P_.BLUETOOTH_CONNECT) : ok(P_.ACCESS_FINE_LOCATION);
}

async function ensurePoweredOn() {
  const m = mgr();
  if (!m) throw new Error('Bluetooth isn’t available in this version of the app.');
  let s: string = await m.state();
  if (s === 'Unknown' || s === 'Resetting') {
    s = await new Promise<string>((resolve) => {
      const t = setTimeout(() => {
        sub.remove();
        resolve(s);
      }, 3000);
      const sub = m.onStateChange((ns: string) => {
        if (ns !== 'Unknown' && ns !== 'Resetting') {
          clearTimeout(t);
          sub.remove();
          resolve(ns);
        }
      }, true);
    });
  }
  if (s === 'Unauthorized') throw new Error('UltraLife needs Bluetooth permission. Allow it in your phone’s settings.');
  if (s !== 'PoweredOn') throw new Error('Bluetooth is off. Turn it on and try again.');
}

/* ------------------------------------------------------------------ scanning */

export type FoundRing = { id: string; name: string; rssi: number; likely: boolean };

/** Scan for nearby Bluetooth devices. Returns a stop function. Likely rings are listed first. */
export async function scan(onUpdate: (list: FoundRing[]) => void, onDone: () => void): Promise<() => void> {
  const m = mgr();
  if (!m) throw new Error('Bluetooth isn’t available in this version of the app.');
  if (!(await askPermissions())) throw new Error('UltraLife needs Bluetooth permission to find your ring.');
  await ensurePoweredOn();
  const found = new Map<string, FoundRing>();
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    try {
      m.stopDeviceScan();
    } catch {}
    onDone();
  };
  const timer = setTimeout(stop, 20000);
  m.startDeviceScan(null, { allowDuplicates: false }, (err: any, d: any) => {
    if (err) {
      set({ error: friendly(err) });
      stop();
      return;
    }
    const name: string | null = d?.name || d?.localName;
    if (!d || !name) return;
    const likely = P.RING_NAME.test(name) || (d.serviceUUIDs || []).some((u: string) => u.toLowerCase() === P.UART_SERVICE);
    found.set(d.id, { id: d.id, name, rssi: d.rssi ?? -100, likely });
    onUpdate([...found.values()].sort((a, b) => Number(b.likely) - Number(a.likely) || b.rssi - a.rssi));
  });
  return stop;
}

/* ------------------------------------------------------------------ connection */

let device: any = null;
let hasBig = false;
let bleSubs: { remove: () => void }[] = [];
let connecting: Promise<void> | null = null;
const listeners = new Set<(p: Uint8Array, big: boolean) => void>();

function cleanup() {
  bleSubs.forEach((s) => {
    try {
      s.remove();
    } catch {}
  });
  bleSubs = [];
  device = null;
  listeners.clear();
}

function onPacket(p: Uint8Array, big: boolean) {
  if (!big && p[0] === P.CMD.NOTIFY) {
    const live = P.parseLiveActivity(p);
    if (live) set({ liveSteps: live.steps });
    if (p[1] === 0x0c) set({ battery: p[2], charging: p[3] === 1 });
  }
  listeners.forEach((l) => l(p, big));
}

export function connect(): Promise<void> {
  if (!connecting) connecting = doConnect().finally(() => (connecting = null));
  return connecting;
}

async function doConnect() {
  await loadPaired();
  const m = mgr();
  if (!m) throw new Error('Bluetooth isn’t available in this version of the app.');
  if (!state.device) throw new Error('No ring paired yet.');
  if (device && (state.status === 'connected' || state.status === 'syncing')) return;
  if (!(await askPermissions())) throw new Error('UltraLife needs Bluetooth permission to connect to your ring.');
  await ensurePoweredOn();
  set({ status: 'connecting', error: undefined });
  try {
    const d = await m.connectToDevice(state.device.id, { timeout: 15000, ...(Platform.OS === 'android' ? { requestMTU: 247 } : {}) });
    await d.discoverAllServicesAndCharacteristics();
    const services: any[] = await d.services();
    hasBig = services.some((s) => s.uuid.toLowerCase() === P.BIG_SERVICE);
    device = d;
    bleSubs.push(
      m.onDeviceDisconnected(d.id, () => {
        cleanup();
        set({ status: 'disconnected', streaming: false, measuring: null, liveSteps: undefined });
      }),
    );
    bleSubs.push(
      m.monitorCharacteristicForDevice(d.id, P.UART_SERVICE, P.UART_NOTIFY, (_e: any, c: any) => {
        if (c?.value) onPacket(fromBase64(c.value), false);
      }),
    );
    if (hasBig)
      bleSubs.push(
        m.monitorCharacteristicForDevice(d.id, P.BIG_SERVICE, P.BIG_NOTIFY, (_e: any, c: any) => {
          if (c?.value) onPacket(fromBase64(c.value), true);
        }),
      );
    set({ status: 'connected' });
  } catch (e) {
    cleanup();
    set({ status: 'disconnected', error: friendly(e) });
    throw new Error(friendly(e));
  }
}

export async function disconnect() {
  const m = mgr();
  const id = device?.id;
  cleanup();
  if (m && id) await m.cancelDeviceConnection(id).catch(() => {});
  if (state.device && ringSupported) set({ status: 'disconnected', streaming: false, measuring: null, liveSteps: undefined });
}

export async function pair(r: FoundRing) {
  await disconnect();
  set({ device: { id: r.id, name: r.name }, lastSync: undefined, battery: undefined, status: 'disconnected', error: undefined });
  await persist();
  await sync({ firstTime: true });
}

export async function forget() {
  await disconnect();
  await AsyncStorage.removeItem(KEY).catch(() => {});
  set({ device: undefined, lastSync: undefined, battery: undefined, status: ringSupported ? 'unpaired' : 'unsupported', error: undefined });
}

/* ------------------------------------------------------------------ requests */

async function write(bytes: Uint8Array, big = false) {
  const m = mgr();
  if (!m || !device) throw new Error('Ring not connected');
  const b64 = toBase64(bytes);
  if (big) {
    try {
      await m.writeCharacteristicWithResponseForDevice(device.id, P.BIG_SERVICE, P.BIG_WRITE, b64);
    } catch {
      await m.writeCharacteristicWithoutResponseForDevice(device.id, P.BIG_SERVICE, P.BIG_WRITE, b64);
    }
  } else await m.writeCharacteristicWithoutResponseForDevice(device.id, P.UART_SERVICE, P.UART_WRITE, b64);
}

let chain: Promise<unknown> = Promise.resolve();
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = chain.catch(() => {}).then(job);
  chain = next;
  return next;
}

/** Send a command and feed matching replies to `parse` until it returns a result. */
function request<T>(bytes: Uint8Array, cmd: number, parse: (p: Uint8Array) => T | undefined, opts: { big?: boolean; timeout?: number } = {}): Promise<T> {
  return serial(
    () =>
      new Promise<T>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout>;
        const done = () => {
          clearTimeout(timer);
          listeners.delete(l);
        };
        const arm = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            done();
            reject(new Error('Ring did not respond'));
          }, opts.timeout ?? 4000);
        };
        const l = (p: Uint8Array, big: boolean) => {
          // Big-data replies arrive in chunks; only the first starts with the command byte,
          // so every big-data chunk goes to the parser (which checks the header itself).
          if (!!opts.big !== big || (!big && p[0] !== cmd)) return;
          arm();
          let r: T | undefined;
          try {
            r = parse(p);
          } catch (e) {
            done();
            reject(e);
            return;
          }
          if (r !== undefined) {
            done();
            resolve(r);
          }
        };
        listeners.add(l);
        arm();
        write(bytes, opts.big).catch((e) => {
          done();
          reject(e);
        });
      }),
  );
}

export const findRing = () => write(P.findPacket()).catch((e) => Promise.reject(new Error(friendly(e))));

/* ------------------------------------------------------------------ sync */

let syncing: Promise<void> | null = null;

/** Download steps, heart rate, HRV and sleep from the ring into your fitness log. */
export function sync(opts: { firstTime?: boolean } = {}) {
  if (!syncing) syncing = doSync(opts).finally(() => (syncing = null));
  return syncing;
}

const hrvAvg = (v: number[]) => {
  const x = v.filter((n) => n > 0);
  return x.length ? Math.round(x.reduce((a, b) => a + b, 0) / x.length) : undefined;
};

async function doSync({ firstTime }: { firstTime?: boolean }) {
  if (state.streaming || state.measuring) return;
  await connect();
  set({ status: 'syncing', progress: 'Setting the ring’s clock…', error: undefined });
  try {
    await request(P.setTimePacket(), P.CMD.SET_TIME, () => true, { timeout: 2500 }).catch(() => {});
    const bat = await request(P.batteryPacket(), P.CMD.BATTERY, P.parseBattery).catch(() => null);
    if (bat) set({ battery: bat.level, charging: bat.charging });

    if (firstTime || !state.lastSync) {
      // Ask the ring to record heart rate every 5 minutes, plus SpO2 and HRV, all day.
      await request(P.hrLogSettingsPacket(true, 5), P.CMD.HR_LOG_SETTINGS, () => true, { timeout: 2500 }).catch(() => {});
      await request(P.autoPacket(P.CMD.SPO2_AUTO, true), P.CMD.SPO2_AUTO, () => true, { timeout: 2500 }).catch(() => {});
      await request(P.autoPacket(P.CMD.HRV_AUTO, true), P.CMD.HRV_AUTO, () => true, { timeout: 2500 }).catch(() => {});
      await request(P.autoPacket(P.CMD.STRESS_AUTO, true), P.CMD.STRESS_AUTO, () => true, { timeout: 2500 }).catch(() => {});
    }

    const since = state.lastSync ? Math.ceil((Date.now() - state.lastSync) / 86400000) + 1 : 7;
    const days = Math.max(1, Math.min(7, since));
    const today = todayKey();

    for (let d = 0; d < days; d++) {
      const date = addDays(today, -d);
      set({ progress: days > 1 ? `Syncing ${d === 0 ? 'today' : `${d} day${d === 1 ? '' : 's'} ago`}…` : 'Syncing today…' });

      const slots = await request(P.stepsPacket(d), P.CMD.STEPS, P.stepsParser(), { timeout: 4000 }).catch(() => null);
      if (slots && slots.length) {
        const s = summariseSteps(slots.filter((x) => x.date === date).length ? slots.filter((x) => x.date === date) : slots, weightKg);
        await patchFitness(date, (f) => ({ ...f, ...s, syncedAt: Date.now() }));
      }

      const [y, m, dd] = date.split('-').map(Number);
      const hr = await request(P.hrLogPacket(new Date(y, m - 1, dd)), P.CMD.HR_LOG, P.hrLogParser(), { timeout: 4000 }).catch(() => null);
      if (hr && hr.some((v) => v > 0)) {
        // Blank out future slots for today
        if (d === 0) {
          const now = new Date();
          const slot = Math.floor((now.getHours() * 60 + now.getMinutes()) / 5) + 1;
          for (let i = slot; i < hr.length; i++) hr[i] = 0;
        }
        await patchFitness(date, (f) => ({ ...f, hr, ...summariseHr(hr), syncedAt: Date.now() }));
      }

      const hrv = await request(P.hrvPacket(d), P.CMD.HRV_LOG, P.hrvParser(), { timeout: 3000 }).catch(() => null);
      if (hrv && hrv.some((v) => v > 0)) await patchFitness(date, (f) => ({ ...f, hrv, hrvAvg: hrvAvg(hrv) }));
    }

    // Stress: the ring only keeps today's half-hourly readings.
    set({ progress: 'Syncing stress…' });
    const stress = await request(P.stressPacket(), P.CMD.STRESS_LOG, P.stressParser(), { timeout: 3000 }).catch(() => null);
    if (stress && stress.some((v) => v > 0)) {
      await patchFitness(today, (f) => ({ ...f, stress, stressAvg: hrvAvg(stress) }));
    }

    if (hasBig) {
      set({ progress: 'Syncing sleep…' });
      const raw = await request(P.bigDataRequest(P.BIG.SLEEP), P.CMD.BIG_DATA, P.bigDataAssembler(P.BIG.SLEEP), { big: true, timeout: 5000 }).catch(
        () => null,
      );
      if (raw) {
        const oldest = addDays(today, -days);
        for (const night of P.parseSleep(raw)) {
          if (night.date < oldest || !night.stages.length) continue;
          await patchFitness(night.date, (f) => ({ ...f, sleep: summariseSleep(night) }));
        }
      }
    }

    set({ lastSync: Date.now(), progress: undefined });
    persist();
  } catch (e) {
    set({ error: friendly(e), progress: undefined });
    throw new Error(friendly(e));
  } finally {
    set({ status: device ? 'connected' : state.device ? 'disconnected' : 'unpaired', progress: undefined });
  }
}

/* ------------------------------------------------------------------ live readings */

const LABEL: Record<P.RealtimeKind, string> = { HR: 'heart rate', SPO2: 'blood oxygen', STRESS: 'stress', HRV: 'HRV' };

/** Take a one-off reading (about 20–40 seconds). Saved to today's log. */
export async function measure(kind: P.RealtimeKind): Promise<number> {
  if (state.measuring || state.streaming) throw new Error('A measurement is already running.');
  await connect();
  set({ measuring: kind, error: undefined });
  const want = kind === 'HR' ? 6 : kind === 'SPO2' ? 3 : 2; // stress & HRV: 2 readings
  try {
    const value = await serial(
      () =>
        new Promise<number>((resolve, reject) => {
          const values: number[] = [];
          const finish = (err?: Error) => {
            clearTimeout(timer);
            listeners.delete(l);
            write(P.realtimeStop(kind)).catch(() => {});
            if (err) return reject(err);
            if (!values.length) return reject(new Error(`Couldn’t get a ${LABEL[kind]} reading. Keep your hand still with the ring snug on your finger.`));
            const sorted = [...values].sort((a, b) => a - b);
            resolve(sorted[Math.floor(sorted.length / 2)]);
          };
          const timer = setTimeout(() => finish(), kind === 'HR' ? 35000 : 45000);
          const l = (p: Uint8Array, big: boolean) => {
            if (big || p[0] !== P.CMD.REALTIME || p[1] !== P.REALTIME[kind]) return;
            const r = P.parseRealtime(p);
            if ('error' in r) {
              if (r.error === 2) return; // still measuring
              finish(new Error(r.error === 1 ? 'The ring isn’t sitting right. Wear it snugly with the sensor on the palm side.' : `The ring reported an error (${r.error}).`));
              return;
            }
            if (r.value > 0) {
              values.push(r.value);
              if (values.length >= want) finish();
            }
          };
          listeners.add(l);
          write(P.realtimeStart(kind)).catch((e) => finish(e));
        }),
    );
    const key = kind === 'HR' ? 'hr' : kind === 'SPO2' ? 'spo2' : kind === 'STRESS' ? 'stress' : 'hrv';
    await patchFitness(todayKey(), (f) => ({ ...f, spot: { ...(f.spot ?? {}), [key]: { value, at: Date.now() } } }));
    return value;
  } catch (e) {
    throw new Error(friendly(e));
  } finally {
    set({ measuring: null });
  }
}

/** Stream heart rate continuously (for a live workout). Returns a stop function. */
export async function streamHeartRate(onHr: (bpm: number) => void): Promise<() => void> {
  await connect();
  if (syncing) await syncing.catch(() => {});
  set({ streaming: true });
  const l = (p: Uint8Array, big: boolean) => {
    if (big || p[0] !== P.CMD.REALTIME || p[1] !== P.REALTIME.HR) return;
    const r = P.parseRealtime(p);
    if ('value' in r && r.value > 0) onHr(r.value);
  };
  listeners.add(l);
  await write(P.realtimeStart('HR')).catch(() => {});
  // The ring stops a reading after a while, so keep asking.
  const keepAlive = setInterval(() => write(P.realtimeStart('HR')).catch(() => {}), 20000);
  return () => {
    clearInterval(keepAlive);
    listeners.delete(l);
    write(P.realtimeStop('HR')).catch(() => {});
    set({ streaming: false });
  };
}

/* ------------------------------------------------------------------ auto sync */

/** Mounted once while signed in: syncs when the app opens and lets go of the ring in the background. */
export function useRingAutoSync(weight?: number) {
  useEffect(() => {
    setRingWeight(weight);
  }, [weight]);
  useEffect(() => {
    if (!ringSupported) return;
    let cancelled = false;
    const maybeSync = async () => {
      await loadPaired();
      if (cancelled || !state.device) return;
      if (state.lastSync && Date.now() - state.lastSync < 10 * 60000) return;
      sync().catch(() => {});
    };
    maybeSync();
    const s = AppState.addEventListener('change', (st) => {
      if (st === 'active') maybeSync();
      else if (st === 'background' && !state.streaming) disconnect();
    });
    return () => {
      cancelled = true;
      s.remove();
    };
  }, []);
}
