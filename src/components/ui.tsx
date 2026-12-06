import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, Pattern, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clay, font, radius, springs, useTheme, fonts } from '../theme';

export const haptic = (kind: 'light' | 'medium' | 'success' | 'warning' | 'select' = 'light') => {
  if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  else if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/* ---------------------------------------------------------------- Tap */

const OUTER_KEYS = [
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'position', 'top', 'left', 'right', 'bottom', 'zIndex',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'width',
];

/** Pressable that springs down when touched and back when released (runs on the UI thread). */
export function Tap({
  style,
  children,
  scaleTo = 0.96,
  onPress,
  haptics = true,
  ...rest
}: PressableProps & { style?: StyleProp<ViewStyle>; scaleTo?: number; haptics?: boolean; children?: React.ReactNode }) {
  const s = useSharedValue(1);
  const aStyle = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const flat = (StyleSheet.flatten(style) || {}) as Record<string, any>;
  const outer: Record<string, any> = {};
  const inner: Record<string, any> = {};
  Object.keys(flat).forEach((k) => ((OUTER_KEYS.includes(k) ? outer : inner)[k] = flat[k]));
  if (outer.flex != null || outer.width != null) inner.flexGrow = 1;
  return (
    <Pressable
      style={outer}
      onPressIn={() => {
        s.value = withSpring(scaleTo, springs.press);
      }}
      onPressOut={() => {
        s.value = withSpring(1, springs.bouncy);
      }}
      onPress={
        onPress
          ? (e) => {
              if (haptics) haptic('light');
              onPress(e);
            }
          : undefined
      }
      {...rest}
    >
      <Animated.View style={[inner, aStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

/* ---------------------------------------------------------------- Card */

export function Card({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const t = useTheme();
  return <View style={[{ backgroundColor: t.card, borderRadius: radius.lg, padding: 18 }, clay(t), style]}>{children}</View>;
}

/* ---------------------------------------------------------------- Screen */

/**
 * Scrollable screen with an iOS large title that shrinks into a compact,
 * translucent navigation bar as you scroll (and stretches when you pull down).
 */
export function Screen({
  title,
  subtitle,
  right,
  children,
  scroll = true,
  contentStyle,
  bg,
  ...rest
}: {
  bg?: string;
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
} & ScrollViewProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });

  const largeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, 40], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(y.value, [-160, 0], [1.1, 1], Extrapolation.CLAMP) }],
  }));
  const barStyle = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [28, 52], [0, 1], Extrapolation.CLAMP) }));
  const barTitle = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [40, 60], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [40, 60], [8, 0], Extrapolation.CLAMP) }],
  }));

  const header = title ? (
    <View style={styles.header}>
      <Animated.View style={[{ flex: 1, transformOrigin: 'left center' } as any, scroll ? largeStyle : null]}>
        {subtitle ? (
          <Text style={[font.footnote, { color: t.textSecondary, fontFamily: fonts.semibold }]} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        <Text style={[font.largeTitle, { color: t.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {title}
        </Text>
      </Animated.View>
      {right}
    </View>
  ) : null;

  if (!scroll)
    return (
      <View style={{ flex: 1, backgroundColor: bg ?? t.bg, paddingTop: insets.top + 8 }}>
        <View style={{ paddingHorizontal: 16 }}>{header}</View>
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: bg ?? t.bg }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={[{ paddingTop: insets.top + 8, paddingBottom: 130, paddingHorizontal: 16 }, contentStyle]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        {...rest}
      >
        {header}
        {children}
      </Animated.ScrollView>
      {title ? (
        <Animated.View pointerEvents="none" style={[styles.bar, { height: insets.top + 44, borderBottomColor: t.separator }, barStyle]}>
          {Platform.OS === 'ios' ? (
            <BlurView tint={t.dark ? 'dark' : 'light'} intensity={80} style={StyleSheet.absoluteFill} />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: bg ?? t.bg, opacity: 0.97 }]} />
          )}
          <Animated.Text style={[font.headline, { color: t.text, position: 'absolute', bottom: 12, alignSelf: 'center' }, barTitle]} numberOfLines={1}>
            {title}
          </Animated.Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 26, marginBottom: 8, paddingHorizontal: 4 }}>
      <Text style={[font.title, { color: t.text, flex: 1, fontSize: 22 }]}>{children}</Text>
      {right}
    </View>
  );
}

/* ---------------------------------------------------------------- Buttons & fields */

export function Button({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
  style,
  small,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'plain' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.tint : kind === 'danger' ? t.danger : kind === 'secondary' ? t.tintSoft : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? '#fff' : kind === 'plain' ? t.danger : t.tint;
  return (
    <Tap
      onPress={disabled || loading ? undefined : onPress}
      style={[
        {
          backgroundColor: bg,
          height: small ? 36 : 54,
          borderRadius: radius.pill,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: small ? 14 : 20,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[font.headline, { color: fg, fontSize: small ? 14 : 16 }]}>{title}</Text>}
    </Tap>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label?: string }) {
  const t = useTheme();
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={[font.footnote, { color: t.textSecondary, marginBottom: 6, marginLeft: 4 }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={t.textTertiary}
        style={[font.body, { backgroundColor: t.cardAlt, color: t.text, borderRadius: radius.md, paddingHorizontal: 18, height: 54 }, style]}
        {...props}
      />
    </View>
  );
}

/** iOS segmented control with a thumb that slides between options. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const segW = w ? (w - 6) / options.length : 0;
  const x = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (!segW) return;
    if (!placed.current) {
      x.value = idx * segW;
      placed.current = true;
    } else x.value = withSpring(idx * segW, springs.jelly);
  }, [idx, segW, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={[{ flexDirection: 'row', backgroundColor: t.cardAlt, borderRadius: radius.pill, padding: 3 }, style]}>
      {segW ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 3,
              bottom: 3,
              left: 3,
              width: segW,
              borderRadius: radius.pill,
              backgroundColor: t.tint,
              shadowColor: '#000',
              shadowOpacity: 0.12,
              shadowRadius: 4,
              shadowOffset: { width: 0, height: 2 },
              elevation: 2,
            },
            thumb,
          ]}
        />
      ) : null}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              if (active) return;
              haptic('select');
              onChange(o.value);
            }}
            style={{ flex: 1, paddingVertical: 8, alignItems: 'center' }}
          >
            <Text style={[font.footnote, { color: active ? '#fff' : t.textSecondary, fontFamily: active ? fonts.bold : fonts.semibold }]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A grouped-list row, iOS Settings style. */
export function Row({
  label,
  value,
  onPress,
  right,
  last,
  danger,
  icon,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  last?: boolean;
  danger?: boolean;
  icon?: React.ReactNode;
}) {
  const t = useTheme();
  const inner = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
        paddingVertical: 10,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: t.separator,
      }}
    >
      {icon ? <View style={{ marginRight: 12 }}>{icon}</View> : null}
      <Text style={[font.body, { color: danger ? t.danger : t.text, flex: 1 }]}>{label}</Text>
      {value ? (
        <Text style={[font.body, { color: t.textSecondary, marginLeft: 8, maxWidth: '60%' }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {right}
      {onPress && !right ? <Ionicons name="chevron-forward" size={18} color={t.textTertiary} style={{ marginLeft: 6 }} /> : null}
    </View>
  );
  return onPress ? (
    <Pressable onPress={() => { haptic('select'); onPress(); }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {inner}
    </Pressable>
  ) : (
    inner
  );
}

export function ToggleRow({ label, value, onChange, last, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; last?: boolean; hint?: string }) {
  const t = useTheme();
  return (
    <View>
      <Row
        label={label}
        last={last && !hint}
        right={<Switch value={value} onValueChange={(v) => { haptic('select'); onChange(v); }} trackColor={{ true: t.success, false: undefined }} />}
      />
      {hint ? <Text style={[font.footnote, { color: t.textSecondary, paddingBottom: 10 }]}>{hint}</Text> : null}
    </View>
  );
}

export function Empty({ title, message }: { title: string; message?: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28 }}>
      <Text style={[font.headline, { color: t.textSecondary }]}>{title}</Text>
      {message ? <Text style={[font.footnote, { color: t.textTertiary, marginTop: 4, textAlign: 'center' }]}>{message}</Text> : null}
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  size = 36,
  filled = true,
  color,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  size?: number;
  filled?: boolean;
  color?: string;
}) {
  const t = useTheme();
  return (
    <Tap
      onPress={onPress}
      scaleTo={0.86}
      style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: filled ? t.card : 'transparent', alignItems: 'center', justifyContent: 'center' }, filled ? clay(t) : null]}
    >
      <Ionicons name={icon} size={size * 0.52} color={color ?? t.tint} />
    </Tap>
  );
}

/* ---------------------------------------------------------------- Bottom sheet */

/**
 * Apple-style bottom sheet: springs up, dims the background, and can be
 * dragged down to dismiss.
 */
export function Sheet({
  visible,
  onClose,
  title,
  right,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.value = 0;
      progress.value = withSpring(1, springs.sheet);
    } else {
      progress.value = withTiming(0, { duration: 230, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(setMounted)(false);
      });
    }
  }, [visible, progress, drag]);

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      drag.value = e.translationY > 0 ? e.translationY : e.translationY * 0.15;
    })
    .onEnd((e) => {
      if (e.translationY > 110 || e.velocityY > 900) runOnJS(onClose)();
      else drag.value = withSpring(0, springs.snappy);
    });

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value * 0.4 }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(progress.value, [0, 1], [H, 0]) + drag.value }],
  }));

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, backdrop]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} />
        </Animated.View>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }} pointerEvents="box-none">
          <Animated.View
            style={[
              {
                backgroundColor: t.card,
                borderTopLeftRadius: 40,
                borderTopRightRadius: 40,
                paddingBottom: insets.bottom + 16,
                maxHeight: H * 0.9,
              },
              sheetStyle,
            ]}
          >
            <GestureDetector gesture={pan}>
              <View style={{ paddingTop: 8, paddingBottom: 6, paddingHorizontal: 16 }}>
                <View style={{ alignSelf: 'center', width: 44, height: 6, borderRadius: 3, backgroundColor: t.separator, marginBottom: 10 }} />
                {title || right ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 32 }}>
                    <Text style={[font.title, { color: t.text, flex: 1, fontSize: 22 }]}>{title}</Text>
                    {right}
                  </View>
                ) : null}
              </View>
            </GestureDetector>
            <View style={{ paddingHorizontal: 16, flexShrink: 1 }}>{children}</View>
          </Animated.View>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 14, paddingHorizontal: 4 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, borderBottomWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});

