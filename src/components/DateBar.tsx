import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addDays, fromKey, longLabel, monthName, relativeLabel, START_DATE, toKey, todayKey } from '../lib/dates';
import { font, useTheme, fonts } from '../theme';
import { haptic, Tap } from './ui';

type Props = {
  date: string;
  onChange: (d: string) => void;
  allowFuture?: boolean;
  marked?: Set<string>; // days that have data — shown with a dot
};

/** "‹  Today · Friday, 23 October  ›" — tap the title to open a calendar back to 01/01/2026. */
export default function DateBar({ date, onChange, allowFuture = false, marked }: Props) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const today = todayKey();
  const max = allowFuture ? addDays(today, 365) : today;
  const canPrev = date > START_DATE;
  const canNext = date < max;

  return (
    <View style={styles.bar}>
      <Tap disabled={!canPrev} onPress={() => canPrev && onChange(addDays(date, -1))} style={[styles.arrow, { backgroundColor: t.card, opacity: canPrev ? 1 : 0.35 }]} scaleTo={0.88}>
        <Ionicons name="chevron-back" size={20} color={t.tint} />
      </Tap>
      <Pressable onPress={() => { haptic(); setOpen(true); }} style={{ flex: 1, alignItems: 'center' }}>
        <Text style={[font.footnote, { color: date === today ? t.tint : t.textSecondary, fontFamily: fonts.semibold, textTransform: 'uppercase' }]}>
          {relativeLabel(date)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={[font.headline, { color: t.text }]}>{longLabel(date)}</Text>
          <Ionicons name="calendar-outline" size={15} color={t.textSecondary} style={{ marginLeft: 6 }} />
        </View>
      </Pressable>
      <Tap disabled={!canNext} onPress={() => canNext && onChange(addDays(date, 1))} style={[styles.arrow, { backgroundColor: t.card, opacity: canNext ? 1 : 0.35 }]} scaleTo={0.88}>
        <Ionicons name="chevron-forward" size={20} color={t.tint} />
      </Tap>
      <CalendarModal
        visible={open}
        value={date}
        max={max}
        marked={marked}
        onClose={() => setOpen(false)}
        onPick={(d) => {
          setOpen(false);
          onChange(d);
        }}
      />
    </View>
  );
}

function CalendarModal({ visible, value, max, marked, onClose, onPick }: { visible: boolean; value: string; max: string; marked?: Set<string>; onClose: () => void; onPick: (d: string) => void }) {
  const t = useTheme();
  const v = fromKey(value);
  const [ym, setYm] = useState({ y: v.getFullYear(), m: v.getMonth() });
  const start = fromKey(START_DATE);
  const maxD = fromKey(max);

  React.useEffect(() => {
    if (visible) setYm({ y: v.getFullYear(), m: v.getMonth() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const cells = useMemo(() => {
    const first = new Date(ym.y, ym.m, 1);
    const lead = (first.getDay() + 6) % 7; // Monday first
    const days = new Date(ym.y, ym.m + 1, 0).getDate();
    const out: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= days; d++) out.push(toKey(new Date(ym.y, ym.m, d)));
    while (out.length % 7) out.push(null);
    return out;
  }, [ym]);

  const prevOk = ym.y * 12 + ym.m > start.getFullYear() * 12 + start.getMonth();
  const nextOk = ym.y * 12 + ym.m < maxD.getFullYear() * 12 + maxD.getMonth();
  const shift = (n: number) => {
    const d = new Date(ym.y, ym.m + n, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };
  const today = todayKey();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.card }]} onPress={() => {}}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <Text style={[font.headline, { color: t.text, flex: 1 }]}>
              {monthName(ym.m)} {ym.y}
            </Text>
            <Pressable disabled={!prevOk} onPress={() => shift(-1)} hitSlop={10} style={{ opacity: prevOk ? 1 : 0.3, paddingHorizontal: 10 }}>
              <Ionicons name="chevron-back" size={22} color={t.tint} />
            </Pressable>
            <Pressable disabled={!nextOk} onPress={() => shift(1)} hitSlop={10} style={{ opacity: nextOk ? 1 : 0.3, paddingHorizontal: 10 }}>
              <Ionicons name="chevron-forward" size={22} color={t.tint} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <Text key={i} style={[styles.cell, font.caption, { color: t.textTertiary, textAlign: 'center' }]}>
                {d}
              </Text>
            ))}
            {cells.map((k, i) => {
              if (!k) return <View key={i} style={styles.cell} />;
              const disabled = k < START_DATE || k > max;
              const selected = k === value;
              const isToday = k === today;
              return (
                <Pressable key={i} disabled={disabled} onPress={() => { haptic(); onPick(k); }} style={styles.cell}>
                  <View style={[styles.day, selected && { backgroundColor: t.tint }]}>
                    <Text style={[font.callout, { color: selected ? '#fff' : disabled ? t.textTertiary : isToday ? t.tint : t.text, fontFamily: isToday || selected ? fonts.bold : fonts.regular }]}>
                      {fromKey(k).getDate()}
                    </Text>
                  </View>
                  {marked?.has(k) && !selected ? <View style={[styles.dot, { backgroundColor: t.textTertiary }]} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={() => onPick(today > max ? max : today)} style={{ alignSelf: 'center', marginTop: 10, padding: 8 }}>
            <Text style={[font.headline, { color: t.tint }]}>Go to Today</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  arrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 },
  sheet: { borderRadius: 22, padding: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, position: 'absolute', bottom: 2 },
});
