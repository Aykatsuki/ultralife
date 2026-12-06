import { useEffect } from 'react';
import { listDocs, newId, useCollection, useDoc } from './data';
import { todayKey, START_DATE } from './dates';
import type { Task, TodoDay } from './types';

export const completion = (day?: TodoDay | null): number | null =>
  day && day.tasks.length ? day.tasks.filter((t) => t.done).length / day.tasks.length : null;

/** A day's to-do list. Unfinished tasks from the last used day roll into today when enabled. */
export function useTodoDay(date: string, rolloverEnabled: boolean) {
  const res = useDoc<TodoDay>('todos', date, () => ({ date, tasks: [] }));
  const { data, update } = res;

  useEffect(() => {
    if (!data || date !== todayKey() || !rolloverEnabled || data.rolloverChecked) return;
    let cancelled = false;
    (async () => {
      const all = await listDocs<TodoDay>('todos');
      const prev = all
        .filter((d) => d.id < date && d.id >= START_DATE && d.tasks?.length)
        .sort((a, b) => (a.id < b.id ? 1 : -1))[0];
      if (cancelled) return;
      const carry: Task[] = (prev?.tasks || [])
        .filter((t) => !t.done && t.rollover !== false)
        .map((t) => ({ ...t, id: newId(), rolledFrom: t.rolledFrom ?? prev!.id, createdAt: Date.now() }));
      update((d) => {
        if (d.rolloverChecked) return d;
        const existing = new Set(d.tasks.map((t) => t.title.trim().toLowerCase()));
        return {
          ...d,
          date,
          rolloverChecked: true,
          tasks: [...carry.filter((t) => !existing.has(t.title.trim().toLowerCase())), ...d.tasks],
        };
      });
    })().catch((e) => console.warn('rollover', e));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.rolloverChecked, date, rolloverEnabled, !!data]);

  return res;
}

/** Average completion across every day the user has had at least one task (up to today). */
export function useTodoStats() {
  const { rows } = useCollection<TodoDay>('todos');
  const today = todayKey();
  const used = rows.filter((d) => d.id >= START_DATE && d.id <= today && d.tasks?.length);
  const avg = used.length ? used.reduce((s, d) => s + (completion(d) ?? 0), 0) / used.length : 0;
  const perfect = used.filter((d) => completion(d) === 1).length;
  return { average: avg, daysUsed: used.length, perfectDays: perfect, marked: new Set(used.map((d) => d.id)) };
}