/* ---------------------------------------------------------------- Pebble extras */

const DROPS = [
  [-1, -0.6], [1, -0.7], [0.2, 1], [-0.9, 0.6], [0.95, 0.45], [0, -1],
];

/**
 * Round checkbox. Ticking it squashes the bubble, springs it back with a jelly
 * overshoot and pops it into droplets that fly out and fade.
 */
export function PopCheck({ done, onToggle, size = 24, color }: { done: boolean; onToggle: () => void; size?: number; color?: string }) {
  const t = useTheme();
  const c = color ?? t.tint;
  const s = useSharedValue(1);
  const burst = useSharedValue(1);
  const fillV = useSharedValue(done ? 1 : 0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    fillV.value = withTiming(done ? 1 : 0, { duration: 160 });
    if (done) {
      s.value = withSequence(withTiming(0.6, { duration: 90 }), withSpring(1, springs.jelly));
      burst.value = 0;
      burst.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
    } else s.value = withSequence(withTiming(0.85, { duration: 80 }), withSpring(1, springs.bouncy));
  }, [done, s, burst, fillV]);
  const bubble = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], backgroundColor: fillV.value > 0.5 ? c : 'transparent', borderColor: c }));
  const tick = useAnimatedStyle(() => ({ opacity: fillV.value, transform: [{ scale: 0.4 + fillV.value * 0.6 }] }));
  return (
    <Pressable onPress={() => { haptic(done ? 'light' : 'success'); onToggle(); }} hitSlop={10} style={{ width: size, height: size }}>
      {DROPS.map(([dx, dy], i) => (
        <Drop key={i} dx={dx} dy={dy} burst={burst} color={c} size={size} />
      ))}
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' }, bubble]}>
        <Animated.View style={tick}>
          <Ionicons name="checkmark" size={size * 0.62} color="#fff" />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

function Drop({ dx, dy, burst, color, size }: { dx: number; dy: number; burst: any; color: string; size: number }) {
  const style = useAnimatedStyle(() => {
    const b = burst.value;
    return {
      opacity: b < 1 ? 1 - b : 0,
      transform: [{ translateX: dx * size * 0.95 * b }, { translateY: dy * size * 0.95 * b }, { scale: 1 - b * 0.5 }],
    };
  });
  const d = size * 0.3;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: (size - d) / 2, top: (size - d) / 2, width: d, height: d, borderRadius: d / 2, backgroundColor: color }, style]} />;
}

