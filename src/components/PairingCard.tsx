import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import type { PairingState } from '../lib/ring/ring';
import { font, springs, useTheme } from '../theme';
import { Button, haptic } from './ui';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const ORDER = ['connecting', 'connected', 'setup', 'syncing', 'ready'] as const;
const SIZE = 190;
const R = 86;
const C = 2 * Math.PI * R;

/** One expanding "radar" wave behind the ring while it's connecting. */
function Wave({ delay, active, color }: { delay: number; active: boolean; color: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    if (active) v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2100, easing: Easing.out(Easing.cubic) }), -1, false));
    else {
      cancelAnimation(v);
      v.value = withTiming(0, { duration: 300 });
    }
  }, [active, delay, v]);
  const style = useAnimatedStyle(() => ({
    opacity: active ? 0.45 * (1 - v.value) : 0,
    transform: [{ scale: 0.55 + v.value * 0.75 }],
  }));
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: SIZE / 2, borderWidth: 2, borderColor: color }, style]} />;
}

/** The ring itself, drawn from above: a brushed-metal band with a glowing sensor. */
function RingArt({ dark, ready }: { dark: boolean; ready: boolean }) {
  return (
    <Svg width={116} height={116}>
      <Defs>
        <LinearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={dark ? '#D1D1D6' : '#636366'} />
          <Stop offset="0.45" stopColor={dark ? '#8E8E93' : '#2C2C2E'} />
          <Stop offset="1" stopColor={dark ? '#AEAEB2' : '#48484A'} />
        </LinearGradient>
      </Defs>
      <Circle cx={58} cy={58} r={42} stroke="url(#metal)" strokeWidth={17} fill="none" />
      <Path d="M 26 40 A 38 38 0 0 1 58 20" stroke="#fff" strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" fill="none" />
      <Circle cx={58} cy={100} r={5} fill={ready ? '#30D158' : '#FF375F'} opacity={0.95} />
    </Svg>
  );
}

