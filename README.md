# UltraLife

An all‑in‑one productivity app: **Dashboard, To‑Do, Diary, Prayer times + Qibla, and Food log**, with email/password accounts that sync across phones.

Built with **Expo (React Native)** so you can test it instantly on your phone, then turn it into an **APK** — all for free.

**Current version: Prototype 2 (v0.2.0)** — the "Pebble" redesign. The first prototype is kept unchanged on the `prototype/v0.1` branch.

### What's new in Prototype 2
- **Pebble design system** — soft lilac canvas, chunky Bricolage Grotesque headlines, Plus Jakarta Sans text, DM Mono for ticking numbers, Noto Naskh Arabic prayer names (theme in `src/theme.ts`).
- **Bouncy, tactile motion** — widgets squash in the direction you drag them and snap with a jelly spring; small widgets float like bubbles; ticking a task pops it into droplets; rings fill like liquid.
- **Floating tab bar** with a gooey bubble that slides and stretches between tabs.
- **Editable dashboard** — tap **Edit** (or hold any widget) to add (+), remove (⊖), move and resize (⤢) widgets.
- **Still-water Prayer screen** — calm emerald countdown, Arabic names, and a Qibla *spirit level*: the bubble floats towards the Kaaba and settles under the notch when you face it.
- **Over-target is the only red** — over-goal rings turn red, get a diagonal hatch and wobble.
- **Ring pairing ("Folio" sequence)** — the ring is sketched as line art while searching, colour washes in once connected, each setup step gets a hand-drawn tick, then a quiet banner.

---

## 1. Test it on your phone today (≈10 minutes)

