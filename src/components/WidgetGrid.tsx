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
import { COLS, pack, sizeFor, Slot, WidgetItem, WidgetSize, WIDGET_INFO } from '../lib/dashboard';
import { clay, springs, useTheme } from '../theme';
import { Bob, haptic, Tap } from './ui';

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
  /** Stops idle animations while the dashboard is off screen. */
  paused?: boolean;
};

/**
 * iPhone-style widget grid.
 *  - Hold any widget to enter edit mode (widgets jiggle).
 *  - Drag to move — others slide out of the way and everything snaps to the grid.
 *  - Drag the corner handle (or tap it) to resize: small ↔ wide ↔ large.
 *  - Tap ⊖ to remove. All motion runs on the UI thread.
 */
export default function WidgetGrid({ items, width, edit, onEnterEdit, onChange, onOpen, renderWidget, paused = false }: Props) {
  const cellW = (width - (COLS - 1) * GAP) / COLS;
  const rowH = (cellW - GAP) / 2; // one row unit: two units + a gap make a round bubble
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

  const open = useCallback((item: WidgetItem) => latest.current.onOpen(item), []);

  return (
    <Animated.View style={[{ width }, gridStyle]}>
      {items.map((item, index) =>
        slots[item.id] ? (
          <Shell key={item.id} item={item} index={index} slot={slots[item.id]} edit={edit} paused={paused} rects={rects} cellW={cellW} rowH={rowH} call={call} open={open} renderWidget={renderWidget} />
        ) : null,
      )}
    </Animated.View>
  );
}

type ShellProps = {
  item: WidgetItem;
  index: number;
  slot: Slot;
  edit: boolean;
  paused: boolean;
  rects: SharedValue<Rect[]>;
  cellW: number;
  rowH: number;
  call: (action: string, id: string, a?: number | string, b?: number) => void;
  open: (item: WidgetItem) => void;
  renderWidget: (item: WidgetItem, slot: Slot) => React.ReactNode;
};

/** Re-render a widget only when something it shows actually changed (not on every grid update). */
const sameShell = (a: ShellProps, b: ShellProps) =>
  a.item === b.item &&
  a.index === b.index &&
  a.edit === b.edit &&
  a.paused === b.paused &&
  a.cellW === b.cellW &&
  a.rowH === b.rowH &&
  a.renderWidget === b.renderWidget &&
  a.slot.x === b.slot.x &&
  a.slot.y === b.slot.y &&
  a.slot.w === b.slot.w &&
  a.slot.h === b.slot.h;

const Shell = React.memo(function Shell({ item, index, slot, edit, paused, rects, cellW, rowH, call, open, renderWidget }: ShellProps) {
  const onOpen = useCallback(() => open(item), [open, item]);
  const children = useMemo(() => renderWidget(item, slot), [renderWidget, item, slot.w, slot.h]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const sx = useSharedValue(1);
  const sy = useSharedValue(1);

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
      x.value = withSpring(slot.x, springs.jelly);
      y.value = withSpring(slot.y, springs.jelly);
    }
    w.value = withSpring(slot.w, springs.jelly);
    h.value = withSpring(slot.h, springs.jelly);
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
          scale.value = withSpring(1.06, springs.jelly);
          lift.value = withTiming(1, { duration: 160 });
          if (!editing.value) runOnJS(call)('edit', id);
          runOnJS(haptic)('medium');
        })
        .onUpdate((e) => {
          x.value = startX.value + e.translationX;
          y.value = startY.value + e.translationY;
          // squash & stretch in the direction of travel, by finger speed (max ~6%)
          const nx = Math.min(1, Math.abs(e.velocityX) / 2500);
          const ny = Math.min(1, Math.abs(e.velocityY) / 2500);
          sx.value = withSpring(1 + 0.06 * nx - 0.03 * ny, springs.jelly);
          sy.value = withSpring(1 + 0.06 * ny - 0.03 * nx, springs.jelly);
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
          scale.value = withSpring(1, springs.jelly);
          sx.value = withSpring(1, springs.jelly);
          sy.value = withSpring(1, springs.jelly);
          lift.value = withTiming(0, { duration: 220 });
          x.value = withSpring(homeX.value, springs.jelly);
          y.value = withSpring(homeY.value, springs.jelly, () => {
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
          const cols = baseW.value + e.translationX > cellW * 1.6 ? 3 : 1;
          const rows = Math.max(2, Math.min(5, Math.round((baseH.value + e.translationY + GAP) / (rowH + GAP))));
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
    elevation: 3 + lift.value * 14,
    shadowOpacity: (t.dark ? 0 : 0.1) + lift.value * 0.16,
    shadowRadius: 18 + lift.value * 14,
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { scale: scale.value },
      { scaleX: sx.value },
      { scaleY: sy.value },
      { rotate: `${rot.value}deg` },
    ],
  }));

  const canResize = info.sizes.length > 1;
  const biggest = item.size === info.sizes[info.sizes.length - 1];

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.shell, { shadowColor: t.shadow, shadowOffset: { width: 0, height: 10 }, borderRadius: item.size === 'small' || item.size === 'strip' ? slot.h / 2 : 32 }, style]}>
        <Bob active={item.size === 'small' && !edit && !paused} delay={(index % 3) * 420} amount={3} style={{ flex: 1 }}>
          <View
            style={[
              styles.card,
              {
                // small = round bubble, strip = pill, wide/large = rounded slab
                borderRadius: item.size === 'small' || item.size === 'strip' ? slot.h / 2 : 32,
                backgroundColor: info.dark ? t.prayer : item.size === 'small' && info.bubble ? info.bubble : t.card,
              },
              t.dark ? clay(t) : null,
            ]}
            pointerEvents={edit ? 'none' : 'auto'}
          >
            <Tap onPress={onOpen} disabled={edit} scaleTo={0.95} style={{ flex: 1 }}>
              <Animated.View key={`${item.size}`} entering={FadeIn.duration(260)} style={{ flex: 1 }}>
                {children}
              </Animated.View>
            </Tap>
          </View>
        </Bob>

        {edit ? (
          <Animated.View entering={ZoomIn.springify().damping(14)} exiting={ZoomOut.duration(120)} style={styles.remove}>
            <Tap onPress={remove} scaleTo={0.8} hitSlop={10} haptics={false}>
              <View style={[styles.badge, { backgroundColor: t.card }]}>
                <Ionicons name="remove" size={18} color={t.text} />
              </View>
            </Tap>
          </Animated.View>
        ) : null}

        {edit && canResize ? (
          <GestureDetector gesture={resizeGesture}>
            <Animated.View entering={ZoomIn.springify().damping(14)} exiting={ZoomOut.duration(120)} style={styles.resize} hitSlop={12}>
              <View style={[styles.badge, { backgroundColor: t.tint }]}>
                <Ionicons name={biggest ? 'contract' : 'expand'} size={14} color="#fff" />
              </View>
            </Animated.View>
          </GestureDetector>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}, sameShell);

const styles = StyleSheet.create({
  shell: { position: 'absolute', left: 0, top: 0 },
  card: { flex: 1, borderRadius: 32, overflow: 'hidden' },
  remove: { position: 'absolute', top: 0, left: 0 },
  resize: { position: 'absolute', right: 0, bottom: 0 },
  badge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
