import React, { useState } from 'react';
import { Keyboard, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import Compass from './Compass';
import Ring from './Ring';
import { haptic, Tap } from './ui';
import { useAuth } from '../lib/auth';
import { useDoc } from '../lib/data';
import { fromKey, monthName, todayKey } from '../lib/dates';
import { appendThought, emptyDiary, plainText } from '../lib/diary';
import { WidgetSize, WidgetType, WIDGET_INFO } from '../lib/dashboard';
import { dayTotals, useFoodDay } from '../lib/food';
import { r0, sum } from '../lib/foods';
import { useCompass } from '../lib/heading';
import { angleDiff, countdown, FIVE, nextPrayer, qiblaBearing, shortCountdown, timesFor, useLocation, useNow } from '../lib/prayer';
import { completion, useTodoDay, useTodoStats } from '../lib/todo';
import { DiaryDay, Meal, MEALS } from '../lib/types';
import { font, ringColors, useTheme } from '../theme';
import { ActivityRings, fitColors, LineChart, StageBar } from './fitness';
import { dayTotals as fitTotals, fitnessGoals, fmtDuration, sleepScore, stressLevel, useFitnessDay } from '../lib/fitness';
import { useRing } from '../lib/ring/ring';

export type WidgetProps = { size: WidgetSize; w: number; h: number; active: boolean };

const PAD = 14;

function Header({ type, dark, right }: { type: WidgetType; dark?: boolean; right?: React.ReactNode }) {
  const info = WIDGET_INFO[type];
  const color = dark ? 'rgba(255,255,255,0.72)' : info.color;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
      <Ionicons name={info.icon as any} size={14} color={color} />
      <Text style={[font.caption, { color, fontWeight: '700', marginLeft: 5, textTransform: 'uppercase', letterSpacing: 0.3, flex: 1 }]} numberOfLines={1}>
        {info.name}
      </Text>
      {right}
    </View>
  );
}

const fill = { flex: 1, padding: PAD } as const;

/* ------------------------------------------------------------ Today */

function TodayWidget() {
  const t = useTheme();
  const today = todayKey();
  const { profile } = useAuth();
  const todo = useTodoDay(today, profile?.settings.rollover ?? true).data;
  const left = (todo?.tasks ?? []).filter((x) => !x.done).length;
  const d = fromKey(today);
  return (
    <View style={fill}>
      <Text style={[font.caption, { color: '#FF3B30', fontWeight: '700', textTransform: 'uppercase' }]}>
        {d.toLocaleDateString('en-GB', { weekday: 'long' })}
      </Text>
      <Text style={{ color: t.text, fontSize: 52, fontWeight: '300', letterSpacing: -1.5, marginTop: -2 }}>{d.getDate()}</Text>
      <Text style={[font.subhead, { color: t.textSecondary, marginTop: -4 }]}>{monthName(d.getMonth())}</Text>
      <View style={{ flex: 1 }} />
      <Text style={[font.footnote, { color: t.text, fontWeight: '600' }]}>{left ? `${left} task${left === 1 ? '' : 's'} left` : 'All clear ✓'}</Text>
    </View>
  );
}

/* ------------------------------------------------------------ To-do */