You need a computer with **Node.js LTS** (https://nodejs.org) and an Android phone with **Expo Go** (Play Store).

```bash
cd UltraLife
npm install
npx expo install --fix     # aligns every package with the installed Expo version
npx expo start
```

Scan the QR code with Expo Go. The app opens on your phone and reloads as you change code.

> If bundling fails (e.g. "Cannot read properties of undefined (reading 'transformFile')"), do a clean reinstall:
> delete the `node_modules` folder and `package-lock.json`, then run `npm install`, `npx expo install --fix`, `npx expo start -c`.
>
> If Expo Go says the project uses an unsupported SDK, upgrade with
> `npx expo install expo@latest && npx expo install --fix`, then `npx expo start -c`.

Until you add Firebase keys (step 2) the app runs in **test mode**: sign‑up works, but accounts and data live on that phone only. Everything else is fully usable.

---

## 2. Free cloud accounts & sync (Firebase "Spark" plan — no card needed)

1. Go to https://console.firebase.google.com → **Add project** → name it `UltraLife` (Analytics optional).
2. **Build → Authentication → Get started → Email/Password → Enable.**
3. **Build → Firestore Database → Create database** → *Production mode* → location `europe-west2 (London)`.
4. In Firestore open the **Rules** tab, replace everything with the contents of `firestore.rules`, and press **Publish**.
5. **Project settings (⚙︎) → Your apps → Web (`</>`)** → register an app called `UltraLife`. Firebase shows a `firebaseConfig` block.
6. Copy `.env.example` to `.env` and paste each value:
   ```
   EXPO_PUBLIC_FIREBASE_API_KEY=AIza...
   EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=ultralife-xxxx.firebaseapp.com
   EXPO_PUBLIC_FIREBASE_PROJECT_ID=ultralife-xxxx
   EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=ultralife-xxxx.firebasestorage.app
   EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=1234567890
   EXPO_PUBLIC_FIREBASE_APP_ID=1:1234567890:web:abc123
   ```
7. Restart with `npx expo start -c`. The "test mode" banner disappears — accounts now work on any phone.

**Forgot password** emails are sent by Firebase automatically (customise them under Authentication → Templates).

### Admin account
Sign up with **aymanpasha18@gmail.com**. A verification email is sent — open the link, then in the app go to **Settings → Verify email**. You'll see an **ADMIN** badge and an **Admin panel** (all users, sign‑up dates). The Firestore rules only grant admin access to that email once it's verified, so nobody else can claim it.

The free plan comfortably covers personal use (tens of thousands of reads/writes per day).

---

## 3. Build the APK (free with Expo EAS)

```bash
npm install -g eas-cli
eas login          # free Expo account at expo.dev
eas init           # links the project (first time only)
npm run build:apk  # = eas build -p android --profile preview
```

The build runs in Expo's cloud (~10–15 min) and gives you a link/QR to download the APK (Prototype 2 is version 0.2.0, versionCode 2) — install it on any Android phone (allow "install unknown apps"). Your `.env` keys are included automatically (see `.easignore`). The free Expo plan includes a monthly allowance of builds.

For the Google Play Store later, use `eas build -p android --profile production` (creates an `.aab`).

---

## What's in each section

**Dashboard** – an iPhone‑style widget home screen. **Hold any widget** to enter edit mode (widgets jiggle), then:
drag to move (others slide out of the way and snap into the grid), drag or tap the blue ⤢ corner to resize (small / wide / large), tap ⊖ to remove, and **+** to add widgets. Tap **Done** to save — your layout syncs with your account.
Widgets: Next Prayer, Qibla (live), To‑Do (tick tasks off from the widget), To‑Do Average, Calories, Macros, Meals, Water (quick add), Today’s Thoughts, Today.

**To‑Do** – today's date at the top, browse/plan any day from 01/01/2026. Tap ⏰ (or tap any task) to set a **“must be done by” time** and a reminder (5 min–1 hr before). If the task isn’t ticked off by then you get a notification; ticking it off cancels it. Overdue tasks turn red. Unfinished tasks roll over keeping their deadline time.

**Diary** – rich text (bold, italic, underline, font, size, colour, lists, undo/redo), multiple pages per day, every day back to 01/01/2026, autosave.

**Prayer** – Fajr, Sunrise, Zuhr, Asr, Maghrib, Isha for your location (works offline), Madhab + method, countdown, any date. **Bell per prayer** to turn its notification on/off. Fluid **Qibla compass** (60 fps, motion sensor + true‑north heading) that glows green inside the Qibla window.

**Food** – MyFitnessPal‑style log with meal/macro/water rings (red when over), Open Food Facts search, custom foods, goals and history.

**Notifications** (Settings → Notifications) – prayer times (optionally 10/15/30 min before), to‑do deadlines, and a test button. They're scheduled on the phone, so they arrive even when the app is closed; prayer alerts are scheduled 7 days ahead and refreshed each time you open the app. Tapping one opens the right screen; to‑do alerts have a **Mark as done** button.

> In Expo Go you may see a red "expo-notifications … Expo Go" warning — that's about *remote push* (not used here). Local notifications work, and work best in the installed APK.

---

## Updating an existing copy

Copy the new files over your existing `UltraLife` folder (keep your `.env`), then:

```
npx expo install react-native-reanimated react-native-worklets react-native-gesture-handler expo-notifications expo-sensors @react-native-community/datetimepicker
npx expo install --fix
npx expo start -c
```

Rebuild the APK afterwards (`eas build -p android --profile preview`) — new native modules (notifications, motion sensors) need a fresh build.

---

## Fitness & smart ring

UltraLife works with budget smart rings that use the Colmi firmware: **Colmi R02, R03, R06, R09, R10** and most rings that pair with the **QRing** app.

**Steps and health without a ring**
- **Phone step counter** – on Android a small native module reads the phone's hardware step counter about every 15 minutes in the background (Android's WorkManager), so steps are counted all day even with the app closed; on iPhone steps come from Core Motion. Asked for once ("Physical activity" permission).
- **Health Connect (Android)** – tap **Connect** on the Fitness tab to bring in steps, heart rate, resting heart rate, HRV, blood oxygen and sleep from Samsung Health, Google Fit, Fitbit, Galaxy Watch and others.
- Sources are combined hour by hour, so wearing Flow 1 and carrying your phone never double counts. Heart rate and sleep prefer the ring, then Health Connect.

