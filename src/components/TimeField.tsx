import React from 'react';
import { Platform, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { font, useTheme, fonts } from '../theme';
import { Tap } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');
export const toHHMM = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const fromHHMM = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};
export const nextHour = () => {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toHHMM(d);
};

export function openAndroidTimePicker(value: string, onChange: (v: string) => void) {
  DateTimePickerAndroid.open({
    value: fromHHMM(value),
    mode: 'time',
    is24Hour: true,
    onChange: (e, d) => {
      if (e.type === 'set' && d) onChange(toHHMM(d));
    },
  });
}

/** iOS: inline wheel. Android: tappable time that opens the system clock dialog. */
export default function TimeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useTheme();
  if (Platform.OS === 'ios') {
    return (
      <DateTimePicker
        value={fromHHMM(value)}
        mode="time"
        display="spinner"
        themeVariant={t.dark ? 'dark' : 'light'}
        onChange={(_, d) => d && onChange(toHHMM(d))}
        style={{ height: 170 }}
      />
    );
  }
  return (
    <Tap onPress={() => openAndroidTimePicker(value, onChange)} style={{ alignSelf: 'flex-start' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.cardAlt, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Ionicons name="time-outline" size={22} color={t.tint} />
        <Text style={{ color: t.text, fontSize: 30, fontFamily: fonts.displaySemi, marginLeft: 10, fontVariant: ['tabular-nums'] }}>{value}</Text>
        <Text style={[font.footnote, { color: t.textSecondary, marginLeft: 10 }]}>Change</Text>
      </View>
    </Tap>
  );
}
