import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Expo from 'expo';
import { createNavigationContainerRef } from '@react-navigation/native';
import { useAuth } from './auth';
import { getDocData, listDocs, setDocData } from './data';
import { addDays, formatTime, fromKey, todayKey } from './dates';
import { subscribe } from './events';
import { Coords, timesFor, useLocation } from './prayer';
import { notifyPrefs, NotifyPrefs, PrayerKey, TodoDay } from './types';

/**
 * Local notifications — scheduled on the phone itself, so they need no server
 * and still fire when the app is closed.
 *  - Prayer times for the next 7 days (refreshed every time the app opens)
 *  - To-do deadlines: an optional reminder before, and an alert at the due time
 *    if the task still isn't done (completing a task cancels its alerts)
 */

export const navigationRef = createNavigationContainerRef<any>();

type NotifModule = typeof import('expo-notifications');
type NotificationResponse = import('expo-notifications').NotificationResponse;
type ContentInput = import('expo-notifications').NotificationContentInput;

/**
 * Expo Go on Android ships without part of expo-notifications, and importing it there
 * crashes the app ("Cannot find native module 'ExpoTopicSubscriptionModule'").
 * So the library is only loaded when the phone actually has it — i.e. in the APK.
 */
function hasNative(name: string): boolean {
  const opt = (Expo as any).requireOptionalNativeModule;
  if (typeof opt === 'function') {
    try {
      return !!opt(name);
    } catch {
      return false;
    }
  }
  return !!(globalThis as any).expo?.modules?.[name];
}

function load(): NotifModule | null {
  if (Platform.OS === 'android' && !hasNative('ExpoTopicSubscriptionModule')) return null;
  try {
    return require('expo-notifications') as NotifModule;
  } catch (e) {
    console.warn('Notifications unavailable', e);
    return null;
  }
}

const N = load();
const Notifications = N as NotifModule;

/** False in Expo Go on Android — notifications only work in the installed APK there. */
export const notificationsSupported = !!N;

if (N) {
  N.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const PRAYERS: PrayerKey[] = ['Fajr', 'Zuhr', 'Asr', 'Maghrib', 'Isha'];

export async function ensureNotificationSetup(ask = true): Promise<boolean> {
  if (!N) return false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('prayers', {
        name: 'Prayer times',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 220, 120, 220],
        lightColor: '#5E5CE6',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
      await Notifications.setNotificationChannelAsync('device', {
        name: 'Smart ring',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 120, 80, 120],
        lightColor: '#30D158',
      });
      await Notifications.setNotificationChannelAsync('tasks', {
        name: 'To-do deadlines',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 150, 250],
        lightColor: '#FF9F0A',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }
    await Notifications.setNotificationCategoryAsync('task', [
      { identifier: 'done', buttonTitle: 'Mark as done', options: { opensAppToForeground: true } },
    ]).catch(() => {});
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!ask || !current.canAskAgain) return false;
    const req = await Notifications.requestPermissionsAsync();
    return req.granted;
  } catch (e) {
    console.warn('notification setup', e);
    return false;
  }
}

export async function notificationsAllowed() {
  if (!N) return false;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/* Run sync jobs one at a time so overlapping refreshes can't double-schedule. */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T,>(job: () => Promise<T>) => (queue = queue.then(job, job));

async function cancelPrefix(prefix: string) {
  if (!N) return;
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.identifier.startsWith(prefix)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

async function at(identifier: string, date: Date, channelId: string, content: ContentInput) {
  if (!N) return;
  if (date.getTime() <= Date.now() + 5000) return;
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { sound: 'default', ...content },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId },
  });
}

export function syncPrayerNotifications(coords: Coords, method: any, madhab: any, prefs: NotifyPrefs) {
  return serial(async () => {
    await cancelPrefix('prayer-');
    if (!prefs.prayersOn) return;
    const today = todayKey();
    const where = coords.city ? ` in ${coords.city}` : '';
    for (let i = 0; i < 7; i++) {
      const key = addDays(today, i);
      const day = fromKey(key);
      day.setHours(12);
      const times = timesFor(day, coords, method, madhab);
      for (const p of PRAYERS) {
        if (!prefs.prayers[p]) continue;
        const time = times[p];
        await at(`prayer-${key}-${p}`, time, 'prayers', {
          title: `${p} · ${formatTime(time)}`,
          body: `It’s time for ${p}${where}.`,
          data: { screen: 'Prayer' },
        });
        if (prefs.prayerBefore > 0) {
          await at(`prayer-${key}-${p}-pre`, new Date(time.getTime() - prefs.prayerBefore * 60000), 'prayers', {
            title: `${p} in ${prefs.prayerBefore} minutes`,
            body: `${p} begins at ${formatTime(time)}${where}.`,
            data: { screen: 'Prayer' },
          });
        }
      }
    }
  });
}

export const dueDate = (date: string, due: string) => {
  const d = fromKey(date);
  const [h, m] = due.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};

