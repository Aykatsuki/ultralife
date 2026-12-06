import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import Compass from '../components/Compass';
import DateBar from '../components/DateBar';
import { Button, Card, haptic, Row, Screen, SectionTitle, Segmented, Sheet } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatTime, fromKey, todayKey } from '../lib/dates';
import { useCompass } from '../lib/heading';
import { angleDiff, clockCountdown, countdown, METHODS, nextPrayer, PrayerName, qiblaBearing, timesFor, useLocation, useNow } from '../lib/prayer';
import { Madhab, notifyPrefs, PrayerKey } from '../lib/types';
import { font, useTheme, fonts } from '../theme';

const ARABIC: Record<PrayerName, string> = {
  Fajr: 'الفجر',
  Sunrise: 'الشروق',
  Zuhr: 'الظهر',
  Asr: 'العصر',
  Maghrib: 'المغرب',
  Isha: 'العشاء',
};

const ICONS: Record<PrayerName, any> = {
  Fajr: 'cloudy-night-outline',
  Sunrise: 'sunny-outline',
  Zuhr: 'sunny',
  Asr: 'partly-sunny-outline',
  Maghrib: 'cloudy-outline',
  Isha: 'moon-outline',
};

export default function PrayerScreen() {
  const t = useTheme();
  const focused = useIsFocused();
  const { profile, updateProfile } = useAuth();
  const { coords, status, refresh } = useLocation();
  const now = useNow(1000);
  const [date, setDate] = useState(todayKey());
  const [methodOpen, setMethodOpen] = useState(false);

  const madhab = profile?.settings.madhab ?? 'hanafi';
  const method = profile?.settings.method ?? 'MoonsightingCommittee';
  const tol = profile?.settings.qiblaTolerance ?? 4;
  const prefs = notifyPrefs(profile);
  const qibla = coords ? qiblaBearing(coords) : 0;
  const { rotation, heading, facing, accuracy } = useCompass(focused && !!coords, qibla, tol);

  if (!coords) {
    return (
      <Screen title="Prayer">
        <Card style={{ alignItems: 'center', paddingVertical: 36 }}>
          <Ionicons name="location-outline" size={40} color={t.tint} />
          <Text style={[font.headline, { color: t.text, marginTop: 12 }]}>{status === 'denied' ? 'Location is off' : 'Finding your location…'}</Text>
          <Text style={[font.subhead, { color: t.textSecondary, textAlign: 'center', marginTop: 6, marginHorizontal: 16 }]}>
            UltraLife uses your location to calculate local prayer times and the Qibla. It never leaves your phone.
          </Text>
          {status === 'denied' || status === 'error' ? <Button title="Try Again" onPress={refresh} style={{ marginTop: 18, alignSelf: 'stretch' }} /> : null}
        </Card>
      </Screen>
    );
  }

  const isToday = date === todayKey();
  const day = fromKey(date);
  day.setHours(12);
  const times = timesFor(day, coords, method, madhab);
  const next = nextPrayer(now, coords, method, madhab);
  const rows: PrayerName[] = ['Fajr', 'Sunrise', 'Zuhr', 'Asr', 'Maghrib', 'Isha'];
  const diff = heading == null ? 0 : angleDiff(qibla, heading);

  const toggleBell = (p: PrayerKey) => {
    haptic('select');
    updateProfile((pr) => {
      const cur = notifyPrefs(pr);
      return { ...pr, settings: { ...pr.settings, notify: { ...cur, prayersOn: true, prayers: { ...cur.prayers, [p]: !cur.prayers[p] } } } };
    });
  };

  return (
    <Screen title="Prayer" subtitle={coords.city ?? 'Your location'} bg={t.dark ? t.bg : '#EEF7F3'}>
      <View
        style={{
          backgroundColor: t.prayer,
          borderRadius: 32,
          paddingVertical: 20,
          paddingHorizontal: 22,
          shadowColor: t.prayer,
          shadowOpacity: 0.3,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 10 },
          elevation: 6,
        }}
      >
        <Animated.View key={next.name} entering={FadeIn.duration(600)} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={[font.footnote, { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.semibold }]}>
              {next.name} at {formatTime(next.time)}
            </Text>
            <Text style={[font.num, { color: '#fff', fontSize: 42, letterSpacing: -2, marginTop: 2 }]}>{clockCountdown(next.time.getTime() - now.getTime())}</Text>
          </View>
          <Text style={{ color: '#fff', fontFamily: fonts.arabic, fontSize: 30 }}>{ARABIC[next.name]}</Text>
        </Animated.View>
      </View>

      <View style={{ marginTop: 16 }}>
        <DateBar date={date} onChange={setDate} allowFuture />
      </View>

      <Animated.View key={date} entering={FadeIn.duration(220)}>
        <Card style={{ paddingVertical: 4 }}>
          {rows.map((n, i) => {
            const isNext = isToday && n === next.name && next.time.toDateString() === now.toDateString();
            const isCurrent = isToday && n === next.current;
            const muted = n === 'Sunrise';
            const bellOn = !muted && prefs.prayersOn && prefs.prayers[n as PrayerKey];
            return (
              <View
                key={n}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingVertical: 13,
                  paddingHorizontal: 10,
                  marginHorizontal: -8,
                  borderRadius: 12,
                  backgroundColor: isNext ? t.prayerSoft : 'transparent',
                  borderBottomWidth: i === rows.length - 1 || isNext ? 0 : 0.5,
                  borderBottomColor: t.separator,
                }}
              >
                <Ionicons name={ICONS[n]} size={20} color={isNext ? t.prayerDeep : muted ? t.textTertiary : t.textSecondary} style={{ width: 30 }} />
                <Text style={[font.body, { flex: 1, color: muted ? t.textSecondary : t.text, fontFamily: isNext ? fonts.bold : fonts.medium }]}>{n}</Text>
                <Text style={{ fontFamily: fonts.arabic, fontSize: 15, color: isNext ? t.prayerDeep : t.textTertiary, marginRight: 14 }}>{ARABIC[n]}</Text>
                {isCurrent && !muted ? <Text style={[font.caption, { color: t.prayerDeep, marginRight: 10 }]}>now</Text> : null}
                <Text style={[font.num, { fontSize: 15, color: isNext ? t.prayerDeep : muted ? t.textSecondary : t.text }]}>
                  {formatTime(times[n])}
                </Text>
                {muted ? (
                  <View style={{ width: 34 }} />
                ) : (
                  <Pressable onPress={() => toggleBell(n as PrayerKey)} hitSlop={10} style={{ width: 34, alignItems: 'flex-end' }}>
                    <Animated.View key={String(bellOn)} entering={ZoomIn.springify().damping(12)}>
                      <Ionicons name={bellOn ? 'notifications' : 'notifications-off-outline'} size={18} color={bellOn ? t.prayerDeep : t.textTertiary} />
                    </Animated.View>
                  </Pressable>
                )}
              </View>
            );
          })}
        </Card>
      </Animated.View>
      <Text style={[font.footnote, { color: t.textTertiary, marginTop: 8, marginLeft: 4 }]}>Tap a bell to turn that prayer’s notification on or off.</Text>

      <SectionTitle>Qibla</SectionTitle>
      <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
        <Compass rotation={rotation} facing={facing} ready={heading != null} qibla={qibla} tolerance={tol} size={280} />
        <Text style={[font.title, { color: facing ? t.prayerDeep : t.text, marginTop: 18 }]}>
          {facing ? 'The bubble has settled' : heading == null ? 'Qibla' : `Turn ${diff > 0 ? 'right' : 'left'} ${Math.abs(Math.round(diff))}°`}
        </Text>
        <Text style={[font.subhead, { color: t.textSecondary, marginTop: 4, fontVariant: ['tabular-nums'] }]}>
          Qibla {Math.round(qibla)}° · range {Math.round(qibla - tol)}°–{Math.round(qibla + tol)}°{heading != null ? ` · you ${heading}°` : ''}
        </Text>
        {accuracy < 2 ? (
          <Text style={[font.footnote, { color: '#FF9500', marginTop: 8, textAlign: 'center' }]}>Compass needs calibrating — move your phone in a figure-of-eight.</Text>
        ) : null}
        <Text style={[font.footnote, { color: t.textTertiary, marginTop: 8, textAlign: 'center' }]}>Hold your phone flat and turn until the bubble rests under the notch. Keep away from metal and magnets.</Text>
      </Card>

      <SectionTitle>Calculation</SectionTitle>
      <Card style={{ paddingVertical: 12 }}>
        <Text style={[font.footnote, { color: t.textSecondary, marginBottom: 8 }]}>Madhab (affects Asr)</Text>
        <Segmented<Madhab>
          options={[
            { label: 'Hanafi', value: 'hanafi' },
            { label: 'Shafi’i / Maliki / Hanbali', value: 'shafi' },
          ]}
          value={madhab}
          onChange={(v) => updateProfile((p) => ({ ...p, settings: { ...p.settings, madhab: v } }))}
        />
        <View style={{ height: 8 }} />
        <Row label="Method" value={METHODS.find((m) => m.id === method)?.label.replace(/ \(.*\)/, '')} onPress={() => setMethodOpen(true)} last />
      </Card>

      <Sheet visible={methodOpen} onClose={() => setMethodOpen(false)} title="Calculation Method">
        {METHODS.map((m, i) => (
          <Pressable
            key={m.id}
            onPress={() => {
              haptic('select');
              updateProfile((p) => ({ ...p, settings: { ...p.settings, method: m.id } }));
              setMethodOpen(false);
            }}
            style={{ paddingVertical: 14, flexDirection: 'row', alignItems: 'center', borderBottomWidth: i === METHODS.length - 1 ? 0 : 0.5, borderBottomColor: t.separator }}
          >
            <Text style={[font.body, { color: t.text, flex: 1 }]}>{m.label}</Text>
            {m.id === method ? <Ionicons name="checkmark" size={20} color={t.tint} /> : null}
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}
