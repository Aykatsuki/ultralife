import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { ringColors, useTheme } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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
    progress.value = withTiming(shown, { duration: 1000, easing: Easing.bezier(0.22, 1, 0.36, 1) });
  }, [shown, progress]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.value) }));
  const stroked = over ? ringColors.over : color;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={over ? ringColors.over + '33' : t.track} strokeWidth={stroke} fill="none" />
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
          style={{ color: over ? ringColors.over : t.text, fontSize: labelSize ?? size * 0.2, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] }}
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
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 } });
