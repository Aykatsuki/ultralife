import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Card, Empty, Row, Segmented, ToggleRow } from '../components/ui';
import { ensureNotificationSetup, notificationsAllowed, notificationsSupported, sendTestNotification } from '../lib/notifications';
import { useAuth } from '../lib/auth';
import { listAllUsers } from '../lib/data';
import { firebaseEnabled } from '../lib/firebase';
import { notifyPrefs, NotifyPrefs, Profile } from '../lib/types';
import type { RootStack } from '../navigation';
import { font, useTheme, fonts } from '../theme';

export function SettingsScreen({ navigation }: NativeStackScreenProps<RootStack, 'Settings'>) {
  const t = useTheme();
  const { user, profile, isAdmin, updateProfile, signOut, resendVerification } = useAuth();
  const [name, setName] = useState(profile?.name ?? '');
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const prefs = notifyPrefs(profile);
  const setPrefs = (p: Partial<NotifyPrefs>) => updateProfile((pr) => ({ ...pr, settings: { ...pr.settings, notify: { ...notifyPrefs(pr), ...p } } }));

  useEffect(() => {
    const check = () => notificationsAllowed().then(setAllowed);
    check();
    const s = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => s.remove();
  }, []);

  const saveName = () => {
    if (name.trim() && name.trim() !== profile?.name) updateProfile((p) => ({ ...p, name: name.trim() }));
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', marginVertical: 16 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: t.text, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: t.card, fontSize: 32, fontFamily: fonts.display }}>{(profile?.name || 'U')[0].toUpperCase()}</Text>
        </View>
        <Text style={[font.title, { color: t.text, marginTop: 10 }]}>{profile?.name}</Text>
        <Text style={[font.subhead, { color: t.textSecondary }]}>{user?.email}</Text>
        {isAdmin ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: t.tint + '1F', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 }}>
            <Ionicons name="shield-checkmark" size={14} color={t.tint} />
            <Text style={[font.caption, { color: t.tint, marginLeft: 4, fontFamily: fonts.bold }]}>ADMIN</Text>
          </View>
        ) : null}
      </View>

      <Text style={[font.footnote, { color: t.textSecondary, margin: 8 }]}>ACCOUNT</Text>
      <Card style={{ paddingVertical: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, borderBottomWidth: 0.5, borderBottomColor: t.separator }}>
          <Text style={[font.body, { color: t.text, width: 80 }]}>Name</Text>
          <TextInput value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} style={[font.body, { flex: 1, color: t.textSecondary, textAlign: 'right' }]} />
        </View>
        <Row label="Sync" value={firebaseEnabled ? 'Cloud (all devices)' : 'This phone only'} />
        {firebaseEnabled && !user?.emailVerified ? (
          <Row
            label="Verify email"
            onPress={async () => {
              await resendVerification();
              Alert.alert('Verification', 'If your email isn’t verified yet, we’ve sent a new link. Open it, then tap “Verify email” again to refresh.');
            }}
          />
        ) : null}
        {isAdmin ? <Row label="Admin panel" onPress={() => navigation.navigate('Admin')} /> : null}
        <Row label="Sign out" danger last onPress={() => Alert.alert('Sign out?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign Out', style: 'destructive', onPress: signOut }])} />
      </Card>

      <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>NOTIFICATIONS</Text>
      <Card style={{ paddingVertical: 2 }}>
        {!notificationsSupported ? (
          <Text style={[font.footnote, { color: '#FF9500', paddingVertical: 10 }]}>
            Expo Go can’t show notifications on Android. Your settings are saved and notifications will work in the installed APK.
          </Text>
        ) : null}
        {notificationsSupported && allowed === false ? (
          <Row
            label="Turn on notifications"
            icon={<Ionicons name="warning" size={18} color="#FF9500" />}
            onPress={async () => {
              const ok = await ensureNotificationSetup(true);
              setAllowed(ok);
              if (!ok) Linking.openSettings();
            }}
          />
        ) : null}
        <ToggleRow label="Prayer times" value={prefs.prayersOn} onChange={(v) => setPrefs({ prayersOn: v })} />
        {prefs.prayersOn ? (
          <View style={{ paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: t.separator }}>
            <Text style={[font.footnote, { color: t.textSecondary, marginBottom: 8 }]}>Also remind me before each prayer</Text>
            <Segmented
              options={[
                { label: 'Off', value: '0' },
                { label: '10 min', value: '10' },
                { label: '15 min', value: '15' },
                { label: '30 min', value: '30' },
              ]}
              value={String(prefs.prayerBefore)}
              onChange={(v) => setPrefs({ prayerBefore: Number(v) })}
            />
            <Text style={[font.footnote, { color: t.textTertiary, marginTop: 8 }]}>Choose individual prayers with the bells on the Prayer tab.</Text>
          </View>
        ) : null}
        <ToggleRow label="To-do deadlines" value={prefs.tasks} onChange={(v) => setPrefs({ tasks: v })} hint="Reminders before a task is due, and an alert if it isn’t done in time." />
        <Row
          label="Send a test notification"
          last
          onPress={async () => {
            const ok = await sendTestNotification();
            if (ok) Alert.alert('Sent', 'You should see a notification in about 3 seconds. Lock your phone to see how it looks on the lock screen.');
            else Alert.alert('Not available', notificationsSupported ? 'Allow notifications for UltraLife in your phone’s settings first.' : 'Notifications work in the installed APK, not in Expo Go.');
          }}
        />
      </Card>

      <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>QIBLA SENSITIVITY</Text>
      <Card>
        <Segmented
          options={[
            { label: '±2°', value: '2' },
            { label: '±4°', value: '4' },
            { label: '±6°', value: '6' },
          ]}
          value={String(profile?.settings.qiblaTolerance ?? 4)}
          onChange={(v) => updateProfile((p) => ({ ...p, settings: { ...p.settings, qiblaTolerance: Number(v) } }))}
        />
        <Text style={[font.footnote, { color: t.textSecondary, marginTop: 8 }]}>
          How close you need to be for the compass to turn green. ±4° gives roughly 114°–122° in the UK.
        </Text>
      </Card>

      <Text style={[font.footnote, { color: t.textTertiary, textAlign: 'center', marginTop: 28 }]}>UltraLife · Prototype 2 (v0.2.0)</Text>
    </ScrollView>
  );
}