function TodoWidget({ size, w, h }: WidgetProps) {
  const t = useTheme();
  const today = todayKey();
  const { profile } = useAuth();
  const { data, update } = useTodoDay(today, profile?.settings.rollover ?? true);
  const tasks = data?.tasks ?? [];
  const pct = completion(data);
  const doneN = tasks.filter((x) => x.done).length;
  const upcoming = tasks.filter((x) => !x.done).sort((a, b) => (a.due ?? '99:99').localeCompare(b.due ?? '99:99'));

  if (size === 'small') {
    const ring = Math.min(w, h) - 74;
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <Header type="todo" />
        <Ring value={pct ?? 0} goal={1} color={ringColors.todo} size={ring} stroke={ring * 0.11} overIsBad={false} label={pct == null ? '—' : undefined} />
        <Text style={[font.footnote, { color: t.textSecondary, marginTop: 6 }]}>{tasks.length ? `${doneN} of ${tasks.length} done` : 'No tasks yet'}</Text>
      </View>
    );
  }
  const ring = size === 'wide' ? h - 2 * PAD - 26 : 110;
  const max = size === 'wide' ? 3 : Math.floor((h - 190) / 34);
  return (
    <View style={fill}>
      <Header type="todo" />
      <View style={{ flexDirection: size === 'wide' ? 'row' : 'column', flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: size === 'wide' ? 14 : 0, marginBottom: size === 'large' ? 10 : 0 }}>
          <Ring value={pct ?? 0} goal={1} color={ringColors.todo} size={ring} stroke={ring * 0.11} overIsBad={false} label={pct == null ? '—' : undefined} />
          {size === 'large' ? (
            <View style={{ marginLeft: 16 }}>
              <Text style={[font.title, { color: t.text }]}>
                {doneN}/{tasks.length}
              </Text>
              <Text style={[font.footnote, { color: t.textSecondary }]}>tasks done today</Text>
            </View>
          ) : null}
        </View>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          {upcoming.length ? (
            upcoming.slice(0, Math.max(1, max)).map((task) => (
              <View key={task.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: size === 'large' ? 6 : 3 }}>
                <Tap
                  onPress={() => {
                    haptic('success');
                    update((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === task.id ? { ...x, done: true } : x)) }));
                  }}
                  scaleTo={0.7}
                  haptics={false}
                  hitSlop={8}
                >
                  <Ionicons name="ellipse-outline" size={size === 'large' ? 22 : 17} color={t.textTertiary} />
                </Tap>
                <Text style={[size === 'large' ? font.callout : font.footnote, { color: t.text, flex: 1, marginLeft: 8 }]} numberOfLines={1}>
                  {task.title}
                </Text>
                {task.due ? <Text style={[font.caption, { color: t.textSecondary, marginLeft: 6 }]}>{task.due}</Text> : null}
              </View>
            ))
          ) : (
            <Text style={[font.subhead, { color: t.textSecondary }]}>{tasks.length ? 'Everything’s done 🎉' : 'Nothing planned today'}</Text>
          )}
          {upcoming.length > max && max > 0 ? <Text style={[font.caption, { color: t.textTertiary, marginTop: 2 }]}>+{upcoming.length - max} more</Text> : null}
        </View>
      </View>
    </View>
  );
}

