import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import type { PairingState } from '../lib/ring/ring';
import { font, fonts, useTheme } from '../theme';
import { Button, haptic } from './ui';

/*
 * Ring pairing — the "Folio" sequence, in Pebble colours.
 *  1. While searching, the ring is sketched as line art, over and over, like a pen
 *     tracing it.
 *  2. Once connected, the sketch completes and colour washes into the band.
 *  3. Each setup step gets a hand-drawn tick, one after another.
 *  4. When it's ready, a quiet banner slides down (see Banner.tsx).
 * Motion is calm — eased timings, no bounce.
 */

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const ORDER = ['connecting', 'connected', 'setup', 'syncing', 'ready'] as const;
const W = 220;
const H = 144;
// perimeters (Ramanujan) of the two ellipses that make the ring
// Ellipse perimeters (Ramanujan), plus a little overlap so each loop closes with no visible seam.
const ellipseLength = (a: number, b: number) => {
  const h = ((a - b) / (a + b)) ** 2;
  return Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
};
const OUTER = Math.ceil(ellipseLength(78, 44)) + 8;
const INNER = Math.ceil(ellipseLength(58, 28)) + 8;
const calm = Easing.bezier(0.33, 0, 0.2, 1);

function RingSketch({ stage }: { stage: PairingState['stage'] }) {
  const t = useTheme();
  const draw = useSharedValue(0); // 0 = blank, 1 = fully drawn
  const wash = useSharedValue(0);
  const searching = stage === 'connecting';
  const failed = stage === 'failed';

  useEffect(() => {
    if (searching) {
      wash.value = withTiming(0, { duration: 300 });
      draw.value = 0;
      draw.value = withRepeat(
        withSequence(withTiming(1, { duration: 1700, easing: calm }), withDelay(450, withTiming(0, { duration: 900, easing: calm }))),
        -1,
      );
    } else {
      cancelAnimation(draw);
      draw.value = withTiming(1, { duration: 700, easing: calm });
      wash.value = failed ? withTiming(0, { duration: 300 }) : withDelay(450, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
    }
  }, [searching, failed, draw, wash]);

  const outerProps = useAnimatedProps(() => ({ strokeDashoffset: OUTER * (1 - draw.value) }));
  const innerProps = useAnimatedProps(() => ({ strokeDashoffset: INNER * (1 - Math.min(1, draw.value * 1.25)) }));
  const washStyle = useAnimatedStyle(() => ({ opacity: wash.value }));
  const sensor = stage === 'ready' ? t.prayer : failed ? t.danger : t.tint;
  const ink = t.text;

  return (
    <View style={{ width: W, height: H }}>
      {/* colour wash under the sketch */}
      <Animated.View style={[StyleSheet.absoluteFill, washStyle]}>
        <Svg width={W} height={H}>
          <Ellipse cx={110} cy={78} rx={78} ry={44} fill={t.tintSoft} />
          <Ellipse cx={110} cy={70} rx={58} ry={28} fill={t.card} />
          <Circle cx={110} cy={118} r={5} fill={sensor} />
        </Svg>
      </Animated.View>
      {/* line art */}
      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        <AnimatedEllipse cx={110} cy={78} rx={78} ry={44} fill="none" stroke={ink} strokeWidth={2} strokeDasharray={`${OUTER} ${OUTER}`} animatedProps={outerProps} strokeLinecap="round" />
        <AnimatedEllipse cx={110} cy={70} rx={58} ry={28} fill="none" stroke={ink} strokeWidth={1.5} strokeDasharray={`${INNER} ${INNER}`} animatedProps={innerProps} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

/** A tick that draws itself, like a pen stroke. */
function DrawnTick({ delay, color }: { delay: number; color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withTiming(1, { duration: 420, easing: calm }));
  }, [delay, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: 19 * (1 - p.value) }));
  return (
    <Svg width={22} height={22}>
      <AnimatedPath d="M4 11.5l4.5 4.5L18 6" fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="19 19" animatedProps={props} />
    </Svg>
  );
}

