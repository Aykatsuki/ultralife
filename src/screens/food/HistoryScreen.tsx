import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, Empty, Segmented } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/data';
import { addDays, fromKey, relativeLabel, shortDay, START_DATE, todayKey, ukDate } from '../../lib/dates';
import { r0, sum } from '../../lib/foods';
import type { FoodDay, WeightEntry } from '../../lib/types';
import { font, ringColors, useTheme, fonts } from '../../theme';

export default function HistoryScreen() {
  const t = useTheme();
  const { profile } = useAuth();
  const goal = profile?.goals.calories ?? 2000;
  const [range, setRange] = useState<'7' | '30'>('7');
  const { rows } = useCollection<FoodDay>('food');
  const weights = [...useCollection<WeightEntry>('weights').rows].sort((a, b) => (a.id < b.id ? 1 : -1));

  const byDate = new Map(rows.map((r) => [r.id, r]));
  const n = Number(range);
  const today = todayKey();
  const days: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = addDays(today, -i);
    if (k >= START_DATE) days.push(k);
  }
  const kcal = days.map((d) => sum(byDate.get(d)?.entries ?? []).kcal);
  const logged = kcal.filter((k) => k > 0);
  const avg = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
  const max = Math.max(goal * 1.3, ...kcal);
  const H = 160;
  const list = rows.filter((r) => r.entries?.length).sort((a, b) => (a.id < b.id ? 1 : -1));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <Segmented options={[{ label: '7 days', value: '7' }, { label: '30 days', value: '30' }]} value={range} onChange={setRange} />
      <Card style={{ marginTop: 12 }}>
        <Text style={[font.footnote, { color: t.textSecondary }]}>DAILY AVERAGE</Text>
        <Text style={[font.largeTitle, { color: avg > goal ? ringColors.over : t.text }]}>
          {r0(avg)} <Text style={[font.body, { color: t.textSecondary }]}>kcal</Text>
        </Text>
        <View style={{ height: H, flexDirection: 'row', alignItems: 'flex-end', marginTop: 16 }}>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: (goal / max) * H, borderTopWidth: 1, borderStyle: 'dashed', borderColor: t.textTertiary }} />
          {days.map((d, i) => (
            <View key={d} style={{ flex: 1, alignItems: 'center', marginHorizontal: n > 7 ? 1 : 6 }}>
              <View style={{ width: '100%', height: Math.max(2, (kcal[i] / max) * H), borderRadius: 4, backgroundColor: kcal[i] > goal ? ringColors.over : kcal[i] ? ringColors.calories : t.track }} />
            </View>
          ))}
        </View>
        {n === 7 ? (
          <View style={{ flexDirection: 'row', marginTop: 6 }}>
            {days.map((d) => (
              <Text key={d} style={[font.caption, { flex: 1, textAlign: 'center', color: t.textSecondary, marginHorizontal: 6 }]}>{shortDay(fromKey(d).getDay())[0]}</Text>
            ))}
          </View>
        ) : null}
        <Text style={[font.footnote, { color: t.textTertiary, marginTop: 8 }]}>Dashed line: your {r0(goal)} kcal goal · red bars went over</Text>
      </Card>

      <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>WEIGHT</Text>
      <Card style={{ paddingVertical: 4 }}>
        {weights.length ? (
          weights.slice(0, 12).map((w, i) => (
            <View key={w.id} style={{ flexDirection: 'row', paddingVertical: 12, borderBottomWidth: i === Math.min(11, weights.length - 1) ? 0 : 0.5, borderBottomColor: t.separator }}>
              <Text style={[font.body, { color: t.text, flex: 1 }]}>{ukDate(w.date)}</Text>
              <Text style={[font.body, { color: t.text, fontFamily: fonts.semibold }]}>{w.kg} kg</Text>
            </View>
          ))
        ) : (
          <Empty title="No weigh-ins yet" message="Update your weight in Goals to track it here." />
        )}
      </Card>

      <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>ALL DAYS</Text>
      <Card style={{ paddingVertical: 4 }}>
        {list.length ? (
          list.map((d, i) => {
            const tot = sum(d.entries);
            return (
              <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: i === list.length - 1 ? 0 : 0.5, borderBottomColor: t.separator }}>
                <View style={{ flex: 1 }}>
                  <Text style={[font.body, { color: t.text }]}>{relativeLabel(d.id)}</Text>
                  <Text style={[font.footnote, { color: t.textSecondary }]}>
                    {d.entries.length} items · P {r0(tot.protein)} C {r0(tot.carbs)} F {r0(tot.fat)} · {((d.waterMl || 0) / 1000).toFixed(1)} L water
                  </Text>
                </View>
                <Text style={[font.headline, { color: tot.kcal > goal ? ringColors.over : t.text }]}>{r0(tot.kcal)}</Text>
              </View>
            );
          })
        ) : (
          <Empty title="Nothing logged yet" />
        )}
      </Card>
    </ScrollView>
  );
}
