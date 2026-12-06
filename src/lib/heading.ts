import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { DeviceMotion } from 'expo-sensors';
import { useSharedValue, withSpring } from 'react-native-reanimated';
import { angleDiff } from './prayer';
import { haptic } from '../components/ui';

/**
 * Fused compass heading.
 *
 * The phone's location "heading" is accurate (true north) but only updates a few
 * times a second, which makes a needle look jumpy. The motion sensor updates
 * ~60 times a second but isn't anchored to north. We use the motion sensor for
 * smooth movement and continuously correct it with the location heading
 * (a complementary filter), so the dial is both fluid and correct.
 */

type Listener = (heading: number, accuracy: number) => void;
const listeners = new Set<Listener>();
let stop: (() => void) | null = null;

const norm = (a: number) => ((a % 360) + 360) % 360;

/** Stop a sensor subscription without letting a platform quirk crash the screen. */
const safeRemove = (s?: { remove: () => void } | null) => {
  try {
    s?.remove();
  } catch {}
};

function start() {
  let cancelled = false;
  const subs: { remove: () => void }[] = [];
  stop = () => {
    cancelled = true;
    subs.forEach(safeRemove);
  };

  let accuracy = 3;
  let yaw: number | null = null;           // motion-sensor yaw, degrees
  let offset: number | null = null;        // heading = sign * yaw + offset
  let sign = -1;                           // most platforms report yaw counter-clockwise
  let score = -3;                          // evidence for the sign, learned from real movement
  let lastAbs: number | null = null;
  let lastYawAtAbs: number | null = null;
  let lastMotion = 0;

  const emit = (h: number) => {
    const v = norm(h);
    listeners.forEach((l) => l(v, accuracy));
  };

  (async () => {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted' || cancelled) return;

    const hs = await Location.watchHeadingAsync((h) => {
      const abs = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      accuracy = h.accuracy ?? 3;
      if (yaw != null) {
        if (lastAbs != null && lastYawAtAbs != null) {
          const dA = angleDiff(abs, lastAbs);
          const dY = angleDiff(yaw, lastYawAtAbs);
          if (Math.abs(dA) > 3 && Math.abs(dY) > 3) {
            score = Math.max(-8, Math.min(8, score + (dA * dY > 0 ? 1 : -1)));
            const nextSign = score >= 0 ? 1 : -1;
            if (nextSign !== sign) {
              sign = nextSign;
              offset = null;
            }
          }
        }
        lastAbs = abs;
        lastYawAtAbs = yaw;
        const target = angleDiff(abs, sign * yaw);
        offset = offset == null ? target : offset + angleDiff(target, offset) * 0.12;
      }
      // If the motion sensor isn't delivering, fall back to the heading itself.
      if (Date.now() - lastMotion > 400) emit(abs);
    });
    if (cancelled) return safeRemove(hs);
    subs.push(hs);

    try {
      if (!(await DeviceMotion.isAvailableAsync())) return;
      if (Platform.OS === 'ios') {
        const p = await DeviceMotion.requestPermissionsAsync();
        if (p.status !== 'granted') return;
      }
      DeviceMotion.setUpdateInterval(16);
      const ms = DeviceMotion.addListener((m) => {
        const a = m.rotation?.alpha;
        if (a == null || isNaN(a)) return;
        yaw = norm((a * 180) / Math.PI);
        if (offset == null) return;
        lastMotion = Date.now();
        emit(sign * yaw + offset);
      });
      if (cancelled) safeRemove(ms);
      else subs.push(ms);
    } catch {
      // motion sensor unavailable — heading-only mode still works
    }
  })().catch(() => {});
}

export function subscribeHeading(l: Listener): () => void {
  listeners.add(l);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(l);
    if (!listeners.size && stop) {
      stop();
      stop = null;
    }
  };
}

/**
 * Drives a compass. `rotation` is a Reanimated shared value (dial angle in degrees,
 * unwrapped so it never spins the long way round) that animates on the UI thread.
 * React state (`heading`, `facing`) only updates a few times a second.
 */
export function useCompass(active: boolean, qibla: number, tolerance: number) {
  const rotation = useSharedValue(0);
  const [heading, setHeading] = useState<number | null>(null);
  const [facing, setFacing] = useState(false);
  const [accuracy, setAccuracy] = useState(3);
  const target = useRef({ qibla, tolerance });
  target.current = { qibla, tolerance };

  useEffect(() => {
    if (!active) return;
    let unwrapped: number | null = null;
    let last: number | null = null;
    let lastUi = 0;
    let wasFacing = false;

    const unsub = subscribeHeading((h, acc) => {
      const dial = -h;
      if (unwrapped == null || last == null) {
        unwrapped = dial;
        rotation.value = dial;
      } else {
        unwrapped += angleDiff(dial, last);
        rotation.value = withSpring(unwrapped, { damping: 15, stiffness: 70, mass: 1 }); // Pebble 'level' spring: gel-like, settles < 800 ms
      }
      last = dial;

      const f = Math.abs(angleDiff(h, target.current.qibla)) <= target.current.tolerance;
      if (f !== wasFacing) {
        wasFacing = f;
        setFacing(f);
        if (f) haptic('success');
      }
      const now = Date.now();
      if (now - lastUi > 150) {
        lastUi = now;
        setHeading(Math.round(h));
        setAccuracy(acc);
      }
    });
    return unsub;
  }, [active, rotation]);

  return { rotation, heading, facing, accuracy };
}
