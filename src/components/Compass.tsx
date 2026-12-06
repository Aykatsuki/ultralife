import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { SharedValue, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { font, fonts, springs, useTheme } from '../theme';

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
  const green = t.prayer;
  const f = useSharedValue(facing ? 1 : 0);
  useEffect(() => {
    f.value = facing ? withSpring(1, springs.still) : withTiming(0, { duration: 320 });
  }, [facing, f]);

  const dialStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: f.value, transform: [{ scale: 0.97 + f.value * 0.03 }] }));
  const pointerGreen = useAnimatedStyle(() => ({ opacity: f.value }));

  const c = size / 2;
  const r = c - (compact ? 6 : 12);

  const dial = useMemo(() => {
    const k = compact ? 0.55 : 1;
    const bubbleR = r * 0.62;
    const br = compact ? 9 : 20; // bubble radius
    const dots = [90, 180, 270].map((a) => (
      <Circle key={a} cx={c} cy={c - r + (compact ? 8 : 16)} r={compact ? 1.6 : 2.6} fill={t.prayerDeep} opacity={0.45} transform={`rotate(${a} ${c} ${c})`} />
    ));
    return (
      <Svg width={size} height={size}>
        {dots}
        {compact ? (
          <Circle cx={c} cy={c - r + 8} r={2.4} fill={t.prayerDeep} />
        ) : (
          <SvgText x={c} y={c - r + 30} fill={t.prayerDeep} fontSize={15} fontFamily={fonts.bold} textAnchor="middle">
            N
          </SvgText>
        )}
        <G transform={`rotate(${qibla} ${c} ${c})`}>
          <Path d={arc(c, c, r - 2, -tolerance, tolerance)} stroke={green} strokeWidth={compact ? 4 : 7} strokeLinecap="round" fill="none" />
          {/* the bubble floats towards the Kaaba */}
          <Circle cx={c} cy={c - bubbleR} r={br + (compact ? 3 : 7)} fill={green} opacity={0.18} />
          <Circle cx={c} cy={c - bubbleR} r={br} fill={green} />
          <Circle cx={c - br * 0.32} cy={c - bubbleR - br * 0.32} r={br * 0.3} fill="#fff" opacity={0.75} />
          <G transform={`translate(${c - 11 * k} ${c - r + (compact ? 2 : 8)}) scale(${k})`}>
            <Rect x={0} y={0} width={22} height={22} rx={5} fill={t.text} />
            <Rect x={0} y={5} width={22} height={3.5} fill="#E8C77A" />
          </G>
        </G>
      </Svg>
    );
  }, [size, compact, qibla, tolerance, t.text, t.prayerDeep, green, c, r]);

  // fixed "where your phone points" notch at the top
  const tri = (color: string) => (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Rect x={c - (compact ? 3 : 4)} y={compact ? 0 : 2} width={compact ? 6 : 8} height={compact ? 10 : 18} rx={compact ? 3 : 4} fill={color} />
    </Svg>
  );

  return (
    <View style={{ width: size, height: size }}>
      {/* the level's pool */}
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} fill={t.prayerSoft} stroke={t.dark ? '#24463E' : '#BFE6D8'} strokeWidth={compact ? 3 : 5} />
        <Circle cx={c} cy={c} r={r * 0.62} fill="none" stroke={t.dark ? '#24463E' : '#BFE6D8'} strokeWidth={compact ? 1.5 : 2} strokeDasharray={compact ? '3 4' : '5 7'} />
      </Svg>
      {/* glow when facing */}
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]} pointerEvents="none">
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={r} stroke={green} strokeWidth={compact ? 4 : 7} fill={green} fillOpacity={0.12} />
        </Svg>
      </Animated.View>
      {/* rotating dial */}
      <Animated.View style={[StyleSheet.absoluteFill, dialStyle]}>{dial}</Animated.View>
      {tri(t.textSecondary)}
      <Animated.View style={[StyleSheet.absoluteFill, pointerGreen]} pointerEvents="none">
        {tri(green)}
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        <View style={{ width: compact ? 6 : 10, height: compact ? 6 : 10, borderRadius: 5, backgroundColor: facing ? green : t.prayerDeep, opacity: 0.6 }} />
        {!ready && !compact ? <Text style={[font.footnote, { color: t.textSecondary, position: 'absolute', bottom: size * 0.24 }]}>Waiting for compass…</Text> : null}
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
