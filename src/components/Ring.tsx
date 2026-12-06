import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, Pattern, Rect } from 'react-native-svg';
import { Wobble } from './ui';
import { ringColors, useTheme, fonts } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
let hatchSeq = 0;

type Props = {
  value: number;              // current amount
  goal: number;               // target amount
  color: string;
  size?: number;
  stroke?: number;
  label?: string;             // big centre text (defaults to percentage)
  sublabel?: string;          // small text under centre
  overIsBad?: boolean;        // turn red when value > goal (default true)
  labelSize?: number;
};

/** Donut chart with the figure in the middle, animated on the UI thread. Turns red when over goal. */
export default function Ring({ value, goal, color, size = 120, stroke = 12, label, sublabel, overIsBad = true, labelSize }: Props) {
  const t = useTheme();
  const ratio = goal > 0 ? value / goal : 0;
  const over = overIsBad && ratio > 1.0001;
  const shown = Math.max(0, Math.min(1, ratio));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  const progress = useSharedValue(0);
  useEffect(() => {
    // fills like liquid: a soft spring that overshoots a touch, then settles
    progress.value = withSpring(shown, { damping: 12, stiffness: 70, mass: 1 });
  }, [shown, progress]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.value) }));
  const hatchId = useRef(`hatch${++hatchSeq}`).current;
  // Over target: red, diagonally hatched (so it reads without colour too) and wobbling.
  const stroked = over ? `url(#${hatchId})` : color;

  return (
    <Wobble active={over} style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {over ? (
          <Defs>
            <Pattern id={hatchId} patternUnits="userSpaceOnUse" width={7} height={7} patternTransform="rotate(45)">
              <Rect x={0} y={0} width={7} height={7} fill={ringColors.over} />
              <Line x1={0} y1={0} x2={0} y2={7} stroke="#fff" strokeOpacity={0.45} strokeWidth={4} />
            </Pattern>
          </Defs>
        ) : null}
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={over ? ringColors.over + '33' : /^#[0-9a-f]{6}$/i.test(color) ? color + '26' : t.track} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={stroked}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${c} ${c}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text
          style={{ color: over ? ringColors.over : t.text, fontSize: labelSize ?? size * 0.2, fontFamily: fonts.bold, letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {label ?? `${Math.round(ratio * 100)}%`}
        </Text>
        {sublabel ? (
          <Text style={{ color: t.textSecondary, fontSize: Math.max(10, size * 0.09), marginTop: 1 }} numberOfLines={1}>
            {sublabel}
          </Text>
        ) : null}
      </View>
    </Wobble>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 } });
