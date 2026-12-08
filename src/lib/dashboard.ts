export type WidgetSize = 'small' | 'strip' | 'wide' | 'large';
export type WidgetType = 'today' | 'todo' | 'average' | 'calories' | 'macros' | 'meals' | 'water' | 'prayer' | 'qibla' | 'diary' | 'activity' | 'heart' | 'sleep' | 'stress' | 'steps' | 'rings' | 'workout' | 'week';
export type WidgetItem = { id: string; type: WidgetType; size: WidgetSize };
export type Slot = { x: number; y: number; w: number; h: number };

/**
 * Pebble grid: 3 columns, rows in half-cell units.
 *  small = a round bubble (1 column), strip = a full-width pill,
 *  wide = a full-width slab, large = a tall slab.
 */
export const COLS = 3;
export const SPAN: Record<WidgetSize, [number, number]> = { small: [1, 2], strip: [3, 2], wide: [3, 3], large: [3, 5] };

export const WIDGET_INFO: Record<
  WidgetType,
  { name: string; description: string; icon: string; color: string; sizes: WidgetSize[]; tab: string; dark?: boolean; bubble?: string }
> = {
  prayer: { name: 'Next Prayer', description: 'Countdown to the next prayer, plus today’s times when large.', icon: 'moon', color: '#1E7F68', sizes: ['strip', 'wide'], tab: 'Prayer', dark: true },
  qibla: { name: 'Qibla', description: 'Live compass that turns green when you face the Qibla.', icon: 'compass', color: '#1E7F68', sizes: ['small', 'wide'], tab: 'Prayer' },
  todo: { name: 'To-Do', description: 'Today’s progress and upcoming tasks. Tick them off from here.', icon: 'checkmark-circle', color: '#6C4CF5', sizes: ['small', 'wide', 'large'], tab: 'Todo' },
  average: { name: 'To-Do Average', description: 'Your average completion across every day.', icon: 'analytics', color: '#0A84C2', sizes: ['small'], tab: 'Todo' },
  calories: { name: 'Calories', description: 'Calories left today, with macros when larger.', icon: 'flame', color: '#D9790B', sizes: ['small', 'wide'], tab: 'Food' },
  macros: { name: 'Macros', description: 'Protein, carbs and fat against your goals.', icon: 'pie-chart', color: '#14965C', sizes: ['strip'], tab: 'Food' },
  meals: { name: 'Meals', description: 'Breakfast, lunch, dinner and snacks at a glance.', icon: 'restaurant', color: '#14965C', sizes: ['strip', 'wide'], tab: 'Food' },
  water: { name: 'Water', description: 'Water today with a quick add button.', icon: 'water', color: '#0A84C2', sizes: ['small', 'strip'], tab: 'Food' },
  diary: { name: 'Today’s Thoughts', description: 'Write a quick thought straight into today’s diary.', icon: 'book', color: '#C2410C', sizes: ['strip', 'wide'], tab: 'Diary' },
  steps: { name: 'Steps', description: 'Live step count from your phone or Flow 1, distance and calories. Large shows steps by hour.', icon: 'footsteps', color: '#38B6FF', sizes: ['small', 'wide', 'large'], tab: 'Fitness', bubble: '#38B6FF' },
  rings: { name: 'Activity Rings', description: 'Move, exercise and step goals as three rings.', icon: 'aperture', color: '#FF8A3D', sizes: ['small', 'wide'], tab: 'Fitness' },
  workout: { name: 'Workout', description: 'Start a workout in one tap and see this week’s sessions.', icon: 'barbell', color: '#FF9F0A', sizes: ['strip', 'wide'], tab: 'Fitness' },
  week: { name: 'Step Week', description: 'The last 7 days of steps against your goal, with your streak.', icon: 'stats-chart', color: '#38B6FF', sizes: ['wide'], tab: 'Fitness' },
  activity: { name: 'Activity', description: 'Move, exercise and step bars.', icon: 'fitness', color: '#E8682A', sizes: ['small', 'wide'], tab: 'Fitness', bubble: '#38B6FF' },
  heart: { name: 'Heart Rate', description: 'Resting and latest heart rate, with today’s graph when wide.', icon: 'heart', color: '#E8682A', sizes: ['small', 'wide'], tab: 'Fitness' },
  stress: { name: 'Stress', description: 'Your latest stress level and today’s pattern from the ring.', icon: 'leaf', color: '#0A84C2', sizes: ['small', 'wide'], tab: 'Fitness' },
  sleep: { name: 'Sleep', description: 'Last night’s sleep, score and stages.', icon: 'bed', color: '#6C4CF5', sizes: ['small', 'wide'], tab: 'Fitness' },
  today: { name: 'Today', description: 'The date and what’s left to do.', icon: 'calendar', color: '#6C4CF5', sizes: ['small'], tab: 'Todo' },
};

