import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { pack, sizeFor, Slot, SPAN, WidgetItem, WidgetSize, WIDGET_INFO } from '../lib/dashboard';
import { springs, useTheme } from '../theme';
import { haptic, Tap } from './ui';

const GAP = 14;
type Rect = Slot & { id: string };

type Props = {
  items: WidgetItem[];
  width: number;
  edit: boolean;
  onEnterEdit: () => void;
  onChange: (items: WidgetItem[]) => void;
  onOpen: (item: WidgetItem) => void;
  renderWidget: (item: WidgetItem, slot: Slot) => React.ReactNode;
};

/**
 * iPhone-style widget grid.
 *  - Hold any widget to enter edit mode (widgets jiggle).
 *  - Drag to move — others slide out of the way and everything snaps to the grid.
 *  - Drag the corner handle (or tap it) to resize: small ↔ wide ↔ large.
 *  - Tap ⊖ to remove. All motion runs on the UI thread.
 */
export default function WidgetGrid({ items, width, edit, onEnterEdit, onChange, onOpen, renderWidget }: Props) {
  const cellW = (width - GAP) / 2;
  const rowH = Math.round(cellW * 0.98);
  const { slots, height } = useMemo(() => pack(items, cellW, rowH, GAP), [items, cellW, rowH]);

  const rects = useSharedValue<Rect[]>([]);
  useEffect(() => {
    rects.value = items.filter((i) => slots[i.id]).map((i) => ({ id: i.id, ...slots[i.id] }));
  }, [items, slots, rects]);

  const gridH = useSharedValue(height);
  useEffect(() => {
    gridH.value = withSpring(height, springs.gentle);
  }, [height, gridH]);
  const gridStyle = useAnimatedStyle(() => ({ height: gridH.value + 8 }));

  // Stable bridge from worklets to the latest props.
  const latest = useRef({ items, onChange, onEnterEdit, onOpen });
  latest.current = { items, onChange, onEnterEdit, onOpen };
  const call = useCallback((action: string, id: string, a?: number | string, b?: number) => {
    const { items: cur, onChange: change } = latest.current;
    const idx = cur.findIndex((i) => i.id === id);
    if (action === 'edit') return latest.current.onEnterEdit();
    if (idx < 0) return;
    if (action === 'move') {
      const to = cur.findIndex((i) => i.id === a);
      if (to < 0 || to === idx) return;
      const next = [...cur];
      const [it] = next.splice(idx, 1);
      next.splice(to, 0, it);
      haptic('select');
      change(next);
    } else if (action === 'resize' || action === 'cycle') {
      const it = cur[idx];
      let size: WidgetSize;
      if (action === 'resize') size = sizeFor(it.type, a as number, b as number);
      else {
        const sizes = WIDGET_INFO[it.type].sizes;
        size = sizes[(sizes.indexOf(it.size) + 1) % sizes.length];
      }
      if (size === it.size) return;
      haptic('medium');
      change(cur.map((x, i) => (i === idx ? { ...x, size } : x)));
    } else if (action === 'remove') {
      haptic('warning');
      change(cur.filter((x) => x.id !== id));
    }
  }, []);

  return (
    <Animated.View style={[{ width }, gridStyle]}>
      {items.map((item, index) =>
        slots[item.id] ? (
          <Shell key={item.id} item={item} index={index} slot={slots[item.id]} edit={edit} rects={rects} cellW={cellW} rowH={rowH} call={call} onOpen={() => latest.current.onOpen(item)}>
            {renderWidget(item, slots[item.id])}
          </Shell>
        ) : null,
      )}
    </Animated.View>
  );
}

