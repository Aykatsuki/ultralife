import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import Ring from '../components/Ring';
import DateBar from '../components/DateBar';
import TimeField, { nextHour, openAndroidTimePicker } from '../components/TimeField';
import { Button, Card, Empty, haptic, Screen, SectionTitle, Segmented, Sheet, Tap, ToggleRow } from '../components/ui';
import { useAuth } from '../lib/auth';
import { newId } from '../lib/data';
import { relativeLabel, todayKey } from '../lib/dates';
import { dueDate } from '../lib/notifications';
import { useNow } from '../lib/prayer';
import { completion, useTodoDay, useTodoStats } from '../lib/todo';
import type { Task } from '../lib/types';
import { font, ringColors, springs, useTheme } from '../theme';

const layout = LinearTransition.springify().damping(springs.snappy.damping).stiffness(springs.snappy.stiffness);
const REMIND = [
  { label: 'None', value: '0' },
  { label: '5 min', value: '5' },
  { label: '15 min', value: '15' },
  { label: '30 min', value: '30' },
  { label: '1 hr', value: '60' },
];

type Draft = { id?: string; title: string; due?: string; remind: number; rollover: boolean };

export default function TodoScreen() {
  const t = useTheme();
  const { profile, updateProfile } = useAuth();
  const rollover = profile?.settings.rollover ?? true;
  const [date, setDate] = useState(todayKey());
  const { data, update } = useTodoDay(date, rollover);
  const stats = useTodoStats();
  const now = useNow(30000);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const tasks = data?.tasks ?? [];
  const undone = tasks.filter((x) => !x.done).sort((a, b) => (a.due ?? '99:99').localeCompare(b.due ?? '99:99'));
  const ordered = [...undone, ...tasks.filter((x) => x.done)];
  const pct = completion(data);
  const done = tasks.filter((x) => x.done).length;

  const add = (d?: Partial<Draft>) => {
    const title = (d?.title ?? text).trim();
    if (!title) return;
    haptic('light');
    update((day) => ({
      ...day,
      date,
      tasks: [...day.tasks, { id: newId(), title, done: false, rollover: d?.rollover ?? true, due: d?.due, remind: d?.remind || undefined, createdAt: Date.now() }],
    }));
    setText('');
  };

  const patch = (id: string, p: Partial<Task>) => update((d) => ({ ...d, tasks: d.tasks.map((x) => (x.id === id ? { ...x, ...p } : x)) }));
  const remove = (id: string) => update((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) }));

  const toggle = (task: Task) => {
    haptic(task.done ? 'light' : 'success');
    patch(task.id, { done: !task.done });
  };

  const saveDraft = (d: Draft) => {
    if (!d.title.trim()) return;
    if (d.id) patch(d.id, { title: d.title.trim(), due: d.due, remind: d.due ? d.remind || undefined : undefined, rollover: d.rollover });
    else add(d);
    setDraft(null);
  };

  const status = (task: Task) => {
    if (!task.due) return null;
    const due = dueDate(date, task.due).getTime();
    if (task.done) return { color: t.textTertiary, label: `Due ${task.due}`, icon: 'alarm-outline' as const };
    const diff = due - now.getTime();
    if (diff < 0) return { color: t.danger, label: `Overdue · ${task.due}`, icon: 'alert-circle' as const };
    if (diff < 60 * 60000) return { color: '#FF9500', label: `Due ${task.due} · ${Math.ceil(diff / 60000)} min left`, icon: 'alarm' as const };
    return { color: t.textSecondary, label: `Due ${task.due}`, icon: 'alarm-outline' as const };
  };

  return (
    <Screen title="To-Do">
      <DateBar date={date} onChange={setDate} allowFuture marked={stats.marked} />

      <Card style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 20 }}>
        <View style={{ alignItems: 'center' }}>
          <Ring value={pct ?? 0} goal={1} color={ringColors.todo} size={124} overIsBad={false} label={pct == null ? '—' : undefined} />
          <Text style={[font.subhead, { color: t.text, fontWeight: '600', marginTop: 10 }]}>{relativeLabel(date)}</Text>
          <Text style={[font.footnote, { color: t.textSecondary }]}>
            {done} of {tasks.length} done
          </Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <Ring value={stats.average} goal={1} color={ringColors.average} size={124} overIsBad={false} label={stats.daysUsed ? undefined : '—'} />
          <Text style={[font.subhead, { color: t.text, fontWeight: '600', marginTop: 10 }]}>Average</Text>
          <Text style={[font.footnote, { color: t.textSecondary }]}>
            over {stats.daysUsed} day{stats.daysUsed === 1 ? '' : 's'}
          </Text>
        </View>
      </Card>

      {/* Quick add */}
      <Card style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 8 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Add a task"
          placeholderTextColor={t.textTertiary}
          onSubmitEditing={() => add()}
          blurOnSubmit={false}
          returnKeyType="done"
          style={[font.body, { flex: 1, color: t.text, height: 44 }]}
        />
        <Tap
          onPress={() => setDraft({ title: text, due: nextHour(), remind: 15, rollover: true })}
          scaleTo={0.85}
          style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: t.cardAlt, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}
        >
          <Ionicons name="alarm-outline" size={19} color={t.tint} />
        </Tap>
        <Tap
          onPress={() => add()}
          scaleTo={0.85}
          style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: text.trim() ? t.tint : t.cardAlt, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="add" size={22} color={text.trim() ? '#fff' : t.textTertiary} />
        </Tap>
      </Card>

      <SectionTitle
        right={
          done ? (
            <Pressable onPress={() => update((d) => ({ ...d, tasks: d.tasks.filter((x) => !x.done) }))} hitSlop={8}>
              <Text style={[font.subhead, { color: t.tint }]}>Clear done</Text>
            </Pressable>
          ) : undefined
        }
      >
        Tasks
      </SectionTitle>

      <Animated.View key={date} entering={FadeIn.duration(220)}>
        <Card style={{ paddingVertical: 4 }}>
          {!ordered.length ? (
            <Empty title="Nothing planned" message="Add a task above. Tap ⏰ to give it a deadline." />
          ) : (
            ordered.map((task, i) => {
              const st = status(task);
              return (
                <Animated.View key={task.id} entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(160)} layout={layout}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: 12,
                      borderBottomWidth: i === ordered.length - 1 ? 0 : 0.5,
                      borderBottomColor: t.separator,
                    }}
                  >
                    <Tap onPress={() => toggle(task)} scaleTo={0.75} hitSlop={8} haptics={false} style={{ marginRight: 12 }}>
                      <Animated.View key={String(task.done)} entering={ZoomIn.springify().damping(12)}>
                        <Ionicons name={task.done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={task.done ? ringColors.todo : st?.color === t.danger ? t.danger : t.textTertiary} />
                      </Animated.View>
                    </Tap>
                    <Pressable
                      style={{ flex: 1 }}
                      onPress={() => setDraft({ id: task.id, title: task.title, due: task.due, remind: task.remind ?? 0, rollover: task.rollover !== false })}
                    >
                      <Text style={[font.body, { color: task.done ? t.textTertiary : t.text, textDecorationLine: task.done ? 'line-through' : 'none' }]}>{task.title}</Text>
                      {st || task.rolledFrom ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 3, gap: 10 }}>
                          {st ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <Ionicons name={st.icon} size={12} color={st.color} />
                              <Text style={[font.caption, { color: st.color, marginLeft: 3 }]}>
                                {st.label}
                                {task.remind && !task.done ? ` · reminder ${task.remind}m before` : ''}
                              </Text>
                            </View>
                          ) : null}
                          {task.rolledFrom ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <Ionicons name="return-down-forward" size={12} color={t.textSecondary} />
                              <Text style={[font.caption, { color: t.textSecondary, marginLeft: 3 }]}>from {relativeLabel(task.rolledFrom)}</Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </Pressable>
                    {task.rollover === false ? <Ionicons name="pin-outline" size={15} color={t.textTertiary} style={{ marginLeft: 8 }} /> : null}
                  </View>
                </Animated.View>
              );
            })
          )}
        </Card>
      </Animated.View>
      <Text style={[font.footnote, { color: t.textTertiary, marginTop: 8, marginLeft: 4 }]}>Tap a task to set a deadline, reminder or edit it.</Text>

      <SectionTitle>Settings</SectionTitle>
      <Card style={{ paddingVertical: 2 }}>
        <ToggleRow
          label="Roll over unfinished tasks"
          value={rollover}
          onChange={(v) => updateProfile((p) => ({ ...p, settings: { ...p.settings, rollover: v } }))}
          hint="Unfinished tasks move to today automatically, keeping their deadline time."
          last
        />
      </Card>

      <TaskSheet draft={draft} onClose={() => setDraft(null)} onSave={saveDraft} onDelete={(id) => { remove(id); setDraft(null); haptic('warning'); }} />
    </Screen>
  );
}