export function syncTaskNotifications(enabled: boolean) {
  return serial(async () => {
    await cancelPrefix('task-');
    if (!enabled) return;
    const today = todayKey();
    const days = (await listDocs<TodoDay>('todos')).filter((d) => d.id >= today);
    let count = 0;
    for (const day of days) {
      for (const task of day.tasks || []) {
        if (task.done || !task.due || count > 50) continue;
        const due = dueDate(day.id, task.due);
        const data = { screen: 'Todo', date: day.id, taskId: task.id };
        await at(`task-${day.id}-${task.id}`, due, 'tasks', {
          title: `Not done yet: ${task.title}`,
          body: `This was due by ${task.due}. Tap to open your to-do list.`,
          categoryIdentifier: 'task',
          data,
        });
        if (task.remind) {
          await at(`task-${day.id}-${task.id}-pre`, new Date(due.getTime() - task.remind * 60000), 'tasks', {
            title: `Due in ${task.remind < 60 ? `${task.remind} min` : `${task.remind / 60} hour${task.remind > 60 ? 's' : ''}`}: ${task.title}`,
            body: `Finish by ${task.due}.`,
            categoryIdentifier: 'task',
            data,
          });
        }
        count++;
      }
    }
  });
}

/**
 * Show a notification right away (e.g. "Ring connected"). Doesn't ask for permission:
 * if notifications are off or unavailable (Expo Go), it returns false so the caller
 * can show an in-app banner instead.
 */
export async function notifyNow(title: string, body: string, data: Record<string, any> = {}, channelId = 'tasks') {
  if (!N || !(await notificationsAllowed())) return false;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data, sound: 'default' },
      trigger: Platform.OS === 'android' ? ({ channelId } as any) : null,
    });
    return true;
  } catch {
    return false;
  }
}

export async function sendTestNotification() {
  if (!(await ensureNotificationSetup())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'UltraLife', body: 'Notifications are working 🎉', sound: 'default' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: 'tasks' },
  });
  return true;
}

async function markTaskDone(date: string, taskId: string) {
  const day = await getDocData<TodoDay>('todos', date);
  if (!day) return;
  await setDocData('todos', date, { ...day, tasks: day.tasks.map((t) => (t.id === taskId ? { ...t, done: true } : t)) });
}

function openScreen(screen?: string, tries = 0) {
  if (!screen) return;
  if (navigationRef.isReady()) navigationRef.navigate('Tabs', { screen });
  else if (tries < 20) setTimeout(() => openScreen(screen, tries + 1), 250);
}

const handled = new Set<string>();

/** Mounted once while signed in: keeps scheduled notifications in sync with your data. */
export function NotificationsManager() {
  const { profile, user } = useAuth();
  const { coords } = useLocation();
  const prefs = notifyPrefs(profile);
  const prefsKey = JSON.stringify(prefs);
  const ready = useRef<Promise<boolean> | null>(null);

  if (!ready.current) ready.current = ensureNotificationSetup();

  // Prayer times: on start, location/settings change and whenever the app comes back.
  useEffect(() => {
    if (!N || !coords || !profile) return;
    const run = () =>
      ready.current!.then(async (ok) => { if (ok) await syncPrayerNotifications(coords, profile.settings.method, profile.settings.madhab, prefs); }).catch((e) => console.warn('prayer notifications', e));
    run();
    const s = AppState.addEventListener('change', (st) => st === 'active' && run());
    return () => s.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coords?.latitude.toFixed(2), coords?.longitude.toFixed(2), coords?.city, profile?.settings.method, profile?.settings.madhab, prefsKey]);

  // To-do deadlines: whenever any to-do list changes.
  useEffect(() => {
    if (!N || !user) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        ready.current!.then(async (ok) => { if (ok) await syncTaskNotifications(prefs.tasks); }).catch((e) => console.warn('task notifications', e));
      }, 700);
    };
    run();
    const unsub = subscribe((topic) => topic === 'todos' && run());
    const s = AppState.addEventListener('change', (st) => st === 'active' && run());
    return () => {
      clearTimeout(timer);
      unsub();
      s.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, prefs.tasks]);

  // Tapping a notification (or its "Mark as done" button).
  useEffect(() => {
    if (!N) return;
    const handle = (resp: NotificationResponse) => {
      const id = resp.notification.request.identifier + resp.notification.date + resp.actionIdentifier;
      if (handled.has(id)) return;
      handled.add(id);
      const data = (resp.notification.request.content.data || {}) as any;
      if (resp.actionIdentifier === 'done' && data.date && data.taskId) markTaskDone(data.date, data.taskId).catch(() => {});
      openScreen(data.screen);
    };
    Notifications.getLastNotificationResponseAsync()
      .then((r) => r && handle(r))
      .catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  }, []);

  // Signing out clears this account's reminders from the phone.
  useEffect(
    () => () => {
      N?.cancelAllScheduledNotificationsAsync().catch(() => {});
    },
    [],
  );

  return null;
}