function Shell({
  item,
  index,
  slot,
  edit,
  rects,
  cellW,
  rowH,
  call,
  onOpen,
  children,
}: {
  item: WidgetItem;
  index: number;
  slot: Slot;
  edit: boolean;
  rects: SharedValue<Rect[]>;
  cellW: number;
  rowH: number;
  call: (action: string, id: string, a?: number | string, b?: number) => void;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  const t = useTheme();
  const info = WIDGET_INFO[item.type];
  const id = item.id;

  const x = useSharedValue(slot.x);
  const y = useSharedValue(slot.y);
  const w = useSharedValue(slot.w);
  const h = useSharedValue(slot.h);
  const homeX = useSharedValue(slot.x);
  const homeY = useSharedValue(slot.y);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const dragging = useSharedValue(false);
  const editing = useSharedValue(edit);
  const scale = useSharedValue(0.8);
  const opacity = useSharedValue(0);
  const rot = useSharedValue(0);
  const lift = useSharedValue(0);
  const z = useSharedValue(0);
  const lastHover = useSharedValue('');
  const baseW = useSharedValue(0);
  const baseH = useSharedValue(0);
  const lastKey = useSharedValue(0);

  // Appear
  useEffect(() => {
    scale.value = withDelay(index * 35, withSpring(1, springs.bouncy));
    opacity.value = withDelay(index * 35, withTiming(1, { duration: 240 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Glide to new grid slot
  useEffect(() => {
    homeX.value = slot.x;
    homeY.value = slot.y;
    if (!dragging.value) {
      x.value = withSpring(slot.x, springs.snappy);
      y.value = withSpring(slot.y, springs.snappy);
    }
    w.value = withSpring(slot.w, springs.snappy);
    h.value = withSpring(slot.h, springs.snappy);
  }, [slot.x, slot.y, slot.w, slot.h, x, y, w, h, homeX, homeY, dragging]);

  // Jiggle in edit mode
  useEffect(() => {
    editing.value = edit;
    if (edit) {
      const amp = 0.9 + (index % 3) * 0.25;
      rot.value = withDelay(
        (index % 4) * 50,
        withRepeat(
          withSequence(
            withTiming(-amp, { duration: 125, easing: Easing.inOut(Easing.sin) }),
            withTiming(amp, { duration: 125, easing: Easing.inOut(Easing.sin) }),
          ),
          -1,
          true,
        ),
      );
    } else {
      cancelAnimation(rot);
      rot.value = withTiming(0, { duration: 160 });
    }
  }, [edit, index, rot, editing]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(320)
        .onStart(() => {
          dragging.value = true;
          startX.value = x.value;
          startY.value = y.value;
          z.value = 100;
          lastHover.value = '';
          scale.value = withSpring(1.06, springs.snappy);
          lift.value = withTiming(1, { duration: 160 });
          if (!editing.value) runOnJS(call)('edit', id);
          runOnJS(haptic)('medium');
        })
        .onUpdate((e) => {
          x.value = startX.value + e.translationX;
          y.value = startY.value + e.translationY;
          const cx = x.value + w.value / 2;
          const cy = y.value + h.value / 2;
          const rs = rects.value;
          let hit = '';
          for (let i = 0; i < rs.length; i++) {
            const r = rs[i];
            if (r.id === id) continue;
            const ix = r.w * 0.22;
            const iy = r.h * 0.22;
            if (cx > r.x + ix && cx < r.x + r.w - ix && cy > r.y + iy && cy < r.y + r.h - iy) {
              hit = r.id;
              break;
            }
          }
          if (hit && hit !== lastHover.value) {
            lastHover.value = hit;
            runOnJS(call)('move', id, hit);
          } else if (!hit) lastHover.value = '';
        })
        .onFinalize(() => {
          if (!dragging.value) return;
          dragging.value = false;
          scale.value = withSpring(1, springs.bouncy);
          lift.value = withTiming(0, { duration: 220 });
          x.value = withSpring(homeX.value, springs.snappy);
          y.value = withSpring(homeY.value, springs.snappy, () => {
            z.value = 0;
          });
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, call],
  );

  const resizePan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(4)
        .onStart(() => {
          baseW.value = w.value;
          baseH.value = h.value;
          lastKey.value = 0;
          z.value = 50;
        })
        .onUpdate((e) => {
          const cols = baseW.value + e.translationX > cellW * 1.45 ? 2 : 1;
          const rows = baseH.value + e.translationY > rowH * 1.45 ? 2 : 1;
          const key = cols * 10 + rows;
          if (key !== lastKey.value) {
            lastKey.value = key;
            runOnJS(call)('resize', id, cols, rows);
          }
        })
        .onFinalize(() => {
          z.value = withDelay(400, withTiming(0, { duration: 0 }));
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, call, cellW, rowH],
  );
  const resizeTap = useMemo(() => Gesture.Tap().onEnd(() => runOnJS(call)('cycle', id)), [id, call]);
  const resizeGesture = useMemo(() => Gesture.Exclusive(resizePan, resizeTap), [resizePan, resizeTap]);

  const remove = () => {
    opacity.value = withTiming(0, { duration: 170 });
    scale.value = withTiming(0.5, { duration: 170 }, (f) => {
      if (f) runOnJS(call)('remove', id);
    });
  };

  const style = useAnimatedStyle(() => ({
    width: w.value,
    height: h.value,
    opacity: opacity.value,
    zIndex: z.value,
    elevation: lift.value * 14,
    shadowOpacity: (t.dark ? 0 : 0.05) + lift.value * 0.18,
    shadowRadius: 12 + lift.value * 16,
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }, { rotate: `${rot.value}deg` }],
  }));

  const canResize = info.sizes.length > 1;
  const [cols, rows] = SPAN[item.size];

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.shell, { shadowColor: '#000', shadowOffset: { width: 0, height: 8 } }, style]}>
        <View style={[styles.card, { backgroundColor: info.dark ? (t.dark ? '#1C1C1E' : '#111114') : t.card }]} pointerEvents={edit ? 'none' : 'auto'}>
          <Tap onPress={onOpen} disabled={edit} scaleTo={0.97} style={{ flex: 1 }}>
            <Animated.View key={`${item.size}`} entering={FadeIn.duration(260)} style={{ flex: 1 }}>
              {children}
            </Animated.View>
          </Tap>
        </View>

        {edit ? (
          <Animated.View entering={ZoomIn.springify().damping(14)} exiting={ZoomOut.duration(120)} style={styles.remove}>
            <Tap onPress={remove} scaleTo={0.8} hitSlop={10} haptics={false}>
              <View style={[styles.badge, { backgroundColor: t.dark ? '#3A3A3C' : '#E5E5EA' }]}>
                <Ionicons name="remove" size={18} color={t.text} />
              </View>
            </Tap>
          </Animated.View>
        ) : null}

        {edit && canResize ? (
          <GestureDetector gesture={resizeGesture}>
            <Animated.View entering={ZoomIn.springify().damping(14)} exiting={ZoomOut.duration(120)} style={styles.resize} hitSlop={12}>
              <View style={[styles.badge, { backgroundColor: t.tint }]}>
                <Ionicons name={cols === 2 && rows === 2 ? 'contract' : 'expand'} size={14} color="#fff" />
              </View>
            </Animated.View>
          </GestureDetector>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  shell: { position: 'absolute', left: 0, top: 0 },
  card: { flex: 1, borderRadius: 24, overflow: 'hidden' },
  remove: { position: 'absolute', top: 6, left: 6 },
  resize: { position: 'absolute', right: 6, bottom: 6 },
  badge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