export function AdminScreen() {
  const t = useTheme();
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<Profile[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isAdmin) return;
    listAllUsers()
      .then((u) => setUsers(u.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))))
      .catch((e) => setError(e?.code === 'permission-denied' ? 'Firestore rules are blocking admin access. Publish firestore.rules and verify the admin email.' : e?.message ?? 'Failed to load users'));
  }, [isAdmin]);

  if (!isAdmin) return <Empty title="Admins only" />;

  const admins = users?.filter((u) => u.role === 'admin').length ?? 0;
  const week = users?.filter((u) => Date.now() - (u.createdAt || 0) < 7 * 86400000).length ?? 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {[
          ['Users', users?.length ?? '–'],
          ['New this week', week],
          ['Admins', admins],
        ].map(([label, v]) => (
          <Card key={label as string} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[font.title, { color: t.text }]}>{v as any}</Text>
            <Text style={[font.caption, { color: t.textSecondary, textAlign: 'center' }]}>{label as string}</Text>
          </Card>
        ))}
      </View>
      <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>ALL USERS</Text>
      <Card style={{ paddingVertical: 4 }}>
        {error ? (
          <Text style={[font.subhead, { color: t.danger, padding: 8 }]}>{error}</Text>
        ) : !users ? (
          <ActivityIndicator style={{ margin: 20 }} />
        ) : !users.length ? (
          <Empty title="No users yet" />
        ) : (
          users.map((u, i) => (
            <View key={u.uid} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: i === users.length - 1 ? 0 : 0.5, borderBottomColor: t.separator }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: t.cardAlt, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                <Text style={{ color: t.text, fontFamily: fonts.bold }}>{(u.name || u.email || '?')[0].toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[font.body, { color: t.text }]} numberOfLines={1}>{u.name}</Text>
                <Text style={[font.footnote, { color: t.textSecondary }]} numberOfLines={1}>
                  {u.email} · joined {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-GB') : '—'}
                </Text>
              </View>
              {u.role === 'admin' ? <Ionicons name="shield-checkmark" size={16} color={t.tint} /> : null}
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}
