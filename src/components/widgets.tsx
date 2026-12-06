import React, { useState } from 'react';
import { Keyboard, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import Compass from './Compass';
import { Chip, haptic, Hatch, PopCheck, Tap, Wobble } from './ui';
import { useAuth } from '../lib/auth';
import { useDoc } from '../lib/data';
import { fromKey, todayKey } from '../lib/dates';
import { appendThought, emptyDiary, plainText } from '../lib/diary';
import { WidgetSize, WidgetType } from '../lib/dashboard';
import { dayTotals, useFoodDay } from '../lib/food';
import { r0, sum } from '../lib/foods';
import { useCompass } from '../lib/heading';
import { angleDiff, clockCountdown, FIVE, nextPrayer, qiblaBearing, timesFor, useLocation, useNow } from '../lib/prayer';
import { useTodoDay, useTodoStats } from '../lib/todo';
import { DiaryDay, Meal, MEALS, Task } from '../lib/types';
import { font, fonts, ringColors, useTheme } from '../theme';
import { fitColors, LineChart, LiquidBar, StageBar } from './fitness';
import { dayTotals as fitTotals, fitnessGoals, fmtDuration, stressLevel, useFitnessDay } from '../lib/fitness';
import { useRing } from '../lib/ring/ring';

/*
 * Pebble widgets. Every widget comes in up to four shapes:
 *   small  — a round bubble showing one number
 *   strip  — a full-width pill
 *   wide   — a full-width slab
 *   large  — a tall slab
 */

export type WidgetProps = { size: WidgetSize; w: number; h: number; active: boolean };

const ARABIC: Record<string, string> = { Fajr: 'الفجر', Sunrise: 'الشروق', Zuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء' };
const slab = { flex: 1, paddingHorizontal: 18, paddingVertical: 16 } as const;
const pill = { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 14 } as const;

/* ------------------------------------------------------------ building blocks */

/** A round bubble: one big chunky number and a small label. */
function Bubble({ value, label, color, labelColor, over }: { value: string; label: string; color: string; labelColor?: string; over?: boolean }) {
  const t = useTheme();
  const body = (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
      <Text style={[font.num, { fontFamily: fonts.display, fontSize: 29, letterSpacing: -1, color: over ? t.danger : color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={[font.caption, { fontSize: 11, color: labelColor ?? t.textSecondary, marginTop: 1 }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
  return over ? <Wobble style={{ flex: 1 }}>{body}</Wobble> : body;
}

function SlabTitle({ title, right }: { title: string; right?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
      <Text style={[font.title, { color: t.text, flex: 1, fontSize: 22 }]} numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}

const k = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/* ------------------------------------------------------------ Today */

function TodayWidget() {
  const t = useTheme();
  const d = fromKey(todayKey());
  return <Bubble value={String(d.getDate())} label={d.toLocaleDateString('en-GB', { weekday: 'long' })} color={t.tint} />;
}

/* ------------------------------------------------------------ To-do */

function dueTone(task: Task, now: Date): 'amber' | 'grey' | 'over' {
  if (!task.due || task.done) return 'grey';
  const [hh, mm] = task.due.split(':').map(Number);
  const due = new Date(now);
  due.setHours(hh, mm, 0, 0);
  const mins = (due.getTime() - now.getTime()) / 60000;
  return mins < 0 ? 'over' : mins < 180 ? 'amber' : 'grey';
}

function TodoWidget({ size }: WidgetProps) {
  const t = useTheme();
  const now = useNow(60000);
  const today = todayKey();
  const { profile } = useAuth();
  const { data, update } = useTodoDay(today, profile?.settings.rollover ?? true);
  const tasks = data?.tasks ?? [];
  const doneN = tasks.filter((x) => x.done).length;

  if (size === 'small') return <Bubble value={tasks.length ? `${doneN}/${tasks.length}` : '0'} label={tasks.length ? 'done today' : 'no tasks'} color={t.tint} />;

  const ordered = [...tasks.filter((x) => x.done), ...tasks.filter((x) => !x.done).sort((a, b) => (a.due ?? '99:99').localeCompare(b.due ?? '99:99'))];
  // show the most recently finished task, then what's next
  const lastDone = ordered.filter((x) => x.done).slice(-1);
  const upcoming = ordered.filter((x) => !x.done);
  const max = size === 'large' ? 6 : 3;
  const shown = [...lastDone, ...upcoming].slice(0, max);
  const toggle = (id: string) => update((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) }));

  return (
    <View style={slab}>
      <SlabTitle title="Today" right={<Chip text={`${doneN} of ${tasks.length}`} />} />
      {shown.length ? (
        shown.map((task) => (
          <View key={task.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5, gap: 12 }}>
            <PopCheck done={task.done} onToggle={() => toggle(task.id)} size={22} color={t.tint} />
            <Text
              style={[font.callout, { flex: 1, fontFamily: task.done ? fonts.medium : fonts.semibold, color: task.done ? t.textSecondary : t.text, textDecorationLine: task.done ? 'line-through' : 'none' }]}
              numberOfLines={1}
            >
              {task.title}
            </Text>
            {task.due && !task.done ? <Chip text={task.due} tone={dueTone(task, now)} mono /> : null}
          </View>
        ))
      ) : (
        <Text style={[font.subhead, { color: t.textSecondary }]}>Nothing planned yet — tap to add a task.</Text>
      )}
    </View>
  );
}

function AverageWidget() {
  const stats = useTodoStats();
  return <Bubble value={stats.daysUsed ? `${Math.round(stats.average * 100)}%` : '—'} label="avg done" color={ringColors.average} />;
}

/* ------------------------------------------------------------ Food */

function useMacros() {
  const { profile } = useAuth();
  const food = useFoodDay(todayKey()).data;
  const { total, goal, remaining } = dayTotals(food, profile);
  const g = profile?.goals;
  const macros: [string, string, number, number][] = [
    ['P', 'Protein', total.protein, g?.protein ?? 130],
    ['C', 'Carbs', total.carbs, g?.carbs ?? 220],
    ['F', 'Fat', total.fat, g?.fat ?? 65],
  ];
  return { total, goal, remaining, macros };
}

function MacroChips({ long }: { long?: boolean }) {
  const { macros } = useMacros();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {macros.map(([short, name, v, g]) =>
        v > g ? (
          <Chip key={short} text={`${long ? name : name} +${r0(v - g)} g`} tone="over" />
        ) : (
          <Chip key={short} text={`${long ? name : short} ${r0(v)}/${r0(g)}`} tone="marigold" />
        ),
      )}
    </View>
  );
}

function CaloriesWidget({ size }: WidgetProps) {
  const t = useTheme();
  const { total, goal, remaining } = useMacros();
  const over = remaining < 0;
  if (size === 'small') return <Bubble value={k(r0(Math.abs(remaining)))} label={over ? 'kcal over' : 'kcal left'} color={t.nutritionInk} over={over} />;
  const ratio = goal ? Math.min(1, total.kcal / goal) : 0;
  return (
    <View style={[slab, { justifyContent: 'center' }]}>
      <SlabTitle
        title="Food"
        right={
          <Text style={[font.subhead, { color: t.textSecondary }]}>
            <Text style={{ fontFamily: fonts.display, fontSize: 20, color: over ? t.danger : t.text }}>{r0(total.kcal).toLocaleString('en-GB')}</Text> / {r0(goal).toLocaleString('en-GB')} kcal
          </Text>
        }
      />
      {over ? (
        <Wobble>
          <View style={{ height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: t.danger }}>
            <HatchBar />
          </View>
        </Wobble>
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: Math.max(0.02, ratio), height: 14, borderRadius: 7, backgroundColor: t.nutrition }} />
          <View style={{ flex: Math.max(0.02, 1 - ratio), height: 14, borderRadius: 7, backgroundColor: t.nutritionSoft }} />
        </View>
      )}
      <View style={{ marginTop: 14 }}>
        <MacroChips />
      </View>
    </View>
  );
}

function HatchBar() {
  return <Hatch radius={7} />;
}

function MacrosWidget() {
  const t = useTheme();
  return (
    <View style={pill}>
      <Text style={[font.title, { color: t.text, fontSize: 20, marginRight: 14 }]}>Macros</Text>
      <View style={{ flex: 1 }}>
        <MacroChips />
      </View>
    </View>
  );
}

function MealsWidget({ size }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const food = useFoodDay(todayKey()).data;
  const goal = profile?.goals.calories ?? 2000;
  const chips = MEALS.map((m: Meal) => {
    const kcal = sum(food?.entries ?? [], m).kcal;
    const mg = ((profile?.goals.mealSplit[m] ?? 25) / 100) * goal;
    const name = m[0].toUpperCase() + m.slice(1);
    return { m, name, kcal, mg };
  });
  if (size === 'strip')
    return (
      <View style={[pill, { gap: 6, paddingLeft: 18 }]}>
        {chips.map((c) => (
          <View key={c.m} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[font.num, { fontFamily: fonts.display, fontSize: 20, color: c.kcal > c.mg ? t.danger : t.text }]}>{r0(c.kcal)}</Text>
            <Text style={[font.caption, { fontSize: 11, color: t.textSecondary }]}>{c.name}</Text>
          </View>
        ))}
      </View>
    );
  return (
    <View style={slab}>
      <SlabTitle title="Meals" />
      <View style={{ gap: 10 }}>
        {chips.map((c) => (
          <View key={c.m} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[font.subhead, { width: 76, color: t.text, fontFamily: fonts.semibold }]}>{c.name}</Text>
            <View style={{ flex: 1 }}>
              <LiquidBar value={c.kcal} goal={c.mg} color={c.kcal > c.mg ? t.danger : t.nutrition} height={12} />
            </View>
            <Text style={[font.num, { fontSize: 12, color: t.textSecondary, width: 40, textAlign: 'right' }]}>{r0(c.kcal)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function WaterWidget({ size }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const today = todayKey();
  const { data, update } = useFoodDay(today);
  const water = data?.waterMl ?? 0;
  const goal = profile?.goals.waterMl ?? 2000;
  const add = (ml: number) => {
    haptic('light');
    update((d) => ({ ...d, date: today, waterMl: Math.max(0, (d.waterMl || 0) + ml) }));
  };
  if (size === 'small') return <Bubble value={`${(water / 1000).toFixed(1)}L`} label={`of ${(goal / 1000).toFixed(1)}L water`} color={ringColors.water} />;
  const btn = (ml: number) => (
    <Tap onPress={() => add(ml)} haptics={false} scaleTo={0.8} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: ml > 0 ? ringColors.water : t.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={ml > 0 ? 'add' : 'remove'} size={24} color={ml > 0 ? '#fff' : t.text} />
    </Tap>
  );
  return (
    <View style={[pill, { gap: 10 }]}>
      <View style={{ flex: 1 }}>
        <Text style={[font.footnote, { color: t.textSecondary, fontFamily: fonts.semibold }]}>Water</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 24, color: t.text }}>
          {(water / 1000).toFixed(1)}L <Text style={[font.subhead, { color: t.textSecondary }]}>of {(goal / 1000).toFixed(1)}L</Text>
        </Text>
      </View>
      {btn(-250)}
      {btn(250)}
    </View>
  );
}

/* ------------------------------------------------------------ Prayer & Qibla */

function PrayerWidget({ size }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const { coords } = useLocation();
  const now = useNow(1000);
  const method = profile?.settings.method ?? 'MoonsightingCommittee';
  const madhab = profile?.settings.madhab ?? 'hanafi';
  if (!coords)
    return (
      <View style={pill}>
        <Text style={[font.headline, { color: '#fff', flex: 1 }]}>Allow location to see prayer times</Text>
      </View>
    );
  const next = nextPrayer(now, coords, method, madhab);
  const left = next.time.getTime() - now.getTime();
  const countdownChip = (
    <View style={{ backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 }}>
      <Text style={[font.num, { color: t.dark ? '#16302B' : t.prayerDeep, fontSize: 18 }]}>{clockCountdown(left)}</Text>
    </View>
  );
  const name = (
    <View style={{ flex: 1 }}>
      <Text style={[font.footnote, { color: 'rgba(255,255,255,0.9)', fontFamily: fonts.semibold }]}>Next prayer</Text>
      <Text style={{ color: '#fff', fontFamily: fonts.display, fontSize: 25, letterSpacing: -0.5 }} numberOfLines={1}>
        {next.name} <Text style={{ fontFamily: fonts.arabic, fontSize: 19 }}>{ARABIC[next.name]}</Text>
      </Text>
    </View>
  );
  if (size === 'strip')
    return (
      <View style={pill}>
        {name}
        {countdownChip}
      </View>
    );
  const day = new Date(now);
  day.setHours(12);
  const times = timesFor(day, coords, method, madhab);
  return (
    <View style={[slab, { justifyContent: 'space-between' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {name}
        {countdownChip}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {FIVE.map((n) => {
          const isNext = n === next.name && next.time.toDateString() === now.toDateString();
          return (
            <View key={n} style={{ alignItems: 'center', gap: 3 }}>
              <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: isNext ? '#fff' : 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[font.num, { fontSize: 13, color: isNext ? t.prayerDeep : '#fff' }]}>{times[n].toTimeString().slice(0, 5)}</Text>
              </View>
              <Text style={[font.caption, { fontSize: 11, color: '#fff' }]}>{n}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function QiblaWidget({ size, w, h, active }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const { coords } = useLocation();
  const tol = profile?.settings.qiblaTolerance ?? 4;
  const qibla = coords ? qiblaBearing(coords) : 118;
  const { rotation, heading, facing } = useCompass(active, qibla, tol);
  const diff = heading == null ? 0 : angleDiff(qibla, heading);
  if (size === 'small')
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Compass rotation={rotation} facing={facing} ready={heading != null} qibla={qibla} tolerance={tol} size={Math.min(w, h) - 8} compact />
      </View>
    );
  const c = h - 28;
  return (
    <View style={[slab, { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14 }]}>
      <Compass rotation={rotation} facing={facing} ready={heading != null} qibla={qibla} tolerance={tol} size={c} compact />
      <View style={{ flex: 1 }}>
        <Text style={[font.title, { color: facing ? t.prayerDeep : t.text, fontSize: 21 }]}>
          {facing ? 'Facing the Qibla' : heading == null ? 'Qibla' : `Turn ${diff > 0 ? 'right' : 'left'} ${Math.abs(Math.round(diff))}°`}
        </Text>
        <Text style={[font.subhead, { color: t.textSecondary, marginTop: 2 }]}>
          Let the bubble settle on the Kaaba · <Text style={[font.num, { color: t.prayerDeep }]}>{Math.round(qibla)}°</Text>
        </Text>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------ Diary */

function DiaryWidget({ size }: WidgetProps) {
  const t = useTheme();
  const today = todayKey();
  const diary = useDoc<DiaryDay>('diary', today, () => emptyDiary(today)).data;
  const text = (diary?.pages ?? []).map((p) => plainText(p.html)).filter(Boolean).join('\n');
  const words = text.split(/\s+/).filter(Boolean).length;
  const [thought, setThought] = useState('');
  const [saved, setSaved] = useState(false);

  const save = async () => {
    const v = thought.trim();
    if (!v) return;
    Keyboard.dismiss();
    await appendThought(today, v);
    haptic('success');
    setThought('');
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  const input = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: size === 'strip' ? 1 : undefined }}>
      <TextInput
        value={thought}
        onChangeText={setThought}
        placeholder={saved ? 'Added to today’s diary ✓' : 'What’s on your mind?'}
        placeholderTextColor={saved ? t.prayerDeep : t.textTertiary}
        onSubmitEditing={save}
        style={[font.callout, { flex: 1, color: t.text, backgroundColor: t.cardAlt, borderRadius: 999, paddingHorizontal: 18, height: 48 }]}
      />
      <Tap onPress={save} scaleTo={0.85} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: thought.trim() ? t.tint : t.cardAlt, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="arrow-up" size={22} color={thought.trim() ? '#fff' : t.textTertiary} />
      </Tap>
    </View>
  );
  if (size === 'strip') return <View style={[pill, { paddingLeft: 14 }]}>{input}</View>;
  return (
    <View style={slab}>
      <SlabTitle title="Diary" right={<Chip text={words ? `${words} words today` : 'Nothing yet'} tone="grey" />} />
      {text ? (
        <Animated.Text entering={FadeIn} style={[font.subhead, { color: t.textSecondary, marginBottom: 8, flex: 1 }]} numberOfLines={2}>
          {text}
        </Animated.Text>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {input}
    </View>
  );
}

/* ------------------------------------------------------------ Fitness */

function ActivityWidget({ size }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const goals = fitnessGoals(profile);
  const day = useFitnessDay(todayKey()).data;
  const live = useRing().liveSteps ?? 0;
  const tot = fitTotals(day);
  const steps = Math.max(tot.steps, live);
  if (size === 'small') return <Bubble value={k(steps)} label="steps" color="#0B2E4A" labelColor="#0B2E4A" />;
  const row = (label: string, v: number, g: number, color: string, unit: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[font.subhead, { width: 70, color: t.text, fontFamily: fonts.bold }]}>{label}</Text>
      <View style={{ flex: 1 }}>
        <LiquidBar value={v} goal={g} color={color} height={20} />
      </View>
      <Text style={[font.num, { fontSize: 12, color: t.textSecondary, width: 70, textAlign: 'right' }]}>
        {unit === 'k' ? `${k(v)}/${k(g)}` : `${v}/${g}`}
      </Text>
    </View>
  );
  return (
    <View style={[slab, { justifyContent: 'center', gap: 12 }]}>
      {row('Move', tot.activeKcal, goals.activeKcal, fitColors.move, '')}
      {row('Exercise', tot.activeMin, goals.activeMin, fitColors.exercise, '')}
      {row('Steps', steps, goals.steps, fitColors.steps, 'k')}
    </View>
  );
}

function HeartWidget({ size }: WidgetProps) {
  const t = useTheme();
  const day = useFitnessDay(todayKey()).data;
  const latest = day?.spot?.hr?.value ?? [...(day?.hr ?? [])].reverse().find((v) => v > 0);
  if (size === 'small') return <Bubble value={latest ? String(latest) : '—'} label="bpm" color="#C2410C" />;
  return (
    <View style={slab}>
      <SlabTitle
        title="Heart"
        right={
          <Text style={{ fontFamily: fonts.display, fontSize: 26, color: '#C2410C' }}>
            {latest ?? '—'} <Text style={[font.caption, { color: t.textSecondary }]}>bpm</Text>
          </Text>
        }
      />
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {day?.hr?.some((v) => v > 0) ? (
          <LineChart values={day.hr} color={fitColors.heart} height={64} />
        ) : (
          <Text style={[font.footnote, { color: t.textTertiary }]}>Heart rate appears after your ring syncs.</Text>
        )}
      </View>
    </View>
  );
}

function SleepWidget({ size }: WidgetProps) {
  const t = useTheme();
  const s = useFitnessDay(todayKey()).data?.sleep;
  const dur = s ? fmtDuration(s.total).replace(/\s/g, '').replace('m', '') : '—';
  if (size === 'small') return <Bubble value={dur} label="sleep" color={t.tint} />;
  return (
    <View style={slab}>
      <SlabTitle title="Sleep" right={<Text style={{ fontFamily: fonts.display, fontSize: 26, color: t.tint }}>{s ? fmtDuration(s.total) : '—'}</Text>} />
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {s ? <StageBar stages={s.stages} height={22} /> : <Text style={[font.footnote, { color: t.textTertiary }]}>Wear your ring to bed to track sleep.</Text>}
      </View>
    </View>
  );
}

function StressWidget({ size }: WidgetProps) {
  const t = useTheme();
  const day = useFitnessDay(todayKey()).data;
  const values = day?.stress ?? [];
  const latest = day?.spot?.stress?.value ?? [...values].reverse().find((v) => v > 0) ?? day?.stressAvg;
  const level = stressLevel(latest);
  if (size === 'small') return <Bubble value={latest ? String(latest) : '—'} label={level ? level.label.toLowerCase() : 'stress'} color={level?.color ?? fitColors.stress} />;
  return (
    <View style={slab}>
      <SlabTitle title="Stress" right={<Chip text={level ? `${latest} · ${level.label}` : 'Sync your ring'} tone="green" />} />
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
        {values.some((v) => v > 0)
          ? values.map((v, i) => <View key={i} style={{ flex: 1, height: `${Math.max(6, v)}%`, borderRadius: 99, backgroundColor: v ? stressLevel(v)!.color : t.track }} />)
          : null}
      </View>
    </View>
  );
}

export const WIDGETS: Record<WidgetType, React.ComponentType<WidgetProps>> = {
  today: TodayWidget,
  todo: TodoWidget,
  average: AverageWidget,
  calories: CaloriesWidget,
  macros: MacrosWidget,
  meals: MealsWidget,
  water: WaterWidget,
  prayer: PrayerWidget,
  qibla: QiblaWidget,
  diary: DiaryWidget,
  activity: ActivityWidget,
  heart: HeartWidget,
  sleep: SleepWidget,
  stress: StressWidget,
};
