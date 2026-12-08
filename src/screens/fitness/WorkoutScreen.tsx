import React, { useEffect, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import { Pedometer } from 'expo-sensors';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fitColors, LineChart } from '../../components/fitness';
import { Button, haptic, Tap } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { newId } from '../../lib/data';
import { todayKey } from '../../lib/dates';
import { patchFitness, workoutKcal, WORKOUTS, WorkoutType } from '../../lib/fitness';
import { ringSupported, streamHeartRate, useRing } from '../../lib/ring/ring';
import { useHealth } from '../../lib/health';
import { stepsToMetres } from '../../lib/health/stepMath';
import type { RootStack } from '../../navigation';
import { font, fonts } from '../../theme';
import { WorkoutTypePicker } from './FitnessScreen';

const ZONES = [
  { name: 'Warm up', from: 0.5, color: '#64D2FF' },
  { name: 'Fat burn', from: 0.6, color: '#30D158' },
  { name: 'Cardio', from: 0.7, color: '#FFD60A' },
  { name: 'Hard', from: 0.8, color: '#FF9F0A' },
  { name: 'Peak', from: 0.9, color: '#FF375F' },
];

const two = (n: number) => String(n).padStart(2, '0');
const timer = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${two(Math.floor(s / 60))}:${two(s % 60)}`);

export default function WorkoutScreen({ navigation }: NativeStackScreenProps<RootStack, 'Workout'>) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const ring = useRing();
  const [type, setType] = useState<WorkoutType>('run');
  const [phase, setPhase] = useState<'ready' | 'running' | 'paused'>('ready');
  const [seconds, setSeconds] = useState(0);
  const [hr, setHr] = useState<number | null>(null);
  const [series, setSeries] = useState<number[]>([]);
  const startedAt = useRef(0);
  const stopStream = useRef<null | (() => void)>(null);
  const lastSample = useRef(0);
  const health = useHealth();
  const [steps, setSteps] = useState(0);
  const stepsBefore = useRef(0); // steps from earlier running stretches (before a pause)
  const elapsedBefore = useRef(0); // ms from earlier running stretches
  const runStart = useRef(0);
  const onFoot = ['walk', 'run', 'hiit', 'football', 'other'].includes(type);
  const metres = stepsToMetres(steps, profile?.body.heightCm) * (type === 'run' ? 1.25 : 1);
  const pace = metres > 50 && seconds > 0 ? (seconds / 60) / (metres / 1000) : 0; // min per km

  const maxHr = 220 - (profile?.body.age ?? 30);
  const zone = hr ? [...ZONES].reverse().find((z) => hr >= z.from * maxHr) : undefined;
  const hrValues = series.filter((v) => v > 0);
  const avgHr = hrValues.length ? Math.round(hrValues.reduce((a, b) => a + b, 0) / hrValues.length) : undefined;
  const kcal = workoutKcal(type, seconds / 60, profile?.body, avgHr);
  const canStream = (ringSupported || !!ring.demo) && !!ring.device;

  // pulsing heart
  const beat = useSharedValue(1);
  useEffect(() => {
    if (hr && phase === 'running') {
      const ms = Math.max(300, 60000 / hr);
      beat.value = withRepeat(withSequence(withTiming(1.18, { duration: ms * 0.25 }), withTiming(1, { duration: ms * 0.75 })), -1);
    } else beat.value = withTiming(1);
  }, [hr, phase, beat]);
  const heartStyle = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  // Wall-clock timer, so the time stays right even if the phone sleeps or the app is in the background.
  useEffect(() => {
    if (phase !== 'running') return;
    runStart.current = Date.now();
    const tick = () => setSeconds(Math.floor((elapsedBefore.current + Date.now() - runStart.current) / 1000));
    const id = setInterval(tick, 500);
    let sub: { remove(): void } | null = null;
    if (health.phone === 'counting') {
      try {
        sub = Pedometer.watchStepCount((r) => setSteps(stepsBefore.current + r.steps));
      } catch {}
    }
    return () => {
      clearInterval(id);
      elapsedBefore.current += Date.now() - runStart.current;
      sub?.remove();
      setSteps((v) => {
        stepsBefore.current = v;
        return v;
      });
    };
  }, [phase, health.phone]);

  useEffect(() => () => stopStream.current?.(), []);

  const startHr = async () => {
    if (!canStream || stopStream.current) return;
    try {
      stopStream.current = await streamHeartRate((bpm) => {
        setHr(bpm);
        const now = Date.now();
        if (now - lastSample.current > 9000) {
          lastSample.current = now;
          setSeries((s) => [...s, bpm].slice(-720));
        }
      });
    } catch (e: any) {
      Alert.alert('Heart rate unavailable', e?.message ?? 'Couldn’t reach your ring. The timer still works.');
    }
  };

  const start = () => {
    haptic('success');
    if (phase === 'ready') startedAt.current = Date.now();
    setPhase('running');
    startHr();
  };

  const pause = () => {
    haptic('medium');
    setPhase('paused');
  };

  const finish = async () => {
    stopStream.current?.();
    stopStream.current = null;
    const minutes = Math.max(1, Math.round(seconds / 60));
    await patchFitness(todayKey(), (f) => ({
      ...f,
      workouts: [
        ...(f.workouts ?? []),
        {
          id: newId(),
          type,
          start: startedAt.current || Date.now() - seconds * 1000,
          minutes,
          kcal: workoutKcal(type, minutes, profile?.body, avgHr),
          avgHr,
          maxHr: hrValues.length ? Math.max(...hrValues) : undefined,
          hr: series.length ? series : undefined,
          steps: steps || undefined,
          distanceM: steps && onFoot ? Math.round(metres) : undefined,
          source: 'live',
        },
      ],
    }));
    haptic('success');
    navigation.goBack();
  };

  const end = () => {
    if (seconds < 30) {
      stopStream.current?.();
      navigation.goBack();
      return;
    }
    Alert.alert('Finish workout?', `${timer(seconds)} · ${kcal} kcal`, [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { stopStream.current?.(); navigation.goBack(); } },
      { text: 'Save', onPress: finish },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Tap onPress={end} scaleTo={0.88} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#1C1C1E', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={20} color="#fff" />
        </Tap>
        <Text style={[font.headline, { color: '#fff', flex: 1, textAlign: 'center', marginRight: 36 }]}>{WORKOUTS[type].label}</Text>
      </View>

      {phase === 'ready' ? (
        <View style={{ marginTop: 24 }}>
          <Text style={[font.footnote, { color: '#8E8E93', marginBottom: 8 }]}>CHOOSE A WORKOUT</Text>
          <WorkoutTypePicker value={type} onChange={setType} />
          <Text style={[font.footnote, { color: '#8E8E93', marginTop: 16 }]}>
            {canStream ? 'Live heart rate will come from your ring.' : 'Pair your ring on the Fitness tab to see live heart rate. The timer works without it.'}
          </Text>
        </View>
      ) : null}

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text style={{ color: fitColors.workout, fontSize: 76, fontFamily: fonts.displaySemi, fontVariant: ['tabular-nums'], letterSpacing: -2 }}>{timer(seconds)}</Text>
        <View style={{ flexDirection: 'row', marginTop: 18 }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.footnote, { color: '#8E8E93' }]}>ACTIVE KCAL</Text>
            <Text style={{ color: fitColors.move, fontSize: 40, fontFamily: fonts.displaySemi, fontVariant: ['tabular-nums'] }}>{kcal}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[font.footnote, { color: '#8E8E93' }]}>HEART RATE</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 40, fontFamily: fonts.displaySemi, fontVariant: ['tabular-nums'] }}>{hr ?? '--'}</Text>
              <Animated.View style={[{ marginLeft: 8 }, heartStyle]}>
                <Ionicons name="heart" size={26} color={fitColors.heart} />
              </Animated.View>
            </View>
          </View>
        </View>
        {onFoot && health.phone === 'counting' ? (
          <View style={{ flexDirection: 'row', marginTop: 18 }}>
            <View style={{ flex: 1 }}>
              <Text style={[font.footnote, { color: '#8E8E93' }]}>STEPS</Text>
              <Text style={{ color: fitColors.steps, fontSize: 32, fontFamily: fonts.displaySemi, fontVariant: ['tabular-nums'] }}>{steps.toLocaleString('en-GB')}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[font.footnote, { color: '#8E8E93' }]}>{type === 'walk' || type === 'run' ? 'PACE' : 'DISTANCE'}</Text>
              <Text style={{ color: '#fff', fontSize: 32, fontFamily: fonts.displaySemi, fontVariant: ['tabular-nums'] }}>
                {type === 'walk' || type === 'run'
                  ? pace && pace < 60
                    ? `${Math.floor(pace)}:${String(Math.round((pace % 1) * 60) % 60).padStart(2, '0')}/km`
                    : '--'
                  : `${(metres / 1000).toFixed(2)} km`}
              </Text>
            </View>
          </View>
        ) : null}
        {zone ? (
          <View style={{ flexDirection: 'row', marginTop: 16, gap: 4 }}>
            {ZONES.map((z) => (
              <View key={z.name} style={{ flex: 1 }}>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: z.color, opacity: z === zone ? 1 : 0.25 }} />
                {z === zone ? <Text style={[font.caption, { color: z.color, marginTop: 4 }]}>{z.name}</Text> : null}
              </View>
            ))}
          </View>
        ) : null}
        {series.length > 2 ? (
          <View style={{ marginTop: 18 }}>
            <LineChart values={series} color={fitColors.heart} height={80} />
            {avgHr ? <Text style={[font.caption, { color: '#8E8E93', marginTop: 4 }]}>Average {avgHr} bpm</Text> : null}
          </View>
        ) : null}
      </View>

      {phase === 'running' ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button title="Pause" kind="secondary" onPress={pause} style={{ flex: 1 }} />
          <Button title="End" kind="danger" onPress={end} style={{ flex: 1 }} />
        </View>
      ) : phase === 'paused' ? (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button title="Resume" onPress={start} style={{ flex: 1 }} />
          <Button title="End" kind="danger" onPress={end} style={{ flex: 1 }} />
        </View>
      ) : (
        <Button title="Start" onPress={start} style={{ backgroundColor: fitColors.exercise }} />
      )}
    </View>
  );
}