function TaskSheet({ draft, onClose, onSave, onDelete }: { draft: Draft | null; onClose: () => void; onSave: (d: Draft) => void; onDelete: (id: string) => void }) {
  const t = useTheme();
  const [d, setD] = useState<Draft>({ title: '', remind: 0, rollover: true });
  const [last, setLast] = useState<Draft | null>(null);
  useEffect(() => {
    if (draft) {
      setD(draft);
      setLast(draft);
    }
  }, [draft]);
  const shown = draft ?? last;

  return (
    <Sheet
      visible={!!draft}
      onClose={onClose}
      title={shown?.id ? 'Edit Task' : 'New Task'}
      right={
        <Pressable onPress={() => onSave(d)} hitSlop={10} disabled={!d.title.trim()}>
          <Text style={[font.headline, { color: d.title.trim() ? t.tint : t.textTertiary }]}>{shown?.id ? 'Save' : 'Add'}</Text>
        </Pressable>
      }
    >
      <TextInput
        value={d.title}
        onChangeText={(title) => setD({ ...d, title })}
        placeholder="Task"
        placeholderTextColor={t.textTertiary}
        autoFocus={!shown?.id && !d.title}
        style={[font.body, { backgroundColor: t.cardAlt, color: t.text, borderRadius: 12, paddingHorizontal: 14, height: 50, marginTop: 4 }]}
      />
      <View style={{ marginTop: 10 }}>
        <ToggleRow
          label="Must be done by"
          value={!!d.due}
          onChange={(on) => {
            const due = on ? d.due ?? nextHour() : undefined;
            setD({ ...d, due, remind: on ? d.remind || 15 : 0 });
            if (on && Platform.OS === 'android') openAndroidTimePicker(due!, (v) => setD((p) => ({ ...p, due: v })));
          }}
        />
        {d.due ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(120)} style={{ paddingVertical: 10 }}>
            <TimeField value={d.due} onChange={(due) => setD((p) => ({ ...p, due }))} />
            <Text style={[font.footnote, { color: t.textSecondary, marginTop: 12, marginBottom: 6 }]}>Remind me before</Text>
            <Segmented options={REMIND} value={String(d.remind || 0)} onChange={(v) => setD((p) => ({ ...p, remind: Number(v) }))} />
            <Text style={[font.footnote, { color: t.textTertiary, marginTop: 8 }]}>If it isn’t ticked off by {d.due}, you’ll get a notification.</Text>
          </Animated.View>
        ) : null}
        <ToggleRow label="Roll over if unfinished" value={d.rollover} onChange={(rollover) => setD({ ...d, rollover })} last />
      </View>
      {shown?.id ? <Button title="Delete Task" kind="plain" onPress={() => onDelete(shown.id!)} style={{ marginTop: 6 }} /> : null}
      <Button title={shown?.id ? 'Save' : 'Add Task'} onPress={() => onSave(d)} disabled={!d.title.trim()} style={{ marginTop: 8 }} />
    </Sheet>
  );
}
