export type Role = 'user' | 'admin';
export type Madhab = 'shafi' | 'hanafi';
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snacks';
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner', 'snacks'];

export type CalcMethodId =
  | 'MoonsightingCommittee'
  | 'MuslimWorldLeague'
  | 'NorthAmerica'
  | 'Egyptian'
  | 'Karachi'
  | 'UmmAlQura'
  | 'Dubai'
  | 'Turkey'
  | 'Singapore';

export type Profile = {
  uid: string;
  name: string;
  email: string;
  role: Role;
  createdAt: number;
  settings: {
    rollover: boolean;          // carry unfinished tasks to the next day
    madhab: Madhab;
    method: CalcMethodId;
    qiblaTolerance: number;     // degrees either side of the Qibla bearing
    notify?: Partial<NotifyPrefs>;
  };
  body: {
    weightKg?: number;
    heightCm?: number;
    goalWeightKg?: number;
    age?: number;
    sex?: 'male' | 'female';
    activity?: 'sedentary' | 'light' | 'moderate' | 'active' | 'very';
  };
  fitnessGoals?: { steps: number; activeKcal: number; activeMin: number; sleepHours: number; workoutsPerWeek: number };
  goals: {
    calories: number;
    protein: number;   // g
    carbs: number;     // g
    fat: number;       // g
    waterMl: number;
    mealSplit: Record<Meal, number>; // % of calories per meal, totals 100
  };
};

export const defaultProfile = (uid: string, email: string, name: string, role: Role): Profile => ({
  uid,
  email,
  name,
  role,
  createdAt: Date.now(),
  settings: { rollover: true, madhab: 'hanafi', method: 'MoonsightingCommittee', qiblaTolerance: 4 },
  body: {},
  goals: {
    calories: 2000,
    protein: 130,
    carbs: 220,
    fat: 65,
    waterMl: 2000,
    mealSplit: { breakfast: 25, lunch: 30, dinner: 35, snacks: 10 },
  },
});

export type PrayerKey = 'Fajr' | 'Zuhr' | 'Asr' | 'Maghrib' | 'Isha';

export type NotifyPrefs = {
  prayersOn: boolean;
  prayers: Record<PrayerKey, boolean>;
  prayerBefore: number; // minutes; 0 = only at the prayer time
  tasks: boolean;
};

export const defaultNotify: NotifyPrefs = {
  prayersOn: true,
  prayers: { Fajr: true, Zuhr: true, Asr: true, Maghrib: true, Isha: true },
  prayerBefore: 0,
  tasks: true,
};

export function notifyPrefs(p?: { settings: { notify?: Partial<NotifyPrefs> } } | null): NotifyPrefs {
  const n = p?.settings.notify ?? {};
  return { ...defaultNotify, ...n, prayers: { ...defaultNotify.prayers, ...(n.prayers ?? {}) } };
}

export type Task = {
  id: string;
  title: string;
  done: boolean;
  due?: string;          // 'HH:MM' on the list's date — must be done by then
  remind?: number;       // minutes before `due` to send a reminder (0/undefined = none)
  rollover: boolean;     // this task may roll over if unfinished
  rolledFrom?: string;   // date key it came from
  createdAt: number;
};

export type TodoDay = {
  date: string;
  tasks: Task[];
  rolloverChecked?: boolean;
};

export type DiaryPage = { id: string; html: string; updatedAt: number };
export type DiaryDay = { date: string; pages: DiaryPage[] };

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number; fibre?: number; sugar?: number; salt?: number };

export type FoodItem = {
  id: string;
  name: string;
  brand?: string;
  per100: Nutrients;          // values per 100 g / 100 ml
  servingGrams?: number;      // one typical serving
  servingLabel?: string;      // e.g. "1 slice (36 g)"
  source: 'builtin' | 'openfoodfacts' | 'custom';
  barcode?: string;
};

export type FoodEntry = {
  id: string;
  meal: Meal;
  food: FoodItem;
  grams: number;
  createdAt: number;
};

export type FoodDay = {
  date: string;
  entries: FoodEntry[];
  waterMl: number;
};

export type WeightEntry = { date: string; kg: number };