/** Gently floats its children up and down, like a bubble resting on water. */
export function Bob({ children, delay = 0, amount = 5, style, active = true }: { children: React.ReactNode; delay?: number; amount?: number; style?: StyleProp<ViewStyle>; active?: boolean }) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (active) v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }), -1, true));
    else {
      cancelAnimation(v);
      v.value = withTiming(0, { duration: 200 });
    }
  }, [active, delay, v]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: -amount * v.value }, { scaleX: 1 + 0.015 * v.value }, { scaleY: 1 - 0.015 * v.value }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Wobbles horizontally forever — used on anything that's over target. */
export function Wobble({ children, active = true, style }: { children: React.ReactNode; active?: boolean; style?: StyleProp<ViewStyle> }) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (active)
      v.value = withRepeat(
        withSequence(withTiming(1, { duration: 150 }), withTiming(-0.6, { duration: 150 }), withTiming(0.3, { duration: 150 }), withTiming(0, { duration: 150 }), withDelay(900, withTiming(0, { duration: 0 }))),
        -1,
      );
    else {
      cancelAnimation(v);
      v.value = 0;
    }
  }, [active, v]);
  const a = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 + v.value * 0.04 }, { scaleY: 1 - v.value * 0.03 }] }));
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

/** Diagonal red hatch, laid behind anything that's over target so it reads without colour. */
export function Hatch({ color = '#E5243B', radius: r = 999 }: { color?: string; radius?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="ulHatch" patternUnits="userSpaceOnUse" width={9} height={9} patternTransform="rotate(45)">
            <Rect x={0} y={0} width={9} height={9} fill={color} />
            <Rect x={0} y={0} width={3.5} height={9} fill="#000" opacity={0.14} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width="100%" height="100%" fill="url(#ulHatch)" />
      </Svg>
    </View>
  );
}

/** Small pill label. Tone "over" is red, hatched and wobbling. */
export function Chip({ text, tone = 'violet', mono }: { text: string; tone?: 'violet' | 'amber' | 'grey' | 'marigold' | 'green' | 'over'; mono?: boolean }) {
  const t = useTheme();
  const tones = {
    violet: [t.tintSoft, t.tint],
    amber: [t.dark ? '#3A2C17' : '#FFF1DC', t.dark ? '#FFC870' : '#B45309'],
    grey: [t.cardAlt, t.textSecondary],
    marigold: [t.nutritionSoft, t.nutritionInk],
    green: [t.prayerSoft, t.prayerDeep],
    over: ['#E5243B', '#fff'],
  } as const;
  const [bg, fg] = tones[tone];
  const body = (
    <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: bg, overflow: 'hidden' }}>
      {tone === 'over' ? <Hatch /> : null}
      <Text style={[mono ? font.num : font.caption, { color: fg, fontSize: 12 }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
  return tone === 'over' ? <Wobble>{body}</Wobble> : body;
}
