import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Line, Path } from 'react-native-svg';
import Ring from './Ring';
import type { SleepStageType } from '../lib/ring/protocol';
import { font, useTheme, fonts } from '../theme';

export const fitColors = {
  move: '#FF8A3D',
  exercise: '#3DD68C',
  steps: '#38B6FF',
  heart: '#F472B6',
  sleep: '#6C4CF5',
  spo2: '#38B6FF',
  hrv: '#9B85FF',
  stress: '#14B8A6',
  weight: '#FF9F0A',
  workout: '#FF9F0A',
};

export const stageColors: Record<SleepStageType, string> = {
  deep: '#4C34A0',
  light: '#9B85FF',
  rem: '#38B6FF',
  awake: '#FFB547',
};

/** Three concentric rings — Move, Exercise, Steps — like Apple's activity rings. */
export function ActivityRings({ size, values }: { size: number; values: { value: number; goal: number; color: string }[] }) {
  const stroke = Math.max(8, size * 0.1);
  const gap = Math.max(2, size * 0.015);
  return (
    <View style={{ width: size, height: size }}>
      {values.map((v, i) => {
        const s = size - i * 2 * (stroke + gap);
        if (s <= stroke * 2) return null;
        return (
          <View key={i} style={{ position: 'absolute', left: (size - s) / 2, top: (size - s) / 2 }}>
            <Ring value={v.value} goal={v.goal} color={v.color} size={s} stroke={stroke} overIsBad={false} label=" " />
          </View>
        );
      })}
    </View>
  );
}

/** Simple animated bar chart with an optional dashed goal line. */
export function Bars({
  values,
  color,
  height = 110,
  goal,
  labels,
  highlight,
}: {
  values: number[];
  color: string;
  height?: number;
  goal?: number;
  labels?: string[];
  highlight?: number;
}) {
  const t = useTheme();
  const max = Math.max(1, goal ? goal * 1.15 : 0, ...values);
  const gap = values.length > 12 ? 2 : 6;
  return (
    <View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end' }}>
        {goal ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: (goal / max) * height, borderTopWidth: 1, borderStyle: 'dashed', borderColor: t.textTertiary }} /> : null}
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, marginHorizontal: gap / 2, height: '100%', justifyContent: 'flex-end' }}>
            <Animated.View entering={FadeIn.delay(i * 12).duration(300)}>
              <View
                style={{
                  height: Math.max(v > 0 ? 3 : 2, (v / max) * height),
                  borderRadius: 999,
                  backgroundColor: v > 0 ? color : t.track,
                  opacity: highlight == null || highlight === i ? 1 : 0.55,
                }}
              />
            </Animated.View>
          </View>
        ))}
      </View>
      {labels ? (
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          {labels.map((l, i) => (
            <Text key={i} style={[font.caption, { flex: 1, textAlign: 'center', color: t.textSecondary, fontSize: 10 }]} numberOfLines={1}>
              {l}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Line chart for evenly-spaced readings; zeros are gaps. */
export function LineChart({ values, color, height = 120, minY, maxY }: { values: number[]; color: string; height?: number; minY?: number; maxY?: number }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const pts = values.map((v, i) => [i, v] as const).filter(([, v]) => v > 0);
  const lo = minY ?? (pts.length ? Math.min(...pts.map(([, v]) => v)) - 5 : 0);
  const hi = maxY ?? (pts.length ? Math.max(...pts.map(([, v]) => v)) + 5 : 1);
  const x = (i: number) => (values.length > 1 ? (i / (values.length - 1)) * w : w / 2);
  const y = (v: number) => height - ((v - lo) / Math.max(1, hi - lo)) * height;
  let d = '';
  let prev = -10;
  for (const [i, v] of pts) {
    d += `${i - prev > 3 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
    prev = i;
  }
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height }}>
      {w ? (
        <Svg width={w} height={height}>
          {[0.25, 0.5, 0.75].map((f) => (
            <Line key={f} x1={0} x2={w} y1={height * f} y2={height * f} stroke={t.separator} strokeWidth={0.5} />
          ))}
          <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
      ) : null}
    </View>
  );
}

/** Horizontal bar showing the night's sleep stages in order. */
export function StageBar({ stages, height = 22 }: { stages: [SleepStageType, number][]; height?: number }) {
  const total = stages.reduce((a, [, m]) => a + m, 0) || 1;
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: 6, overflow: 'hidden' }}>
      {stages.map(([s, m], i) => (
        <View key={i} style={{ flex: m / total, backgroundColor: stageColors[s], marginTop: s === 'awake' ? 0 : s === 'rem' ? 3 : s === 'light' ? 6 : 9 }} />
      ))}
    </View>
  );
}

export function Stat({ label, value, unit, color }: { label: string; value: string; unit?: string; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[font.caption, { color: t.textSecondary }]}>{label}</Text>
      <Text style={{ color: color ?? t.text, fontSize: 22, fontFamily: fonts.bold, letterSpacing: -0.4, fontVariant: ['tabular-nums'] }}>
        {value}
        {unit ? <Text style={[font.footnote, { color: t.textSecondary, fontFamily: fonts.medium }]}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

/**
 * A capsule that fills like liquid: the level springs in with a little overshoot and
 * the leading edge sloshes gently (Pebble).
 */
export function LiquidBar({ value, goal, color, height = 22, track }: { value: number; goal: number; color: string; height?: number; track?: string }) {
  const ratio = goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0;
  const level = useSharedValue(0);
  const slosh = useSharedValue(0.5);
  const sloshedAt = useRef(-1);
  useEffect(() => {
    level.value = withSpring(ratio, { damping: 11, stiffness: 80, mass: 1 });
    if (Math.abs(ratio - sloshedAt.current) < 0.02) return; // live step ticks just glide the level
    sloshedAt.current = ratio;
    // slosh a few times as the level changes, then settle — an endless loop would re-lay out the bar every frame
    slosh.value = 0.5;
    slosh.value = withSequence(
      withRepeat(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.sin) }), 4, true),
      withTiming(0.5, { duration: 500, easing: Easing.out(Easing.quad) }),
    );
  }, [ratio, level, slosh]);
  const fillStyle = useAnimatedStyle(() => {
    const k = (slosh.value - 0.5) * 2; // -1 … 1
    return {
      width: `${Math.max(level.value > 0.001 ? 6 : 0, level.value * 100)}%`,
      borderTopRightRadius: height * (0.5 + 0.35 * k),
      borderBottomRightRadius: height * (0.5 - 0.35 * k),
    };
  });
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track ?? color + '2E', overflow: 'hidden' }}>
      <Animated.View style={[{ height, backgroundColor: color, borderTopLeftRadius: height / 2, borderBottomLeftRadius: height / 2 }, fillStyle]} />
    </View>
  );
}
