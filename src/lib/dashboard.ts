export type WidgetSize = 'small' | 'wide' | 'large';
export type WidgetType = 'today' | 'todo' | 'average' | 'calories' | 'macros' | 'meals' | 'water' | 'prayer' | 'qibla' | 'diary' | 'activity' | 'heart' | 'sleep' | 'stress';
export type WidgetItem = { id: string; type: WidgetType; size: WidgetSize };
export type Slot = { x: number; y: number; w: number; h: number };

/** [columns, rows] each size occupies on the 2-column grid. */
export const SPAN: Record<WidgetSize, [number, number]> = { small: [1, 1], wide: [2, 1], large: [2, 2] };

export const WIDGET_INFO: Record<
  WidgetType,
  { name: string; description: string; icon: string; color: string; sizes: WidgetSize[]; tab: string; dark?: boolean }
> = {
  prayer: { name: 'Next Prayer', description: 'Countdown to the next prayer, plus today’s times when large.', icon: 'moon', color: '#5E5CE6', sizes: ['small', 'wide', 'large'], tab: 'Prayer', dark: true },
  qibla: { name: 'Qibla', description: 'Live compass that turns green when you face the Qibla.', icon: 'compass', color: '#30D158', sizes: ['small', 'wide', 'large'], tab: 'Prayer' },
  todo: { name: 'To-Do', description: 'Today’s progress and upcoming tasks. Tick them off from here.', icon: 'checkmark-circle', color: '#5E5CE6', sizes: ['small', 'wide', 'large'], tab: 'Todo' },
  average: { name: 'To-Do Average', description: 'Your average completion across every day.', icon: 'analytics', color: '#64D2FF', sizes: ['small'], tab: 'Todo' },
  calories: { name: 'Calories', description: 'Calories left today, with macros when larger.', icon: 'flame', color: '#FF9F0A', sizes: ['small', 'wide', 'large'], tab: 'Food' },
  macros: { name: 'Macros', description: 'Protein, carbs and fat against your goals.', icon: 'pie-chart', color: '#30D158', sizes: ['wide'], tab: 'Food' },
  meals: { name: 'Meals', description: 'Breakfast, lunch, dinner and snacks at a glance.', icon: 'restaurant', color: '#30D158', sizes: ['wide'], tab: 'Food' },
  water: { name: 'Water', description: 'Water today with a quick add button.', icon: 'water', color: '#0A84FF', sizes: ['small', 'wide'], tab: 'Food' },
  diary: { name: 'Today’s Thoughts', description: 'Write a quick thought straight into today’s diary.', icon: 'book', color: '#FF9F0A', sizes: ['small', 'wide', 'large'], tab: 'Diary' },
  activity: { name: 'Activity', description: 'Move, exercise and step rings from your smart ring.', icon: 'fitness', color: '#FA114F', sizes: ['small', 'wide', 'large'], tab: 'Fitness' },
  heart: { name: 'Heart Rate', description: 'Resting and latest heart rate, with today’s graph when wide.', icon: 'heart', color: '#FF375F', sizes: ['small', 'wide'], tab: 'Fitness' },
  stress: { name: 'Stress', description: 'Your latest stress level and today’s pattern from the ring.', icon: 'leaf', color: '#30B0C7', sizes: ['small', 'wide'], tab: 'Fitness' },
  sleep: { name: 'Sleep', description: 'Last night’s sleep, score and stages.', icon: 'bed', color: '#7D7AFF', sizes: ['small', 'wide'], tab: 'Fitness' },
  today: { name: 'Today', description: 'The date and what’s left to do.', icon: 'calendar', color: '#FF3B30', sizes: ['small'], tab: 'Todo' },
};

export const DEFAULT_LAYOUT: WidgetItem[] = [
  { id: 'prayer', type: 'prayer', size: 'wide' },
  { id: 'todo', type: 'todo', size: 'small' },
  { id: 'calories', type: 'calories', size: 'small' },
  { id: 'qibla', type: 'qibla', size: 'small' },
  { id: 'water', type: 'water', size: 'small' },
  { id: 'activity', type: 'activity', size: 'wide' },
  { id: 'meals', type: 'meals', size: 'wide' },
  { id: 'diary', type: 'diary', size: 'wide' },
];

export function sanitize(items?: WidgetItem[] | null): WidgetItem[] {
  if (!Array.isArray(items)) return DEFAULT_LAYOUT;
  const seen = new Set<string>();
  return items
    .filter((i) => i && WIDGET_INFO[i.type] && !seen.has(i.id) && seen.add(i.id))
    .map((i) => ({ ...i, size: WIDGET_INFO[i.type].sizes.includes(i.size) ? i.size : WIDGET_INFO[i.type].sizes[0] }));
}

/** Packs widgets into a 2-column grid in order, filling gaps (like the iPhone home screen). */
export function pack(items: WidgetItem[], cellW: number, rowH: number, gap: number) {
  const occ: boolean[][] = [];
  const slots: Record<string, Slot> = {};
  let rows = 0;
  const free = (r: number, c: number) => !occ[r]?.[c];
  for (const it of items) {
    const [cw, rh] = SPAN[it.size];
    let placed = false;
    for (let r = 0; !placed && r < 200; r++) {
      for (let c = 0; c <= 2 - cw && !placed; c++) {
        let ok = true;
        for (let dr = 0; dr < rh && ok; dr++) for (let dc = 0; dc < cw && ok; dc++) if (!free(r + dr, c + dc)) ok = false;
        if (!ok) continue;
        for (let dr = 0; dr < rh; dr++) {
          occ[r + dr] = occ[r + dr] || [];
          for (let dc = 0; dc < cw; dc++) occ[r + dr][c + dc] = true;
        }
        slots[it.id] = { x: c * (cellW + gap), y: r * (rowH + gap), w: cw * cellW + (cw - 1) * gap, h: rh * rowH + (rh - 1) * gap };
        rows = Math.max(rows, r + rh);
        placed = true;
      }
    }
  }
  return { slots, height: rows ? rows * rowH + (rows - 1) * gap : 0 };
}

/** Choose the closest size this widget supports for a dragged [cols, rows]. */
export function sizeFor(type: WidgetType, cols: number, rows: number): WidgetSize {
  const want: WidgetSize = cols === 1 && rows === 1 ? 'small' : rows === 2 ? 'large' : 'wide';
  const allowed = WIDGET_INFO[type].sizes;
  if (allowed.includes(want)) return want;
  const order: WidgetSize[] = want === 'large' ? ['wide', 'small'] : want === 'wide' ? ['small', 'large'] : ['wide', 'large'];
  return order.find((s) => allowed.includes(s)) ?? allowed[0];
}