/** A slow, breathing ink dot for the step that's in progress. */
function Working({ color }: { color: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [v]);
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + v.value * 0.65, transform: [{ scale: 0.8 + v.value * 0.25 }] }));
  return <Animated.View style={[{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }, style]} />;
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

  // a thin ink progress line, eased (no overshoot)
  const prog = useSharedValue(0);
  useEffect(() => {
    prog.value = withTiming(pairing.progress, { duration: 800, easing: calm });
  }, [pairing.progress, prog]);
  const barStyle = useAnimatedStyle(() => ({ width: `${Math.round(prog.value * 100)}%` }));

  // haptics at the two big moments
  const last = useRef(stage);
  useEffect(() => {
    if (last.current !== stage && (stage === 'connected' || stage === 'ready')) haptic('success');
    if (last.current !== stage && stage === 'failed') haptic('warning');
    last.current = stage;
  }, [stage]);

  // each tick's delay is fixed the moment its step finishes; steps that finish
  // together tick one after another
  const tickDelay = useRef<Record<string, number>>({});

  const title =
    stage === 'connecting' ? 'Looking for your ring' :
    stage === 'connected' ? `${name} is connected` :
    stage === 'setup' ? 'Setting up your ring' :
    stage === 'syncing' ? 'Bringing in your history' :
    stage === 'ready' ? 'Ready to go' :
    'Couldn’t connect';
  const subtitle = ready
    ? `${name}${battery != null ? ` · Battery ${battery}%` : ''}`
    : stage === 'failed'
      ? pairing.error ?? 'Keep the ring close to your phone and try again.'
      : stage === 'connecting'
        ? `Keep ${name} close to your phone`
        : `${Math.round(pairing.progress * 100)}% · ${name}`;

  const steps: { label: string; doneAt: number; activeAt: number }[] = [
    { label: 'Connected over Bluetooth', doneAt: 1, activeAt: 0 },
    { label: 'Clock set to your time', doneAt: 3, activeAt: 2 },
    { label: 'Heart, SpO₂, HRV & stress logging on', doneAt: 3, activeAt: 2 },
    { label: `Synced the last ${pairing.days ?? 7} days`, doneAt: 4, activeAt: 3 },
  ];

  return (
    <View style={{ alignItems: 'center', paddingTop: 6 }}>
      <RingSketch stage={stage} />

      <Animated.Text key={title} entering={FadeIn.duration(400)} style={[font.title, { color: t.text, marginTop: 12, textAlign: 'center', fontSize: 25 }]}>
        {title}
      </Animated.Text>
      <Text style={[font.subhead, { color: t.textSecondary, marginTop: 4, textAlign: 'center', paddingHorizontal: 12, fontVariant: ['tabular-nums'] }]}>{subtitle}</Text>

      {idx >= 1 && !ready ? (
        <View style={{ alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: t.cardAlt, marginTop: 16, overflow: 'hidden' }}>
          <Animated.View style={[{ height: 4, borderRadius: 2, backgroundColor: t.tint }, barStyle]} />
        </View>
      ) : null}

      {idx >= 1 ? (
        <View style={{ alignSelf: 'stretch', marginTop: 16, gap: 12, paddingHorizontal: 4 }}>
          {(() => {
            let batch = 0;
            return steps.map((s) => {
            const done = idx >= s.doneAt;
            const active = !done && idx >= s.activeAt;
            if (done && tickDelay.current[s.label] == null) tickDelay.current[s.label] = 120 + batch++ * 300;
            const delay = tickDelay.current[s.label] ?? 0;
            return (
              <Animated.View key={s.label} entering={FadeIn.duration(400)} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 26, height: 22, alignItems: 'center', justifyContent: 'center' }}>
                  {done ? <DrawnTick delay={delay} color={t.prayerDeep} /> : active ? <Working color={t.tint} /> : <View style={{ width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: t.textTertiary }} />}
                </View>
                <Text style={[font.callout, { color: done || active ? t.text : t.textTertiary, marginLeft: 10, flex: 1, fontFamily: done ? fonts.semibold : fonts.medium }]}>{s.label}</Text>
              </Animated.View>
            );
            });
          })()}
        </View>
      ) : null}

      {ready ? (
        <Animated.View entering={FadeIn.delay(300).duration(500)} style={{ alignSelf: 'stretch', marginTop: 22 }}>
          <Text style={[font.footnote, { color: t.textSecondary, textAlign: 'center', marginBottom: 12 }]}>
            UltraLife will sync your ring automatically whenever you open the app.
          </Text>
          <Button title="Done" onPress={onDone} />
        </Animated.View>
      ) : stage === 'failed' ? (
        <View style={{ alignSelf: 'stretch', marginTop: 22, alignItems: 'center' }}>
          <Ionicons name="alert-circle-outline" size={22} color={t.danger} style={{ marginBottom: 10 }} />
          <Button title="Try Again" onPress={onRetry} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : (
        <View style={{ height: 22 }} />
      )}
    </View>
  );
}
