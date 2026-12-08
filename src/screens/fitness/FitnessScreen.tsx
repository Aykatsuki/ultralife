import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import DateBar from '../../components/DateBar';
import Ring from '../../components/Ring';
import { ActivityRings, Bars, LiquidBar, fitColors, LineChart, StageBar, Stat, stageColors } from '../../components/fitness';
import { Button, Card, Empty, Field, haptic, Screen, SectionTitle, Sheet, Tap } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDocData, useCollection, newId } from '../../lib/data';
import { addDays, fromKey, relativeLabel, shortDay, todayKey, ukDate } from '../../lib/dates';
import {
  dayTotals,
  fitnessGoals,
  FitnessGoals,
  fmtDuration,
  patchFitness,
  sleepScore,
  stressLevel,
  useFitnessAll,
  useFitnessDay,
  workoutKcal,
  WORKOUTS,
  WorkoutType,
  FitnessDay,
  stepStreak,
} from '../../lib/fitness';
import { connectHealth, enablePhoneSteps, openHealthConnect, refreshHealth, useHealth } from '../../lib/health';
import { clearPairing, disableDemo, enableDemo, FoundRing, findRing, forget, getRing, measure, pair, ringSupported, scan, sync, useRing } from '../../lib/ring/ring';
import PairingCard from '../../components/PairingCard';
import { showBanner } from '../../components/Banner';
import type { RealtimeKind } from '../../lib/ring/protocol';
import type { WeightEntry } from '../../lib/types';
import { font, useTheme, fonts } from '../../theme';