**Fitness tab**
- **Activity hero** – live step count, Move / Exercise / Steps rings, distance, a step-goal streak and where the steps came from; steps by hour.
- **Heart** – resting / average / range for the day with a graph (the ring records every 5 minutes), plus on-demand **heart rate, SpO₂ and HRV** readings.
- **Stress** – the ring checks every 30 minutes (1–100: relaxed, normal, medium, high), shown as today’s pattern, the day average and time spent in each level, plus an on-demand **Stress** reading. It’s estimated from heart-rate variability: no ring can measure cortisol.
- **Sleep** – last night’s duration, a sleep score, and deep / light / REM / awake stages.
- **Workouts** – log one afterwards, or tap **Start Workout** for a live timer (keeps time even if the phone sleeps) with steps and pace from the phone, heart rate from the ring, heart-rate zones and calories (uses your age, weight and sex from Goals & Profile when set). Hold a workout to delete it.
- **Last 7 days** – weekly workout goal, step chart against your goal, average sleep and resting HR.
- **Weight** – log weigh-ins and track them against your goal weight.
- **Edit Fitness Goals** – steps, move calories, exercise minutes, sleep hours, workouts per week.

Dashboard widgets: **Activity**, **Heart Rate**, **Stress** and **Sleep** (hold the dashboard → **+**).

**Recommended ring:** Yawell R03 (Shenzhen Yawell Intelligent Technology, on Alibaba) – QRing firmware with stress, HRV, SpO₂ and sleep, around $11–12 with a minimum order of 2. When ordering, confirm with the supplier that it ships with the **QRing** app – that firmware is what UltraLife talks to.

**Pairing your ring**
1. Close the QRing app (or any other app the ring is connected to) – a ring can only talk to one app at a time.
2. Fitness tab → **Add ring** (top right) → **Scan for Rings** → tap your ring (usually named `R02_xxxx`).
3. UltraLife sets the ring’s clock, turns on all-day heart-rate/SpO₂/HRV/stress recording and syncs the last 7 days. After that it syncs automatically whenever you open the app (at most every 10 minutes), or tap **Sync Now**.

**Pairing experience** – after you tap your ring, an AirPods-style card animates through *Connecting → Paired → Setting up → Syncing → Ready to go*, with a progress ring, a setup checklist and haptics. When it's ready you get a **"Ring connected"** notification (or an in-app banner where notifications aren't available, e.g. Expo Go).

**Demo ring (no hardware needed)** – Fitness tab → **Add ring** → **Try the demo ring** (or "No ring yet? Try the demo ring" under the scan button). It simulates a Colmi R03 called `R03_D3M0` that speaks the real ring protocol: pairing, 7 days of steps/heart rate/HRV/stress/sleep, live steps, on-demand readings and live workouts all run through exactly the same code as a real ring. Works in Expo Go. Turn it off from the ring sheet.

**Where it works**
- **Android APK** – everything. Rebuild the APK after this update (`eas build -p android --profile preview`).
- **Expo Go (Android or iPhone)** – the Fitness tab, workouts, weight and goals work; connecting the ring needs the installed app, because Bluetooth is native code Expo Go doesn’t include.
- **iPhone** – connecting the ring needs a native iOS build, which requires the Apple Developer Program (£79/year).

Ring data is stored per day in `users/{uid}/fitness/{YYYY-MM-DD}` and syncs across your phones with your account. The Bluetooth protocol (`src/lib/ring/protocol.ts`) is an independent implementation of the ring's command format, as documented by the Gadgetbridge and colmi_r02_client projects.

---

## Project structure

```
App.tsx                    navigation (tabs + screens), auth gate
src/theme.ts               Apple-style colours (light & dark), type scale, ring colours
src/lib/
  firebase.ts              Firebase init (falls back to test mode without keys)
  auth.tsx                 sign in / up / reset, admin role
  data.ts                  storage API (Firestore or on-device) + live hooks
  todo.ts diary.ts food.ts foods.ts prayer.ts   feature logic
  heading.ts               fused 60 fps compass heading
  notifications.ts         local notifications (prayers, task deadlines)
  dashboard.ts             widget catalogue + grid packing
  fitness.ts               fitness goals, workouts, step/HR/sleep summaries
  ring/                    smart ring Bluetooth: protocol, connection, sync, live readings, demo ring
src/components/            Ring, Compass, WidgetGrid + widgets, RichEditor, DateBar, TimeField, UI kit (sheets, segmented, large titles)
src/screens/               Dashboard, fitness/ (Fitness, live Workout), To-Do, Diary, Prayer, food/*, auth/*, Settings/Admin
firestore.rules            security rules (users see only their own data; admin can read all)
```

Data lives at `users/{uid}/{todos|diary|food|weights|library}/{YYYY-MM-DD}`.