export const DEFAULT_LAYOUT: WidgetItem[] = [
  { id: 'steps', type: 'steps', size: 'wide' },
  { id: 'rings', type: 'rings', size: 'small' },
  { id: 'heart', type: 'heart', size: 'small' },
  { id: 'sleep', type: 'sleep', size: 'small' },
  { id: 'workout', type: 'workout', size: 'strip' },
  { id: 'prayer', type: 'prayer', size: 'strip' },
  { id: 'todo', type: 'todo', size: 'wide' },
  { id: 'week', type: 'week', size: 'wide' },
  { id: 'calories', type: 'calories', size: 'wide' },
  { id: 'qibla', type: 'qibla', size: 'small' },
  { id: 'water', type: 'water', size: 'small' },
  { id: 'stress', type: 'stress', size: 'small' },
  { id: 'diary', type: 'diary', size: 'strip' },
];

/** Version 3 made the dashboard fitness-first. Older saved layouts get the new fitness widgets added once. */
export const LAYOUT_VERSION = 3;
export function migrateLayout(items: WidgetItem[], version = 2): WidgetItem[] {
  if (version >= LAYOUT_VERSION) return items;
  const has = new Set(items.map((i) => i.type));
  const top: WidgetItem[] = [];
  if (!has.has('steps')) top.push({ id: 'steps', type: 'steps', size: 'wide' });
  if (!has.has('workout')) top.push({ id: 'workout', type: 'workout', size: 'strip' });
  const out = [...top, ...items];
  if (!has.has('week')) out.push({ id: 'week', type: 'week', size: 'wide' });
  return out;
}

export function sanitize(items?: WidgetItem[] | null): WidgetItem[] {
  if (!Array.isArray(items)) return DEFAULT_LAYOUT;
  const seen = new Set<string>();
  return items
    .filter((i) => i && WIDGET_INFO[i.type] && !seen.has(i.id) && seen.add(i.id))
    .map((i) => ({ ...i, size: WIDGET_INFO[i.type].sizes.includes(i.size) ? i.size : WIDGET_INFO[i.type].sizes[0] }));
}

/** Packs widgets into the 3-column grid in order, filling gaps (like the iPhone home screen). */
export function pack(items: WidgetItem[], cellW: number, unitH: number, gap: number) {
  const occ: boolean[][] = [];
  const slots: Record<string, Slot> = {};
  let rows = 0;
  const free = (r: number, c: number) => !occ[r]?.[c];
  for (const it of items) {
    const [cw, rh] = SPAN[it.size];
    let placed = false;
    for (let r = 0; !placed && r < 400; r++) {
      for (let c = 0; c <= COLS - cw && !placed; c++) {
        let ok = true;
        for (let dr = 0; dr < rh && ok; dr++) for (let dc = 0; dc < cw && ok; dc++) if (!free(r + dr, c + dc)) ok = false;
        if (!ok) continue;
        for (let dr = 0; dr < rh; dr++) {
          occ[r + dr] = occ[r + dr] || [];
          for (let dc = 0; dc < cw; dc++) occ[r + dr][c + dc] = true;
        }
        slots[it.id] = { x: c * (cellW + gap), y: r * (unitH + gap), w: cw * cellW + (cw - 1) * gap, h: rh * unitH + (rh - 1) * gap };
        rows = Math.max(rows, r + rh);
        placed = true;
      }
    }
  }
  return { slots, height: rows ? rows * unitH + (rows - 1) * gap : 0 };
}

const ORDER: WidgetSize[] = ['small', 'strip', 'wide', 'large'];

/** Choose the closest size this widget supports for a dragged [cols, row-units]. */
export function sizeFor(type: WidgetType, cols: number, units: number): WidgetSize {
  const want: WidgetSize = cols === 1 ? 'small' : units <= 2 ? 'strip' : units <= 3 ? 'wide' : 'large';
  const allowed = WIDGET_INFO[type].sizes;
  if (allowed.includes(want)) return want;
  const wi = ORDER.indexOf(want);
  return [...allowed].sort((a, b) => Math.abs(ORDER.indexOf(a) - wi) - Math.abs(ORDER.indexOf(b) - wi))[0];
}