const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 5);
const ago = (ms?: number) => {
  if (!ms) return 'never';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} days ago`;
};

export default function FitnessScreen() {
  const t = useTheme();
  const nav = useNavigation<any>();
  const { profile, updateProfile } = useAuth();
  const ring = useRing();
  const goals = fitnessGoals(profile);
  const [date, setDate] = useState(todayKey());
  const { data } = useFitnessDay(date);
  const all = useFitnessAll().rows;
  const weightRows = useCollection<WeightEntry>('weights').rows;
  const weights = useMemo(() => [...weightRows].sort((a, b) => (a.id < b.id ? -1 : 1)), [weightRows]);
  const health = useHealth();
  // fresh numbers whenever you open Fitness
  useFocusEffect(useCallback(() => void refreshHealth(true), []));
  const [sheet, setSheet] = useState<null | 'ring' | 'workout' | 'weight' | 'goals'>(null);
  const isToday = date === todayKey();

  const totals = dayTotals(data);
  const steps = isToday ? Math.max(totals.steps, ring.liveSteps ?? 0, health.phoneToday) : totals.steps;
  const streak = useMemo(() => stepStreak(all, goals.steps, todayKey(), addDays, isToday ? steps : 0), [all, goals.steps, isToday, steps]);
  const distanceKm = totals.distanceKm || (steps * 0.76) / 1000;
  // days with only ring data aren't re-shaped by withSources, so they carry no source tag
  const source = ((data as any)?.source ?? (data?.steps ? 'ring' : undefined)) as 'ring' | 'phone' | 'health' | undefined;
  const marked = useMemo(() => new Set(all.filter((d) => d.steps || d.sleep || d.workouts?.length).map((d) => d.id)), [all]);

  // Week = last 7 days ending on the selected date
  const week = useMemo(() => {
    const byId = new Map(all.map((d) => [d.id, d]));
    return [...Array(7)].map((_, i) => {
      const k = addDays(date, i - 6);
      return { key: k, day: byId.get(k) };
    });
  }, [all, date]);
  const weekWorkouts = week.reduce((a, w) => a + (w.day?.workouts?.length ?? 0), 0);

  const sleep = data?.sleep;
  const score = sleep ? sleepScore(sleep, goals.sleepHours) : 0;

  return (
    <Screen title="Fitness" right={<RingPill onPress={() => setSheet('ring')} />}>
      {!ringSupported && !ring.demo ? (
        <Tap onPress={() => setSheet('ring')} scaleTo={0.98}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
            <Ionicons name="information-circle" size={22} color={t.tint} />
            <Text style={[font.footnote, { color: t.textSecondary, flex: 1, marginLeft: 10 }]}>
              Connecting a real ring needs the installed app (APK). Tap to try the demo ring.
            </Text>
            <Ionicons name="chevron-forward" size={16} color={t.textTertiary} />
          </Card>
        </Tap>
      ) : ring.progress ? (
        <Animated.View entering={FadeInDown} exiting={FadeOut}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
            <ActivityIndicator />
            <Text style={[font.subhead, { color: t.text, marginLeft: 10 }]}>{ring.progress}</Text>
          </Card>
        </Animated.View>
      ) : null}

      <DateBar date={date} onChange={setDate} marked={marked} />

      <Animated.View key={date} entering={FadeIn.duration(220)}>
        {/* ------------------------------------------------ Activity hero */}
        <Card style={{ paddingVertical: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
            <ActivityRings
              size={128}
              values={[
                { value: totals.activeKcal, goal: goals.activeKcal, color: fitColors.move },
                { value: totals.activeMin, goal: goals.activeMin, color: fitColors.exercise },
                { value: steps, goal: goals.steps, color: fitColors.steps },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={[font.footnote, { color: t.textSecondary, fontFamily: fonts.semibold }]}>{isToday ? 'Steps today' : 'Steps'}</Text>
              <Text style={{ fontFamily: fonts.display, fontSize: 38, letterSpacing: -1.5, color: t.text, lineHeight: 42 }} numberOfLines={1} adjustsFontSizeToFit>
                {steps.toLocaleString('en-GB')}
              </Text>
              <Text style={[font.footnote, { color: steps >= goals.steps ? t.success : t.textSecondary }]}>
                {steps >= goals.steps ? 'Step goal hit 🎉' : `${(goals.steps - steps).toLocaleString('en-GB')} to your ${goals.steps.toLocaleString('en-GB')} goal`}
              </Text>
              {streak ? (
                <View style={{ alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#FF9F0A22', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Text style={[font.footnote, { color: '#C2410C', fontFamily: fonts.bold }]}>🔥 {streak}-day streak</Text>
                </View>
              ) : null}
            </View>
          </View>
          <View style={{ flexDirection: 'row', marginTop: 16 }}>
            <RingStat label="Move" value={String(totals.activeKcal)} goal={`/${goals.activeKcal} kcal`} color={fitColors.move} />
            <View style={{ flex: 1 }} />
            <RingStat label="Exercise" value={String(totals.activeMin)} goal={`/${goals.activeMin} min`} color={fitColors.exercise} />
            <View style={{ flex: 1 }} />
            <RingStat label="Distance" value={distanceKm.toFixed(2)} goal=" km" color={fitColors.steps} />
          </View>
          <Text style={[font.caption, { color: t.textTertiary, marginTop: 12 }]}>
            {source === 'ring' ? 'Counted by Flow 1' : source === 'health' ? 'From Health Connect' : source === 'phone' ? 'Counted by your phone' : isToday && health.phone === 'counting' ? 'Counting with your phone' : 'Carry your phone or wear Flow 1 to count steps'}
            {isToday && health.from && source !== 'ring' ? ` · since ${clock(health.from)} today` : ''}
          </Text>
        </Card>

        {isToday ? <SourcesCard /> : null}

        {data?.hourly?.some((v) => v > 0) ? (
          <Card style={{ marginTop: 12 }}>
            <Text style={[font.footnote, { color: t.textSecondary, marginBottom: 10 }]}>STEPS BY HOUR</Text>
            <Bars values={data.hourly} color={fitColors.steps} height={80} labels={[...Array(24)].map((_, i) => (i % 6 === 0 ? String(i).padStart(2, '0') : ''))} />
          </Card>
        ) : null}

        {/* ------------------------------------------------ Heart */}
        <SectionTitle>Heart</SectionTitle>
        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat label="Resting" value={data?.restingHr ? String(data.restingHr) : '—'} unit="bpm" color={fitColors.heart} />
            <Stat label="Average" value={data?.avgHr ? String(data.avgHr) : '—'} unit="bpm" />
            <Stat label="Range" value={data?.minHr ? `${data.minHr}–${data.maxHr}` : '—'} />
          </View>
          {data?.hr?.some((v) => v > 0) ? (
            <View style={{ marginTop: 14 }}>
              <LineChart values={data.hr} color={fitColors.heart} height={110} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                {['00:00', '06:00', '12:00', '18:00', '24:00'].map((l) => (
                  <Text key={l} style={[font.caption, { color: t.textTertiary, fontSize: 10 }]}>
                    {l}
                  </Text>
                ))}
              </View>
            </View>
          ) : (
            <Text style={[font.footnote, { color: t.textTertiary, marginTop: 10 }]}>Heart rate from Flow 1 or Health Connect appears here.</Text>
          )}
          <View style={{ flexDirection: 'row', marginTop: 14, gap: 10 }}>
            <Stat label="Blood oxygen" value={data?.spot?.spo2 ? `${data.spot.spo2.value}%` : '—'} color={fitColors.spo2} />
            <Stat label="HRV" value={data?.spot?.hrv ? String(data.spot.hrv.value) : data?.hrvAvg ? String(data.hrvAvg) : '—'} unit="ms" color={fitColors.hrv} />
            <Stat label="Last reading" value={data?.spot?.hr ? String(data.spot.hr.value) : '—'} unit="bpm" />
          </View>
          {isToday && (ringSupported || ring.demo) && ring.device ? <MeasureRow /> : null}
        </Card>

        {/* ------------------------------------------------ Stress */}
        <SectionTitle>Stress</SectionTitle>
        <StressCard day={data} isToday={isToday} />

        {/* ------------------------------------------------ Sleep */}
        <SectionTitle>Sleep</SectionTitle>
        <Card>
          {sleep ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ring value={sleep.total} goal={goals.sleepHours * 60} color={fitColors.sleep} size={92} stroke={10} overIsBad={false} label={fmtDuration(sleep.total)} labelSize={16} />
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <Text style={[font.title, { color: t.text }]}>
                    {score}
                    <Text style={[font.subhead, { color: t.textSecondary }]}> sleep score</Text>
                  </Text>
                  <Text style={[font.subhead, { color: t.textSecondary, marginTop: 2 }]}>
                    {clock(sleep.start)} – {clock(sleep.end)} · goal {goals.sleepHours} h
                  </Text>
                </View>
              </View>
              <View style={{ marginTop: 14 }}>
                <StageBar stages={sleep.stages} />
              </View>
              <View style={{ flexDirection: 'row', marginTop: 12 }}>
                {(['deep', 'light', 'rem', 'awake'] as const).map((s) => (
                  <View key={s} style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: stageColors[s], marginRight: 5 }} />
                      <Text style={[font.caption, { color: t.textSecondary }]}>{s === 'rem' ? 'REM' : s[0].toUpperCase() + s.slice(1)}</Text>
                    </View>
                    <Text style={[font.headline, { color: t.text, marginTop: 2 }]}>{fmtDuration(sleep[s])}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <Empty title="No sleep recorded" message={isToday ? 'Wear Flow 1 to bed (or connect Health Connect), then open the app in the morning.' : undefined} />
          )}
        </Card>

        {/* ------------------------------------------------ Workouts */}
        <SectionTitle>Workouts</SectionTitle>
        <Card style={{ paddingVertical: 6 }}>
          {totals.workouts.length ? (
            totals.workouts.map((w, i) => (
              <Animated.View key={w.id} entering={FadeInDown.springify().damping(18)}>
                <Pressable
                  onLongPress={() =>
                    Alert.alert('Delete this workout?', undefined, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => patchFitness(date, (f) => ({ ...f, workouts: (f.workouts ?? []).filter((x) => x.id !== w.id) })) },
                    ])
                  }
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: i === totals.workouts.length - 1 ? 0 : 0.5, borderBottomColor: t.separator }}
                >
                  <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: fitColors.workout + '22', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                    <Ionicons name={WORKOUTS[w.type].icon as any} size={19} color={fitColors.workout} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[font.body, { color: t.text }]}>{WORKOUTS[w.type].label}</Text>
                    <Text style={[font.footnote, { color: t.textSecondary }]}>
                      {clock(w.start)} · {fmtDuration(w.minutes)}
                      {w.distanceM ? ` · ${(w.distanceM / 1000).toFixed(2)} km` : ''}
                      {w.avgHr ? ` · avg ${w.avgHr} bpm` : ''}
                      {w.notes ? ` · ${w.notes}` : ''}
                    </Text>
                  </View>
                  <Text style={[font.headline, { color: t.text }]}>{w.kcal} kcal</Text>
                </Pressable>
              </Animated.View>
            ))
          ) : (
            <Text style={[font.subhead, { color: t.textSecondary, paddingVertical: 10 }]}>No workouts {isToday ? 'yet today' : 'this day'}.</Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10, paddingVertical: 10 }}>
            {isToday ? <Button title="Start Workout" onPress={() => nav.navigate('Workout')} style={{ flex: 1 }} /> : null}
            <Button title="Log Workout" kind="secondary" onPress={() => setSheet('workout')} style={{ flex: 1 }} />
          </View>
        </Card>

        {/* ------------------------------------------------ Week */}
        <SectionTitle>Last 7 days</SectionTitle>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
            <Ring value={weekWorkouts} goal={goals.workoutsPerWeek} color={fitColors.workout} size={58} stroke={7} overIsBad={false} label={`${weekWorkouts}/${goals.workoutsPerWeek}`} labelSize={12} />
            <View style={{ marginLeft: 12, flex: 1 }}>
              <Text style={[font.headline, { color: t.text }]}>Workouts this week</Text>
              <Text style={[font.footnote, { color: t.textSecondary }]}>
                {weekWorkouts >= goals.workoutsPerWeek ? 'Weekly goal reached 🎉' : `${goals.workoutsPerWeek - weekWorkouts} more to hit your goal`}
              </Text>
            </View>
          </View>
          <Text style={[font.footnote, { color: t.textSecondary, marginBottom: 8 }]}>STEPS · dashed line is your goal</Text>
          <Bars
            values={week.map((w) => w.day?.steps ?? 0)}
            color={fitColors.steps}
            goal={goals.steps}
            labels={week.map((w) => shortDay(fromKey(w.key).getDay()).slice(0, 1))}
            highlight={6}
          />
          <View style={{ flexDirection: 'row', marginTop: 14 }}>
            <Stat label="Avg steps" value={Math.round(week.reduce((a, w) => a + (w.day?.steps ?? 0), 0) / 7).toLocaleString('en-GB')} />
            <Stat
              label="Avg sleep"
              value={(() => {
                const n = week.filter((w) => w.day?.sleep);
                return n.length ? fmtDuration(n.reduce((a, w) => a + w.day!.sleep!.total, 0) / n.length) : '—';
              })()}
            />
            <Stat
              label="Resting HR"
              value={(() => {
                const n = week.filter((w) => w.day?.restingHr);
                return n.length ? String(Math.round(n.reduce((a, w) => a + w.day!.restingHr!, 0) / n.length)) : '—';
              })()}
              unit="bpm"
            />
          </View>
        </Card>
      </Animated.View>

      {/* ------------------------------------------------ Weight */}
      <SectionTitle right={<SmallLink title="Log" onPress={() => setSheet('weight')} />}>Weight</SectionTitle>
      <Card>
        {weights.length ? (
          <>
            <View style={{ flexDirection: 'row' }}>
              <Stat label="Current" value={String(weights[weights.length - 1].kg)} unit="kg" color={fitColors.weight} />
              <Stat label="Goal" value={profile?.body.goalWeightKg ? String(profile.body.goalWeightKg) : '—'} unit="kg" />
              <Stat
                label="To go"
                value={profile?.body.goalWeightKg ? (Math.round(Math.abs(weights[weights.length - 1].kg - profile.body.goalWeightKg) * 10) / 10).toString() : '—'}
                unit="kg"
              />
            </View>
            {weights.length > 1 ? (
              <View style={{ marginTop: 14 }}>
                <LineChart values={weights.slice(-30).map((w) => w.kg)} color={fitColors.weight} height={90} />
                <Text style={[font.caption, { color: t.textTertiary, marginTop: 4 }]}>
                  {ukDate(weights.slice(-30)[0].date)} – {ukDate(weights[weights.length - 1].date)}
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <Empty title="No weigh-ins yet" message="Log your weight to see your progress towards your goal." />
        )}
      </Card>

      <View style={{ marginTop: 22 }}>
        <Button title="Edit Fitness Goals" kind="secondary" onPress={() => setSheet('goals')} />
      </View>

      <RingSheet visible={sheet === 'ring'} onClose={() => setSheet(null)} />
      <WorkoutSheet visible={sheet === 'workout'} date={date} onClose={() => setSheet(null)} />
      <WeightSheet visible={sheet === 'weight'} onClose={() => setSheet(null)} last={weights[weights.length - 1]?.kg ?? profile?.body.weightKg} onSave={(kg) => {
        const today = todayKey();
        setDocData('weights', today, { date: today, kg });
        updateProfile((p) => ({ ...p, body: { ...p.body, weightKg: kg } }));
      }} />
      <GoalsSheet visible={sheet === 'goals'} onClose={() => setSheet(null)} goals={goals} onSave={(g) => updateProfile((p) => ({ ...p, fitnessGoals: g }))} />
    </Screen>
  );
}

/* ------------------------------------------------------------ small pieces */

function RingStat({ label, value, goal, color }: { label: string; value: string; goal: string; color: string }) {
  const t = useTheme();
  return (
    <View>
      <Text style={[font.caption, { color, fontFamily: fonts.bold, textTransform: 'uppercase' }]}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 20, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}>
        {value}
        <Text style={[font.footnote, { color: t.textSecondary, fontFamily: fonts.medium }]}>{goal}</Text>
      </Text>
    </View>
  );
}

/** Where steps and health data come from, with one-tap fixes when something is off. */
function SourcesCard() {
  const t = useTheme();
  const h = useHealth();
  const [busy, setBusy] = useState(false);
  const phoneOk = h.phone === 'counting';
  const hcAvailable = Platform.OS === 'android' && h.hc !== 'unsupported';
  if (phoneOk && (!hcAvailable || h.hc === 'on')) return null;

  const fixPhone = async () => {
    haptic('light');
    const st = await enablePhoneSteps(true);
    if (st === 'denied') Linking.openSettings().catch(() => {});
  };
  const fixHc = async () => {
    if (h.hc === 'not-installed' || h.hc === 'update-required') {
      Linking.openURL('market://details?id=com.google.android.apps.healthdata').catch(() => Linking.openURL('https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata'));
      return;
    }
    setBusy(true);
    try {
      const n = await connectHealth();
      if (n) {
        haptic('success');
        showBanner({ title: 'Health Connect linked', body: `Reading ${n} kinds of health data.`, icon: 'heart-circle' });
      }
    } catch (e: any) {
      Alert.alert('Health Connect', e?.message ?? 'Could not connect.');
    } finally {
      setBusy(false);
    }
  };

  const row = (icon: any, color: string, title: string, sub: string, action: string | null, onPress: () => void, done = true) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 12 }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={19} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[font.headline, { color: t.text }]}>{title}</Text>
        <Text style={[font.footnote, { color: t.textSecondary }]}>{sub}</Text>
      </View>
      {action ? (
        <Tap onPress={onPress} scaleTo={0.9} style={{ backgroundColor: t.tint, borderRadius: 999, paddingHorizontal: 14, height: 34, justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={[font.footnote, { color: '#fff', fontFamily: fonts.bold }]}>{action}</Text>}
        </Tap>
      ) : (
        <Ionicons name={done ? 'checkmark-circle' : 'information-circle-outline'} size={22} color={done ? t.success : t.textTertiary} />
      )}
    </View>
  );

  return (
    <Card style={{ marginTop: 12, paddingVertical: 8 }}>
      {h.phone === 'unavailable'
        ? row('footsteps', fitColors.steps, 'Phone step counter', Platform.OS === 'web' ? 'Install the app on your phone to count steps.' : 'This phone has no step sensor — wear Flow 1 instead.', null, () => {}, false)
        : row(
            'footsteps',
            fitColors.steps,
            'Phone step counter',
            phoneOk ? 'Counting steps, even when the app is closed.' : h.phone === 'denied' ? 'Allow “Physical activity” in settings to count steps.' : 'Count steps with your phone — no ring needed.',
            phoneOk ? null : h.phone === 'denied' ? 'Settings' : 'Turn on',
            fixPhone,
          )}
      {hcAvailable
        ? row(
            'heart-circle',
            fitColors.heart,
            'Health Connect',
            h.hc === 'on'
              ? `Reading ${h.hcTypes || 'your'} kinds of data from other apps.`
              : h.hc === 'not-installed'
                ? 'Install Health Connect to bring in heart rate and sleep from your watch.'
                : 'Bring in heart rate, sleep and steps from Samsung Health, Fitbit and more.',
            h.hc === 'on' ? null : h.hc === 'not-installed' || h.hc === 'update-required' ? 'Get it' : 'Connect',
            fixHc,
          )
        : null}
    </Card>
  );
}

function SmallLink({ title, onPress }: { title: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={10}>
      <Text style={[font.subhead, { color: t.tint, fontFamily: fonts.semibold }]}>{title}</Text>
    </Pressable>
  );
}

function RingPill({ onPress }: { onPress: () => void }) {
  const t = useTheme();
  const r = useRing();
  const on = r.status === 'connected' || r.status === 'syncing';
  const busy = r.status === 'connecting' || r.status === 'syncing';
  return (
    <Tap onPress={onPress} scaleTo={0.92} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: 18, height: 36, paddingHorizontal: 12, marginLeft: 8 }}>
      {busy ? <ActivityIndicator size="small" /> : <Ionicons name={on ? 'radio-button-on' : 'ellipse-outline'} size={16} color={on ? t.success : t.textTertiary} />}
      <Text style={[font.footnote, { color: t.text, fontFamily: fonts.semibold, marginLeft: 6 }]}>
        {r.device ? (r.battery != null ? `${r.battery}%` : 'Ring') : 'Add ring'}
      </Text>
    </Tap>
  );
}

function MeasureRow() {
  const t = useTheme();
  const r = useRing();
  const run = async (kind: RealtimeKind) => {
    haptic('medium');
    try {
      const v = await measure(kind);
      haptic('success');
      const title = kind === 'HR' ? 'Heart rate' : kind === 'SPO2' ? 'Blood oxygen' : kind === 'STRESS' ? 'Stress' : 'HRV';
      const text = kind === 'HR' ? `${v} bpm` : kind === 'SPO2' ? `${v}%` : kind === 'STRESS' ? `${v} · ${stressLevel(v)?.label ?? ''}` : `${v} ms`;
      Alert.alert(title, text);
    } catch (e: any) {
      haptic('warning');
      Alert.alert('Measurement failed', e?.message);
    }
  };
  const btn = (kind: RealtimeKind, label: string, icon: any, color: string) => {
    const active = r.measuring === kind;
    return (
      <Tap
        key={kind}
        onPress={() => !r.measuring && run(kind)}
        scaleTo={0.94}
        style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: color + (active ? '33' : '18'), opacity: r.measuring && !active ? 0.5 : 1 }}
      >
        {active ? <ActivityIndicator color={color} /> : <Ionicons name={icon} size={20} color={color} />}
        <Text style={[font.caption, { color: t.text, marginTop: 4 }]}>{active ? 'Measuring…' : label}</Text>
      </Tap>
    );
  };
  return (
    <View style={{ marginTop: 14 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {btn('HR', 'Heart rate', 'heart', fitColors.heart)}
        {btn('SPO2', 'SpO₂', 'water', fitColors.spo2)}
        {btn('HRV', 'HRV', 'pulse', fitColors.hrv)}
        {btn('STRESS', 'Stress', 'leaf', fitColors.stress)}
      </View>
      {r.measuring ? <Text style={[font.caption, { color: t.textSecondary, marginTop: 8, textAlign: 'center' }]}>Keep still — this takes up to 40 seconds.</Text> : null}
    </View>
  );
}

function StressCard({ day, isToday }: { day?: FitnessDay | null; isToday: boolean }) {
  const t = useTheme();
  const values = day?.stress ?? [];
  const has = values.some((v) => v > 0);
  const latestLog = [...values].reverse().find((v) => v > 0);
  const latest = day?.spot?.stress && (!latestLog || isToday) ? day.spot.stress.value : latestLog;
  const avg = day?.stressAvg;
  const level = stressLevel(latest ?? avg);
  const counts = { relaxed: 0, normal: 0, medium: 0, high: 0 };
  values.forEach((v) => {
    if (!v) return;
    if (v < 30) counts.relaxed++;
    else if (v < 60) counts.normal++;
    else if (v < 80) counts.medium++;
    else counts.high++;
  });
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={[font.caption, { color: t.textSecondary }]}>{latest ? 'Latest' : 'Today'}</Text>
          <Text style={{ color: level?.color ?? t.text, fontSize: 30, fontFamily: fonts.display, letterSpacing: -0.5 }}>
            {latest ?? avg ?? '—'}
            {level ? <Text style={[font.subhead, { color: t.textSecondary, fontFamily: fonts.medium }]}> {level.label}</Text> : null}
          </Text>
        </View>
        <Stat label="Day average" value={avg ? String(avg) : '—'} />
      </View>
      {has ? (
        <>
          <View style={{ marginTop: 14 }}>
            <StressBars values={values} />
          </View>
          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            {(
              [
                ['Relaxed', counts.relaxed, '#30D158'],
                ['Normal', counts.normal, '#64D2FF'],
                ['Medium', counts.medium, '#FF9F0A'],
                ['High', counts.high, '#FF453A'],
              ] as const
            ).map(([label, n, color]) => (
              <View key={label} style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 5 }} />
                  <Text style={[font.caption, { color: t.textSecondary }]}>{label}</Text>
                </View>
                <Text style={[font.headline, { color: t.text, marginTop: 2 }]}>{fmtDuration(n * 30)}</Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text style={[font.footnote, { color: t.textTertiary, marginTop: 10 }]}>
          {isToday ? 'Your ring checks your stress every 30 minutes. It appears here after a sync, or tap Stress under Heart for a reading now.' : 'No stress readings for this day.'}
        </Text>
      )}
      <Text style={[font.caption, { color: t.textTertiary, marginTop: 12 }]}>
        Estimated from heart-rate variability (1–100). Rings can’t measure cortisol.
      </Text>
    </Card>
  );
}

/** 48 half-hour bars coloured by stress level. */
function StressBars({ values }: { values: number[] }) {
  const t = useTheme();
  const H = 70;
  return (
    <View>
      <View style={{ height: H, flexDirection: 'row', alignItems: 'flex-end' }}>
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, marginHorizontal: 0.75, height: Math.max(2, (v / 100) * H), borderRadius: 2, backgroundColor: v ? stressLevel(v)!.color : t.track }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        {['00:00', '06:00', '12:00', '18:00', '24:00'].map((l) => (
          <Text key={l} style={[font.caption, { color: t.textTertiary, fontSize: 10 }]}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------ ring sheet */

function RingSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const r = useRing();
  const [found, setFound] = useState<FoundRing[]>([]);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const stopRef = useRef<null | (() => void)>(null);

  const stopScan = () => {
    stopRef.current?.();
    stopRef.current = null;
  };
  useEffect(() => {
    if (!visible) stopScan();
    else setError('');
  }, [visible]);

  const startScan = async () => {
    setError('');
    setFound([]);
    setScanning(true);
    try {
      stopRef.current = await scan(setFound, () => setScanning(false));
    } catch (e: any) {
      setScanning(false);
      setError(e?.message ?? 'Couldn’t scan.');
    }
  };

  const doPair = (f: FoundRing) => {
    stopScan();
    setError('');
    haptic('medium');
    pair(f).catch(() => {}); // the pairing card shows progress and any error
  };

  const close = () => {
    stopScan();
    const p = getRing().pairing;
    if (p?.stage === 'ready' || p?.stage === 'failed') clearPairing();
    // Where system notifications aren't available (e.g. Expo Go), confirm in the app instead.
    if (p?.stage === 'ready' && !p.notified)
      showBanner({
        title: 'Ring connected',
        body: `${p.name} is paired and ready. Your activity, heart rate, sleep and stress will sync automatically.`,
        icon: 'radio-button-on',
        color: t.success,
      });
    onClose();
  };

  const action = async (name: string, fn: () => Promise<unknown>) => {
    setBusy(name);
    setError('');
    try {
      await fn();
      haptic('success');
    } catch (e: any) {
      setError(e?.message ?? 'Something went wrong.');
    }
    setBusy('');
  };

  const tryDemo = async () => {
    await enableDemo();
    haptic('light');
    startScan();
  };

  const statusText: Record<string, string> = {
    connected: 'Connected',
    syncing: 'Syncing…',
    connecting: 'Connecting…',
    disconnected: 'Not connected',
    unpaired: 'No ring paired',
    unsupported: 'Needs the installed app',
  };

  const demoLink = !r.demo ? (
    <Pressable onPress={tryDemo} hitSlop={8} style={{ alignSelf: 'center', marginTop: 16, padding: 4 }}>
      <Text style={[font.subhead, { color: t.tint }]}>No ring yet? Try the demo ring</Text>
    </Pressable>
  ) : null;

  return (
    <Sheet visible={visible} onClose={close} title={r.pairing ? undefined : 'Smart Ring'}>
      <ScrollView style={{ maxHeight: 600 }} keyboardShouldPersistTaps="handled">
        {r.pairing ? (
          <PairingCard
            pairing={r.pairing}
            battery={r.battery}
            onDone={close}
            onRetry={() => {
              clearPairing();
              startScan();
            }}
          />
        ) : !ringSupported && !r.demo ? (
          <>
            <Text style={[font.subhead, { color: t.textSecondary }]}>
              Connecting a real ring needs Bluetooth, which Expo Go doesn’t include. Build and install the APK (see README), then pair your ring here.
            </Text>
            <Text style={[font.subhead, { color: t.textSecondary, marginTop: 10 }]}>
              Meanwhile, the demo ring simulates a Colmi R03 so you can try pairing, syncing and live readings.
            </Text>
            <Button title="Try the Demo Ring" onPress={tryDemo} style={{ marginTop: 16 }} />
          </>
        ) : r.device ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 6, borderColor: t.text, marginRight: 14 }} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={[font.headline, { color: t.text }]}>{r.device.name}</Text>
                  {r.demo ? (
                    <View style={{ backgroundColor: t.tint + '22', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, marginLeft: 8 }}>
                      <Text style={[font.caption, { color: t.tint, fontFamily: fonts.bold }]}>DEMO</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[font.footnote, { color: r.status === 'connected' ? t.success : t.textSecondary }]}>
                  {statusText[r.status]}
                  {r.battery != null ? ` · ${r.battery}%${r.charging ? ' charging' : ''}` : ''}
                </Text>
                <Text style={[font.footnote, { color: t.textTertiary }]}>Last synced {ago(r.lastSync)}</Text>
              </View>
            </View>
            {r.progress ? <Text style={[font.footnote, { color: t.textSecondary, marginBottom: 6 }]}>{r.progress}</Text> : null}
            <Button title="Sync Now" onPress={() => action('sync', () => sync())} loading={busy === 'sync' || r.status === 'syncing'} style={{ marginTop: 8 }} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <Button title="Find Ring" kind="secondary" onPress={() => action('find', findRing)} loading={busy === 'find'} style={{ flex: 1 }} />
              <Button
                title="Forget"
                kind="secondary"
                style={{ flex: 1 }}
                onPress={() =>
                  Alert.alert('Forget this ring?', 'Your synced data stays in UltraLife.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Forget', style: 'destructive', onPress: () => forget() },
                  ])
                }
              />
            </View>
            {r.demo ? <Button title="Turn Off Demo Ring" kind="plain" onPress={() => action('demo', disableDemo)} style={{ marginTop: 6 }} /> : null}
            <Text style={[font.footnote, { color: t.textTertiary, marginTop: 12 }]}>
              {r.demo
                ? 'This is a simulated ring for demos. It behaves like a real Colmi R03, but its data is made up.'
                : 'The ring records heart rate every 5 minutes and stress every 30, plus steps, sleep, SpO₂ and HRV. UltraLife syncs automatically when you open the app.'}
            </Text>
          </>
        ) : (
          <>
            <Text style={[font.subhead, { color: t.textSecondary }]}>
              {r.demo
                ? 'Demo mode: scan to find a simulated Colmi R03 ring, then tap it to pair.'
                : 'Put your ring on its charger for a moment to wake it, keep it next to your phone, then scan. If it’s paired to another app (e.g. QRing), close that app first.'}
            </Text>
            <Button title={scanning ? 'Scanning…' : 'Scan for Rings'} onPress={scanning ? stopScan : startScan} loading={false} style={{ marginTop: 14 }} />
            {found.map((f) => (
              <Animated.View key={f.id} entering={FadeInDown.springify().damping(18)}>
                <Pressable onPress={() => doPair(f)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: t.separator }}>
                  <Ionicons name={f.likely ? 'ellipse' : 'bluetooth'} size={18} color={f.likely ? t.tint : t.textTertiary} style={{ marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[font.body, { color: t.text, fontFamily: f.likely ? fonts.semibold : fonts.regular }]}>{f.name}</Text>
                    <Text style={[font.caption, { color: t.textTertiary }]}>{f.likely ? 'Looks like a smart ring' : 'Other device'} · signal {f.rssi}</Text>
                  </View>
                  <Text style={[font.subhead, { color: f.likely ? t.tint : t.textTertiary, fontFamily: fonts.semibold }]}>Connect</Text>
                </Pressable>
              </Animated.View>
            ))}
            {scanning && !found.length ? <ActivityIndicator style={{ marginTop: 16 }} /> : null}
            {r.demo ? <Button title="Turn Off Demo Ring" kind="plain" onPress={() => action('demo', disableDemo)} style={{ marginTop: 10 }} /> : demoLink}
          </>
        )}
        {!r.pairing && (error || r.error) ? <Text style={[font.footnote, { color: t.danger, marginTop: 12 }]}>{error || r.error}</Text> : null}
      </ScrollView>
    </Sheet>
  );
}

/* ------------------------------------------------------------ workout / weight / goals sheets */

const TYPE_OPTIONS = (Object.keys(WORKOUTS) as WorkoutType[]).map((k) => ({ label: WORKOUTS[k].label, value: k }));

export function WorkoutTypePicker({ value, onChange }: { value: WorkoutType; onChange: (v: WorkoutType) => void }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {TYPE_OPTIONS.map((o) => {
        const on = o.value === value;
        return (
          <Tap
            key={o.value}
            onPress={() => onChange(o.value)}
            scaleTo={0.92}
            style={{ alignItems: 'center', width: 72, paddingVertical: 10, borderRadius: 14, backgroundColor: on ? fitColors.workout : t.cardAlt }}
          >
            <Ionicons name={WORKOUTS[o.value].icon as any} size={22} color={on ? '#fff' : t.text} />
            <Text style={[font.caption, { color: on ? '#fff' : t.text, marginTop: 4 }]}>{o.label}</Text>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

function WorkoutSheet({ visible, date, onClose }: { visible: boolean; date: string; onClose: () => void }) {
  const t = useTheme();
  const { profile } = useAuth();
  const [type, setType] = useState<WorkoutType>('walk');
  const [minutes, setMinutes] = useState('30');
  const [kcal, setKcal] = useState('');
  const [notes, setNotes] = useState('');
  const mins = parseInt(minutes, 10) || 0;
  const estimate = workoutKcal(type, mins, profile?.body);

  const save = () => {
    if (!mins) return;
    const start = fromKey(date);
    const now = new Date();
    start.setHours(now.getHours(), now.getMinutes());
    start.setMinutes(start.getMinutes() - mins);
    patchFitness(date, (f) => ({
      ...f,
      workouts: [
        ...(f.workouts ?? []),
        { id: newId(), type, start: start.getTime(), minutes: mins, kcal: parseInt(kcal, 10) || estimate, notes: notes.trim() || undefined, source: 'manual' },
      ],
    }));
    haptic('success');
    setNotes('');
    setKcal('');
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`Log Workout · ${relativeLabel(date)}`}>
      <WorkoutTypePicker value={type} onChange={setType} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Minutes" keyboardType="number-pad" value={minutes} onChangeText={setMinutes} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Calories (optional)" keyboardType="number-pad" value={kcal} onChangeText={setKcal} placeholder={`≈ ${estimate}`} />
        </View>
      </View>
      <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="e.g. 5 km in the park" />
      <Text style={[font.footnote, { color: t.textTertiary, marginBottom: 10 }]}>Leave calories blank to use an estimate from your weight and the workout type.</Text>
      <Button title="Save Workout" onPress={save} disabled={!mins} />
    </Sheet>
  );
}

function WeightSheet({ visible, onClose, last, onSave }: { visible: boolean; onClose: () => void; last?: number; onSave: (kg: number) => void }) {
  const [kg, setKg] = useState('');
  useEffect(() => {
    if (visible) setKg(last ? String(last) : '');
  }, [visible, last]);
  const v = parseFloat(kg.replace(',', '.'));
  return (
    <Sheet visible={visible} onClose={onClose} title="Log Weight">
      <Field label="Weight today (kg)" keyboardType="decimal-pad" value={kg} onChangeText={setKg} autoFocus />
      <Button
        title="Save"
        disabled={!(v > 20 && v < 400)}
        onPress={() => {
          onSave(Math.round(v * 10) / 10);
          haptic('success');
          onClose();
        }}
      />
    </Sheet>
  );
}

function GoalsSheet({ visible, onClose, goals, onSave }: { visible: boolean; onClose: () => void; goals: FitnessGoals; onSave: (g: FitnessGoals) => void }) {
  const t = useTheme();
  const [g, setG] = useState<Record<keyof FitnessGoals, string>>({} as any);
  useEffect(() => {
    if (visible) setG(Object.fromEntries(Object.entries(goals).map(([k, v]) => [k, String(v)])) as any);
  }, [visible, goals]);
  const field = (k: keyof FitnessGoals, label: string, pad: 'number-pad' | 'decimal-pad' = 'number-pad') => (
    <View style={{ flex: 1 }}>
      <Field label={label} keyboardType={pad} value={g[k] ?? ''} onChangeText={(v) => setG((p) => ({ ...p, [k]: v }))} />
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="Fitness Goals">
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {field('steps', 'Steps a day')}
        {field('activeKcal', 'Move (kcal)')}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {field('activeMin', 'Exercise (min)')}
        {field('sleepHours', 'Sleep (hours)', 'decimal-pad')}
      </View>
      {field('workoutsPerWeek', 'Workouts per week')}
      <Text style={[font.footnote, { color: t.textTertiary, marginBottom: 10 }]}>Set your goal weight under Food → Goals & Profile.</Text>
      <Button
        title="Save Goals"
        onPress={() => {
          const num = (k: keyof FitnessGoals) => {
            const v = parseFloat(String(g[k]).replace(',', '.'));
            return v > 0 ? v : goals[k];
          };
          onSave({ steps: num('steps'), activeKcal: num('activeKcal'), activeMin: num('activeMin'), sleepHours: num('sleepHours'), workoutsPerWeek: num('workoutsPerWeek') });
          haptic('success');
          onClose();
        }}
      />
    </Sheet>
  );
}