function AverageWidget({ w, h }: WidgetProps) {
  const t = useTheme();
  const stats = useTodoStats();
  const ring = Math.min(w, h) - 74;
  return (
    <View style={[fill, { alignItems: 'center' }]}>
      <Header type="average" />
      <Ring value={stats.average} goal={1} color={ringColors.average} size={ring} stroke={ring * 0.11} overIsBad={false} label={stats.daysUsed ? undefined : '—'} />
      <Text style={[font.footnote, { color: t.textSecondary, marginTop: 6 }]}>
        {stats.daysUsed} day{stats.daysUsed === 1 ? '' : 's'} · {stats.perfectDays} perfect
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------ Food */

function CaloriesWidget({ size, w, h }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const food = useFoodDay(todayKey()).data;
  const { total, goal, remaining } = dayTotals(food, profile);
  const g = profile?.goals;
  const ring = size === 'small' ? Math.min(w, h) - 74 : size === 'wide' ? h - 2 * PAD - 26 : 130;
  const main = (
    <Ring value={total.kcal} goal={goal} color={ringColors.calories} size={ring} stroke={ring * 0.11} label={`${r0(Math.abs(remaining))}`} sublabel={remaining < 0 ? 'over' : 'left'} />
  );
  if (size === 'small')
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <Header type="calories" />
        {main}
        <Text style={[font.footnote, { color: t.textSecondary, marginTop: 6 }]}>
          {r0(total.kcal)} / {r0(goal)} kcal
        </Text>
      </View>
    );
  const stat = (label: string, v: number, red?: boolean) => (
    <View style={{ flexDirection: 'row', paddingVertical: 3 }}>
      <Text style={[font.subhead, { color: t.textSecondary, flex: 1 }]}>{label}</Text>
      <Text style={[font.headline, { color: red ? ringColors.over : t.text, fontVariant: ['tabular-nums'] }]}>{r0(v)}</Text>
    </View>
  );
  return (
    <View style={fill}>
      <Header type="calories" />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {main}
        <View style={{ flex: 1, marginLeft: 18 }}>
          {stat('Goal', goal)}
          {stat('Food', total.kcal, total.kcal > goal)}
          {stat(remaining < 0 ? 'Over' : 'Left', Math.abs(remaining), remaining < 0)}
        </View>
      </View>
      {size === 'large' ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', flex: 1, alignItems: 'center' }}>
          {[
            ['Protein', total.protein, g?.protein ?? 130, ringColors.protein],
            ['Carbs', total.carbs, g?.carbs ?? 220, ringColors.carbs],
            ['Fat', total.fat, g?.fat ?? 65, ringColors.fat],
          ].map(([label, v, goalV, color]) => (
            <View key={label as string} style={{ alignItems: 'center' }}>
              <Ring value={v as number} goal={goalV as number} color={color as string} size={76} stroke={8} label={`${r0(v as number)}g`} labelSize={15} />
              <Text style={[font.caption, { color: t.textSecondary, marginTop: 5 }]}>{label as string}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function MacrosWidget({ h }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const food = useFoodDay(todayKey()).data;
  const total = sum(food?.entries ?? []);
  const g = profile?.goals;
  const ring = Math.min(86, h - 2 * PAD - 44);
  return (
    <View style={fill}>
      <Header type="macros" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', flex: 1, alignItems: 'center' }}>
        {[
          ['Protein', total.protein, g?.protein ?? 130, ringColors.protein],
          ['Carbs', total.carbs, g?.carbs ?? 220, ringColors.carbs],
          ['Fat', total.fat, g?.fat ?? 65, ringColors.fat],
        ].map(([label, v, goalV, color]) => (
          <View key={label as string} style={{ alignItems: 'center' }}>
            <Ring value={v as number} goal={goalV as number} color={color as string} size={ring} stroke={ring * 0.11} label={`${r0(v as number)}g`} labelSize={ring * 0.2} />
            <Text style={[font.caption, { color: t.textSecondary, marginTop: 5 }]}>{label as string}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function MealsWidget({ h }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const food = useFoodDay(todayKey()).data;
  const goal = profile?.goals.calories ?? 2000;
  const ring = Math.min(72, h - 2 * PAD - 44);
  return (
    <View style={fill}>
      <Header type="meals" />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flex: 1, alignItems: 'center' }}>
        {MEALS.map((m: Meal) => {
          const kcal = sum(food?.entries ?? [], m).kcal;
          const mg = ((profile?.goals.mealSplit[m] ?? 25) / 100) * goal;
          return (
            <View key={m} style={{ alignItems: 'center' }}>
              <Ring value={kcal} goal={mg} color={ringColors[m]} size={ring} stroke={ring * 0.1} label={`${r0(kcal)}`} labelSize={ring * 0.2} />
              <Text style={[font.caption, { color: t.textSecondary, marginTop: 5 }]}>{m[0].toUpperCase() + m.slice(1)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function WaterWidget({ size, w, h }: WidgetProps) {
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
  const btn = (ml: number) => (
    <Tap
      onPress={() => add(ml)}
      haptics={false}
      scaleTo={0.82}
      style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: ml > 0 ? ringColors.water : t.cardAlt, alignItems: 'center', justifyContent: 'center' }}
    >
      <Ionicons name={ml > 0 ? 'add' : 'remove'} size={20} color={ml > 0 ? '#fff' : t.text} />
    </Tap>
  );
  if (size === 'small') {
    const ring = Math.min(w, h) - 80;
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <Header type="water" />
        <Ring value={water} goal={goal} color={ringColors.water} size={ring} stroke={ring * 0.11} overIsBad={false} label={`${(water / 1000).toFixed(1)}L`} />
        <View style={{ position: 'absolute', right: 10, bottom: 10 }}>{btn(250)}</View>
        <Text style={[font.footnote, { color: t.textSecondary, marginTop: 6, alignSelf: 'flex-start' }]}>{Math.round(water / 250)} glasses</Text>
      </View>
    );
  }
  const ring = h - 2 * PAD - 26;
  return (
    <View style={fill}>
      <Header type="water" />
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
        <Ring value={water} goal={goal} color={ringColors.water} size={ring} stroke={ring * 0.11} overIsBad={false} label={`${(water / 1000).toFixed(1)}L`} sublabel={`of ${(goal / 1000).toFixed(1)}L`} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={[font.title, { color: t.text }]}>{Math.round(water / 250)} glasses</Text>
          <Text style={[font.footnote, { color: t.textSecondary }]}>{Math.max(0, Math.ceil((goal - water) / 250))} more to reach your goal</Text>
        </View>
        <View style={{ gap: 8 }}>
          {btn(250)}
          {btn(-250)}
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------ Prayer & Qibla */

function PrayerWidget({ size }: WidgetProps) {
  const { profile } = useAuth();
  const { coords } = useLocation();
  const now = useNow(20000);
  const method = profile?.settings.method ?? 'MoonsightingCommittee';
  const madhab = profile?.settings.madhab ?? 'hanafi';
  const white = '#fff';
  const dim = 'rgba(255,255,255,0.62)';
  if (!coords)
    return (
      <View style={fill}>
        <Header type="prayer" dark />
        <Text style={[font.subhead, { color: white }]}>Allow location to see prayer times</Text>
      </View>
    );
  const next = nextPrayer(now, coords, method, madhab);
  const left = next.time.getTime() - now.getTime();
  const time = next.time.toTimeString().slice(0, 5);
  const city = coords.city ? <Text style={[font.caption, { color: dim }]}>{coords.city}</Text> : null;

  if (size === 'small')
    return (
      <View style={fill}>
        <Header type="prayer" dark />
        <Text style={{ color: white, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 }}>{next.name}</Text>
        <Text style={{ color: white, fontSize: 20, fontWeight: '300' }}>{time}</Text>
        <View style={{ flex: 1 }} />
        <Text style={[font.subhead, { color: white, fontWeight: '600' }]}>in {shortCountdown(left)}</Text>
        {city}
      </View>
    );

  const day = new Date(now);
  day.setHours(12);
  const times = timesFor(day, coords, method, madhab);
  return (
    <View style={fill}>
      <Header type="prayer" dark right={city} />
      <Text style={{ color: white, fontSize: size === 'large' ? 26 : 22, fontWeight: '700', letterSpacing: -0.3 }} numberOfLines={2} adjustsFontSizeToFit>
        {countdown(left)} until {next.name}
      </Text>
      <Text style={[font.subhead, { color: dim, marginTop: 2 }]}>
        {next.name} at {time}
      </Text>
      {size === 'large' ? (
        <View style={{ flex: 1, justifyContent: 'flex-end', marginTop: 10 }}>
          {FIVE.map((n) => {
            const isNext = n === next.name && next.time.toDateString() === now.toDateString();
            return (
              <View
                key={n}
                style={{
                  flexDirection: 'row',
                  paddingVertical: 7,
                  paddingHorizontal: 10,
                  borderRadius: 10,
                  backgroundColor: isNext ? 'rgba(255,255,255,0.14)' : 'transparent',
                }}
              >
                <Text style={[font.callout, { color: isNext ? white : dim, flex: 1, fontWeight: isNext ? '700' : '500' }]}>{n}</Text>
                <Text style={[font.callout, { color: isNext ? white : dim, fontWeight: isNext ? '700' : '500', fontVariant: ['tabular-nums'] }]}>
                  {times[n].toTimeString().slice(0, 5)}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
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
  const hint = heading == null ? `${Math.round(qibla)}° from north` : facing ? 'Facing the Qibla' : `Turn ${diff > 0 ? 'right' : 'left'} ${Math.abs(Math.round(diff))}°`;
  const color = facing ? t.success : t.textSecondary;

  if (size === 'small') {
    const c = Math.min(w, h) - 66;
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <Header type="qibla" />
        <Compass rotation={rotation} facing={facing} ready={heading != null} qibla={qibla} tolerance={tol} size={c} compact />
        <Text style={[font.footnote, { color, marginTop: 6, fontWeight: facing ? '700' : '500' }]} numberOfLines={1}>
          {hint}
        </Text>
      </View>
    );
  }
  const c = size === 'wide' ? h - 2 * PAD - 26 : Math.min(w - 2 * PAD, h - 100);
  return (
    <View style={[fill, size === 'large' && { alignItems: 'center' }]}>
      <Header type="qibla" />
      <View style={{ flexDirection: size === 'wide' ? 'row' : 'column', alignItems: 'center', flex: 1 }}>
        <Compass rotation={rotation} facing={facing} ready={heading != null} qibla={qibla} tolerance={tol} size={c} compact={size === 'wide'} />
        <View style={{ marginLeft: size === 'wide' ? 18 : 0, marginTop: size === 'large' ? 10 : 0, alignItems: size === 'large' ? 'center' : 'flex-start', flex: size === 'wide' ? 1 : undefined }}>
          <Text style={[font.title, { color: facing ? t.success : t.text }]}>{facing ? 'Facing Qibla' : hint}</Text>
          <Text style={[font.footnote, { color: t.textSecondary }]}>
            Qibla {Math.round(qibla)}°{heading != null ? ` · you ${heading}°` : ''}
          </Text>
        </View>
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

  if (size === 'small')
    return (
      <View style={fill}>
        <Header type="diary" />
        <Ionicons name="create-outline" size={34} color="#FF9F0A" />
        <View style={{ flex: 1 }} />
        <Text style={[font.headline, { color: t.text }]}>{words ? `${words} words` : 'What’s on your mind?'}</Text>
        <Text style={[font.footnote, { color: t.textSecondary }]}>{words ? 'written today' : 'Tap to write'}</Text>
      </View>
    );

  return (
    <View style={fill}>
      <Header type="diary" />
      {size === 'large' && text ? (
        <Animated.Text entering={FadeIn} style={[font.subhead, { color: t.textSecondary, marginBottom: 8 }]} numberOfLines={5}>
          {text}
        </Animated.Text>
      ) : null}
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
        <TextInput
          value={thought}
          onChangeText={setThought}
          placeholder="What’s on your mind?"
          placeholderTextColor={t.textTertiary}
          multiline
          style={[font.callout, { flex: 1, alignSelf: 'stretch', color: t.text, backgroundColor: t.cardAlt, borderRadius: 14, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10, textAlignVertical: 'top' }]}
        />
        <Tap
          onPress={save}
          scaleTo={0.85}
          style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: thought.trim() ? t.tint : t.cardAlt, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-up" size={20} color={thought.trim() ? '#fff' : t.textTertiary} />
        </Tap>
      </View>
      {saved ? (
        <Animated.Text entering={FadeInDown} style={[font.caption, { color: t.success, marginTop: 6 }]}>
          Added to today’s diary ✓
        </Animated.Text>
      ) : (
        <Text style={[font.caption, { color: t.textTertiary, marginTop: 6 }]}>{words ? `${words} words written today` : 'Nothing written today yet'}</Text>
      )}
    </View>
  );
}

/* ------------------------------------------------------------ Fitness */

function ActivityWidget({ size, w, h }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const goals = fitnessGoals(profile);
  const day = useFitnessDay(todayKey()).data;
  const live = useRing().liveSteps ?? 0;
  const tot = fitTotals(day);
  const steps = Math.max(tot.steps, live);
  const vals = [
    { value: tot.activeKcal, goal: goals.activeKcal, color: fitColors.move },
    { value: tot.activeMin, goal: goals.activeMin, color: fitColors.exercise },
    { value: steps, goal: goals.steps, color: fitColors.steps },
  ];
  const row = (label: string, v: string, color: string) => (
    <Text style={[font.footnote, { color: t.textSecondary }]} numberOfLines={1}>
      <Text style={{ color, fontWeight: '700' }}>{v}</Text> {label}
    </Text>
  );
  if (size === 'small') {
    const s = Math.min(w, h) - 70;
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <Header type="activity" />
        <ActivityRings size={s} values={vals} />
        <Text style={[font.footnote, { color: t.textSecondary, marginTop: 6 }]}>{steps.toLocaleString('en-GB')} steps</Text>
      </View>
    );
  }
  const s = size === 'wide' ? h - 2 * PAD - 26 : Math.min(w - 2 * PAD, h - 150);
  return (
    <View style={fill}>
      <Header type="activity" />
      <View style={{ flexDirection: size === 'wide' ? 'row' : 'column', alignItems: 'center', flex: 1 }}>
        <ActivityRings size={s} values={vals} />
        <View style={{ marginLeft: size === 'wide' ? 18 : 0, marginTop: size === 'large' ? 14 : 0, gap: 4, flex: size === 'wide' ? 1 : undefined, alignSelf: size === 'large' ? 'stretch' : undefined }}>
          {row(`/ ${goals.activeKcal} kcal move`, String(tot.activeKcal), fitColors.move)}
          {row(`/ ${goals.activeMin} min exercise`, String(tot.activeMin), fitColors.exercise)}
          {row(`/ ${goals.steps.toLocaleString('en-GB')} steps`, steps.toLocaleString('en-GB'), fitColors.steps)}
          {size === 'large' ? <Text style={[font.footnote, { color: t.textTertiary }]}>{tot.distanceKm.toFixed(2)} km · {tot.workouts.length} workout{tot.workouts.length === 1 ? '' : 's'}</Text> : null}
        </View>
      </View>
    </View>
  );
}

function HeartWidget({ size }: WidgetProps) {
  const t = useTheme();
  const day = useFitnessDay(todayKey()).data;
  const latest = day?.spot?.hr?.value ?? [...(day?.hr ?? [])].reverse().find((v) => v > 0);
  const big = (v?: number, unit = 'bpm') => (
    <Text style={{ color: t.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 }}>
      {v ?? '—'}
      <Text style={[font.footnote, { color: t.textSecondary, fontWeight: '500' }]}> {unit}</Text>
    </Text>
  );
  if (size === 'small')
    return (
      <View style={fill}>
        <Header type="heart" />
        {big(latest)}
        <Text style={[font.footnote, { color: t.textSecondary }]}>latest</Text>
        <View style={{ flex: 1 }} />
        <Text style={[font.subhead, { color: fitColors.heart, fontWeight: '600' }]}>{day?.restingHr ? `${day.restingHr} resting` : 'Sync your ring'}</Text>
      </View>
    );
  return (
    <View style={fill}>
      <Header type="heart" />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>{big(latest)}</View>
        <Text style={[font.subhead, { color: fitColors.heart, fontWeight: '600' }]}>{day?.restingHr ? `${day.restingHr} resting` : ''}</Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {day?.hr?.some((v) => v > 0) ? <LineChart values={day.hr} color={fitColors.heart} height={56} /> : <Text style={[font.footnote, { color: t.textTertiary }]}>Heart rate appears after your ring syncs.</Text>}
      </View>
    </View>
  );
}

function SleepWidget({ size }: WidgetProps) {
  const t = useTheme();
  const { profile } = useAuth();
  const goal = fitnessGoals(profile).sleepHours;
  const s = useFitnessDay(todayKey()).data?.sleep;
  if (!s)
    return (
      <View style={fill}>
        <Header type="sleep" />
        <Ionicons name="bed-outline" size={32} color={fitColors.sleep} />
        <View style={{ flex: 1 }} />
        <Text style={[font.subhead, { color: t.textSecondary }]}>Wear your ring to bed to track sleep</Text>
      </View>
    );
  const score = sleepScore(s, goal);
  return (
    <View style={fill}>
      <Header type="sleep" />
      <Text style={{ color: t.text, fontSize: 28, fontWeight: '700', letterSpacing: -0.5 }}>{fmtDuration(s.total)}</Text>
      <Text style={[font.footnote, { color: t.textSecondary }]}>
        Score {score}
        {size === 'wide' ? ` · ${new Date(s.start).toTimeString().slice(0, 5)}–${new Date(s.end).toTimeString().slice(0, 5)}` : ''}
      </Text>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <StageBar stages={s.stages} height={size === 'wide' ? 20 : 14} />
      </View>
    </View>
  );
}

function StressWidget({ size }: WidgetProps) {
  const t = useTheme();
  const day = useFitnessDay(todayKey()).data;
  const values = day?.stress ?? [];
  const latest = day?.spot?.stress?.value ?? [...values].reverse().find((v) => v > 0);
  const level = stressLevel(latest ?? day?.stressAvg);
  return (
    <View style={fill}>
      <Header type="stress" />
      <Text style={{ color: level?.color ?? t.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.5 }}>{latest ?? day?.stressAvg ?? '—'}</Text>
      <Text style={[font.footnote, { color: t.textSecondary }]}>{level ? level.label : 'Sync your ring'}{day?.stressAvg && size === 'wide' ? ` · day average ${day.stressAvg}` : ''}</Text>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {values.some((v) => v > 0) ? (
          <View style={{ height: size === 'wide' ? 40 : 28, flexDirection: 'row', alignItems: 'flex-end' }}>
            {(size === 'wide' ? values : values.slice(-24)).map((v, i) => (
              <View key={i} style={{ flex: 1, marginHorizontal: 0.5, height: `${Math.max(4, v)}%`, borderRadius: 1.5, backgroundColor: v ? stressLevel(v)!.color : t.track }} />
            ))}
          </View>
        ) : null}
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