export default function PairingCard({
  pairing,
  battery,
  onDone,
  onRetry,
}: {
  pairing: PairingState;
  battery?: number;
  onDone: () => void;
  onRetry: () => void;
}) {
  const t = useTheme();
  const { stage, name } = pairing;
  const idx = stage === 'failed' ? -1 : ORDER.indexOf(stage);
  const ready = stage === 'ready';
  const busy = !ready && stage !== 'failed';

  // progress arc
  const prog = useSharedValue(0);
  useEffect(() => {
    prog.value = withTiming(pairing.progress, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [pairing.progress, prog]);
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - prog.value) }));

  // ring gently rocks while it's looking for the phone, then settles
  const rock = useSharedValue(0);
  const lift = useSharedValue(1);
  useEffect(() => {
    if (stage === 'connecting') {
      rock.value = withRepeat(withSequence(withTiming(-7, { duration: 700 }), withTiming(7, { duration: 700 })), -1, true);
    } else {
      cancelAnimation(rock);
      rock.value = withSpring(0, springs.gentle);
    }
    if (ready) lift.value = withSequence(withTiming(1.12, { duration: 180 }), withSpring(1, springs.bouncy));
  }, [stage, ready, rock, lift]);
  const ringStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rock.value}deg` }, { scale: lift.value }] }));

  // haptics at the two big moments
  const last = useRef(stage);
  useEffect(() => {
    if (last.current !== stage && (stage === 'connected' || stage === 'ready')) haptic('success');
    if (last.current !== stage && stage === 'failed') haptic('warning');
    last.current = stage;
  }, [stage]);

  const title =
    stage === 'connecting' ? 'Connecting…' :
    stage === 'connected' ? 'Paired' :
    stage === 'setup' ? 'Setting up your ring' :
    stage === 'syncing' ? 'Syncing your data' :
    stage === 'ready' ? 'Ready to go' :
    'Couldn’t connect';
  const subtitle = ready
    ? `${name}${battery != null ? ` · Battery ${battery}%` : ''}`
    : stage === 'failed'
      ? pairing.error ?? 'Keep the ring close to your phone and try again.'
      : stage === 'connecting'
        ? `Keep ${name} close to your phone`
        : name;

  const steps: { label: string; doneAt: number; activeAt: number }[] = [
    { label: `Connected to ${name}`, doneAt: 1, activeAt: 0 },
    { label: 'Set the ring’s clock', doneAt: 3, activeAt: 2 },
    { label: 'All-day heart rate, SpO₂, HRV & stress on', doneAt: 3, activeAt: 2 },
    { label: `Synced the last ${pairing.days ?? 7} days`, doneAt: 4, activeAt: 3 },
  ];
  const accent = ready ? t.success : stage === 'failed' ? t.danger : t.tint;

  return (
    <View style={{ alignItems: 'center', paddingTop: 6 }}>
      <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
        <Wave delay={0} active={busy} color={accent} />
        <Wave delay={700} active={busy} color={accent} />
        <Wave delay={1400} active={busy} color={accent} />
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={t.track} strokeWidth={5} fill="none" />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={accent}
            strokeWidth={5}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${C} ${C}`}
            animatedProps={arcProps}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <Animated.View style={ringStyle}>
          <RingArt dark={t.dark} ready={ready} />
        </Animated.View>
        {idx >= 1 ? (
          <Animated.View entering={ZoomIn.springify().damping(11).stiffness(220)} style={[styles.badge, { backgroundColor: t.success, borderColor: t.dark ? '#1C1C1E' : '#fff' }]}>
            <Ionicons name="checkmark" size={26} color="#fff" />
          </Animated.View>
        ) : null}
        {stage === 'failed' ? (
          <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.badge, { backgroundColor: t.danger, borderColor: t.dark ? '#1C1C1E' : '#fff' }]}>
            <Ionicons name="close" size={26} color="#fff" />
          </Animated.View>
        ) : null}
      </View>

      <Animated.Text key={title} entering={FadeIn.duration(250)} style={[font.title, { color: t.text, marginTop: 10, textAlign: 'center' }]}>
        {title}
      </Animated.Text>
      <Animated.Text key={subtitle} entering={FadeIn.duration(250)} style={[font.subhead, { color: t.textSecondary, marginTop: 4, textAlign: 'center', paddingHorizontal: 12 }]}>
        {subtitle}
      </Animated.Text>

      {idx >= 1 ? (
        <View style={{ alignSelf: 'stretch', marginTop: 18, gap: 10, paddingHorizontal: 6 }}>
          {steps.map((s, i) => {
            const done = idx >= s.doneAt;
            const active = !done && idx >= s.activeAt;
            return (
              <Animated.View key={s.label} entering={FadeInDown.delay(i * 110).springify().damping(18)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 26, alignItems: 'center' }}>
                  {done ? (
                    <Animated.View entering={ZoomIn.springify().damping(12)}>
                      <Ionicons name="checkmark-circle" size={22} color={t.success} />
                    </Animated.View>
                  ) : active ? (
                    <ActivityIndicator size="small" color={t.tint} />
                  ) : (
                    <Ionicons name="ellipse-outline" size={20} color={t.textTertiary} />
                  )}
                </View>
                <Text style={[font.callout, { color: done || active ? t.text : t.textTertiary, marginLeft: 10, flex: 1 }]}>{s.label}</Text>
              </Animated.View>
            );
          })}
        </View>
      ) : null}

      {ready ? (
        <Animated.View entering={FadeInDown.springify().damping(16)} style={{ alignSelf: 'stretch', marginTop: 22 }}>
          <Text style={[font.footnote, { color: t.textSecondary, textAlign: 'center', marginBottom: 12 }]}>
            UltraLife will sync your ring automatically whenever you open the app.
          </Text>
          <Button title="Done" onPress={onDone} />
        </Animated.View>
      ) : stage === 'failed' ? (
        <View style={{ alignSelf: 'stretch', marginTop: 22 }}>
          <Button title="Try Again" onPress={onRetry} />
        </View>
      ) : (
        <View style={{ height: 22 }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: 30,
    bottom: 30,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
