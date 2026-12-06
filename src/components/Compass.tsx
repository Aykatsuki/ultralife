import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { font, springs, useTheme } from '../theme';

type Props = {
  rotation: SharedValue<number>; // dial rotation in degrees (from useCompass)
  facing: boolean;
  ready: boolean;                // a heading has been received
  qibla: number;
  tolerance: number;
  size?: number;
  compact?: boolean;
};

/**
 * Apple-style compass. The dial (with the Kaaba at the Qibla bearing) turns on the
 * UI thread; the fixed marker at the top is where your phone points. The rim glows
 * green when you're facing the Qibla.
 */
export default function Compass({ rotation, facing, ready, qibla, tolerance, size = 260, compact }: Props) {
  const t = useTheme();
  const green = t.success;
  const f = useSharedValue(facing ? 1 : 0);
  useEffect(() => {
    f.value = facing ? withSpring(1, springs.bouncy) : withTiming(0, { duration: 220 });
  }, [facing, f]);

  const dialStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: f.value, transform: [{ scale: 0.97 + f.value * 0.03 }] }));
  const pointerGreen = useAnimatedStyle(() => ({ opacity: f.value }));

  const c = size / 2;
  const r = c - (compact ? 6 : 12);

  const dial = useMemo(() => {
    const ticks: React.ReactNode[] = [];
    const step = compact ? 15 : 3;
    for (let a = 0; a < 360; a += step) {
      const major = a % 30 === 0;
      const cardinal = a % 90 === 0;
      const len = compact ? (cardinal ? 7 : 4) : cardinal ? 14 : major ? 11 : 6;
      ticks.push(
        <Line
          key={a}
          x1={c}
          y1={c - r + 3}
          x2={c}
          y2={c - r + 3 + len}
          stroke={cardinal || major ? t.text : t.textTertiary}
          strokeWidth={cardinal ? 2.2 : major ? 1.5 : 1}
          strokeOpacity={major ? 1 : 0.7}
          transform={`rotate(${a} ${c} ${c})`}
        />,
      );
    }
    const labels = compact
      ? null
      : [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => {
          const cardinal = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' } as Record<number, string>;
          const txt = cardinal[a] ?? String(a);
          return (
            <SvgText
              key={a}
              x={c}
              y={c - r + (cardinal[a] ? 42 : 36)}
              fill={a === 0 ? t.danger : cardinal[a] ? t.text : t.textSecondary}
              fontSize={cardinal[a] ? 17 : 10}
              fontWeight={cardinal[a] ? '700' : '500'}
              textAnchor="middle"
              transform={`rotate(${a} ${c} ${c})`}
            >
              {txt}
            </SvgText>
          );
        });
    const k = compact ? 0.55 : 1;
    const kaabaY = c - r + (compact ? 16 : 66);
    return (
      <Svg width={size} height={size}>
        {ticks}
        {labels}
        <G transform={`rotate(${qibla} ${c} ${c})`}>
          <Path d={arc(c, c, r - 1, -tolerance, tolerance)} stroke={green} strokeWidth={compact ? 4 : 6} strokeLinecap="round" fill="none" />
          <Line x1={c} y1={c} x2={c} y2={kaabaY + 12 * k} stroke={green} strokeOpacity={0.55} strokeWidth={compact ? 1.5 : 2} strokeDasharray={compact ? undefined : '3 5'} />
          <G transform={`translate(${c - 11 * k} ${kaabaY - 11 * k}) scale(${k})`}>
            <Rect x={0} y={0} width={22} height={22} rx={3} fill="#1C1C1E" />
            <Rect x={0} y={5} width={22} height={3.5} fill="#D4AF37" />
            <Rect x={13} y={11} width={5} height={9} rx={1} fill="#D4AF37" />
          </G>
        </G>
      </Svg>
    );
  }, [size, compact, qibla, tolerance, t.text, t.textTertiary, t.textSecondary, t.danger, green, c, r]);

  const tri = (color: string) => (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Path d={`M ${c - (compact ? 5 : 8)} 0 L ${c + (compact ? 5 : 8)} 0 L ${c} ${compact ? 9 : 15} Z`} fill={color} />
    </Svg>
  );

  return (
    <View style={{ width: size, height: size }}>
      {/* rim */}
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={t.separator} strokeWidth={compact ? 2 : 2} fill={t.dark ? '#0F0F10' : '#FAFAFC'} />
      </Svg>
      {/* green glow when facing */}
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]} pointerEvents="none">
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={r} stroke={green} strokeWidth={compact ? 4 : 6} fill={green} fillOpacity={0.1} />
        </Svg>
      </Animated.View>
      {/* rotating dial */}
      <Animated.View style={[StyleSheet.absoluteFill, dialStyle]}>{dial}</Animated.View>
      {/* fixed top marker */}
      {tri(t.text)}
      <Animated.View style={[StyleSheet.absoluteFill, pointerGreen]} pointerEvents="none">
        {tri(green)}
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <View style={{ width: compact ? 6 : 9, height: compact ? 6 : 9, borderRadius: 5, backgroundColor: facing ? green : t.text }} />
        {!ready && !compact ? <Text style={[font.footnote, { color: t.textSecondary, position: 'absolute', bottom: size * 0.3 }]}>Waiting for compass…</Text> : null}
      </View>
    </View>
  );
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180;
    return `${cx + r * Math.cos(rad)} ${cy + r * Math.sin(rad)}`;
  };
  return `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`;
}
