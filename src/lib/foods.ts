import type { FoodEntry, FoodItem, Meal, Nutrients } from './types';

/**
 * Food database:
 *  1. A built-in list of common whole foods (instant, works offline).
 *  2. Open Food Facts — a free, open database of 3M+ packaged products with barcodes.
 * Values are per 100 g (or 100 ml for drinks).
 */

type Row = [name: string, kcal: number, protein: number, carbs: number, fat: number, servingG: number, servingLabel: string];

const BUILTIN: Row[] = [
  ['Egg, boiled', 155, 12.6, 1.1, 10.6, 50, '1 large egg'],
  ['Egg, fried', 196, 13.6, 0.8, 15.3, 46, '1 egg'],
  ['Scrambled eggs', 149, 10, 1.6, 11, 120, '2 eggs'],
  ['Porridge oats, dry', 375, 11, 60, 8, 40, '40 g portion'],
  ['Porridge made with semi-skimmed milk', 92, 4.1, 13, 2.6, 250, '1 bowl'],
  ['Weetabix', 362, 12, 69, 2, 37.5, '2 biscuits'],
  ['Cornflakes', 378, 7, 84, 0.9, 30, '30 g bowl'],
  ['Granola', 450, 10, 60, 18, 45, '45 g bowl'],
  ['White bread', 245, 9, 46, 2, 36, '1 slice'],
  ['Wholemeal bread', 230, 10, 39, 2.5, 36, '1 slice'],
  ['Toast with butter', 330, 7.5, 40, 15, 42, '1 slice'],
  ['Bagel, plain', 257, 10, 50, 1.6, 85, '1 bagel'],
  ['Croissant', 406, 8, 46, 21, 60, '1 croissant'],
  ['Chapati / roti', 297, 9, 50, 7.5, 40, '1 chapati'],
  ['Naan bread', 290, 9, 50, 5.5, 130, '1 naan'],
  ['Pitta bread', 265, 9, 55, 1.2, 60, '1 pitta'],
  ['Tortilla wrap', 310, 8.5, 52, 7.5, 62, '1 wrap'],
  ['White rice, cooked', 130, 2.7, 28, 0.3, 180, '1 cup'],
  ['Basmati rice, cooked', 121, 3.5, 25, 0.4, 180, '1 cup'],
  ['Brown rice, cooked', 123, 2.7, 26, 1, 180, '1 cup'],
  ['Pasta, cooked', 158, 5.8, 31, 0.9, 180, '1 portion'],
  ['Spaghetti bolognese', 140, 7.5, 16, 5, 350, '1 plate'],
  ['Jacket potato', 93, 2.5, 21, 0.1, 220, '1 medium'],
  ['Chips (fries)', 312, 3.4, 41, 15, 150, '1 portion'],
  ['Mashed potato', 106, 1.9, 16, 4, 180, '1 portion'],
  ['Sweet potato, baked', 90, 2, 21, 0.2, 150, '1 medium'],
  ['Chicken breast, grilled', 165, 31, 0, 3.6, 150, '1 breast'],
  ['Chicken thigh, roasted', 209, 26, 0, 10.9, 100, '1 thigh'],
  ['Chicken curry', 145, 12, 6, 8, 300, '1 portion'],
  ['Chicken tikka masala', 160, 11, 7, 10, 350, '1 portion'],
  ['Lamb, roast', 258, 25, 0, 17, 120, '1 portion'],
  ['Lamb biryani', 175, 9, 20, 6.5, 400, '1 plate'],
  ['Beef mince, cooked (5% fat)', 175, 26, 0, 7.5, 125, '1 portion'],
  ['Beef steak, grilled', 217, 26, 0, 12, 200, '1 steak'],
  ['Beef burger (patty)', 254, 20, 3, 18, 113, '1 quarter pounder'],
  ['Salmon fillet, baked', 206, 22, 0, 13, 130, '1 fillet'],
  ['Tuna, tinned in spring water', 109, 25, 0, 1, 112, '1 tin, drained'],
  ['Cod, baked', 105, 23, 0, 0.9, 140, '1 fillet'],
  ['Fish and chips', 230, 9, 22, 12, 450, '1 portion'],
  ['Prawns, cooked', 99, 24, 0.2, 0.3, 100, '100 g'],
  ['Lentil dhal', 116, 7, 16, 2.5, 250, '1 bowl'],
  ['Chickpeas, tinned', 139, 7.2, 19, 2.9, 120, '½ tin'],
  ['Baked beans', 80, 4.7, 12.5, 0.4, 207, '½ tin'],
  ['Tofu, firm', 144, 15.6, 2.3, 8.7, 100, '100 g'],
  ['Hummus', 280, 7, 13, 22, 30, '2 tbsp'],
  ['Falafel', 333, 13, 32, 18, 17, '1 falafel'],
  ['Cheddar cheese', 416, 25, 0.1, 35, 30, '1 slice'],
  ['Mozzarella', 280, 22, 2, 20, 30, '30 g'],
  ['Greek yoghurt, 0% fat', 57, 10, 3.6, 0.2, 170, '1 pot'],
  ['Greek yoghurt, full fat', 133, 5.7, 4.6, 10.2, 150, '1 pot'],
  ['Milk, semi-skimmed', 47, 3.5, 4.8, 1.7, 200, '1 glass (200 ml)'],
  ['Milk, whole', 64, 3.4, 4.7, 3.6, 200, '1 glass (200 ml)'],
  ['Butter', 717, 0.9, 0.1, 81, 10, '1 tsp'],
  ['Olive oil', 884, 0, 0, 100, 13.5, '1 tbsp'],
  ['Peanut butter', 597, 25, 13, 50, 16, '1 tbsp'],
  ['Almonds', 579, 21, 22, 50, 28, 'small handful'],
  ['Mixed nuts', 607, 20, 21, 54, 30, 'handful'],
  ['Dates (Medjool)', 277, 1.8, 75, 0.2, 24, '1 date'],
  ['Banana', 89, 1.1, 23, 0.3, 118, '1 medium'],
  ['Apple', 52, 0.3, 14, 0.2, 182, '1 medium'],
  ['Orange', 47, 0.9, 12, 0.1, 140, '1 medium'],
  ['Strawberries', 32, 0.7, 7.7, 0.3, 150, '1 cup'],
  ['Blueberries', 57, 0.7, 14.5, 0.3, 80, '1 portion'],
  ['Grapes', 69, 0.7, 18, 0.2, 80, '1 portion'],
  ['Avocado', 160, 2, 8.5, 14.7, 75, '½ avocado'],
  ['Broccoli, boiled', 35, 2.4, 7.2, 0.4, 80, '1 portion'],
  ['Spinach, raw', 23, 2.9, 3.6, 0.4, 30, '1 handful'],
  ['Mixed salad', 17, 1.2, 3.3, 0.2, 80, '1 bowl'],
  ['Carrots, boiled', 35, 0.8, 8.2, 0.2, 80, '1 portion'],
  ['Peas, boiled', 84, 5.4, 15.6, 0.2, 80, '1 portion'],
  ['Tomato', 18, 0.9, 3.9, 0.2, 123, '1 medium'],
  ['Cucumber', 15, 0.7, 3.6, 0.1, 100, '¼ cucumber'],
  ['Pizza, margherita', 266, 11, 33, 10, 107, '1 slice'],
  ['Chicken burger', 250, 13, 25, 11, 200, '1 burger'],
  ['Doner kebab in pitta', 215, 12, 19, 10, 400, '1 kebab'],
  ['Samosa, vegetable', 262, 4.6, 30, 14, 60, '1 samosa'],
  ['Sandwich, chicken salad', 200, 11, 22, 7, 200, '1 sandwich'],
  ['Protein bar', 360, 30, 35, 12, 60, '1 bar'],
  ['Whey protein powder', 400, 78, 8, 6, 30, '1 scoop'],
  ['Milk chocolate', 535, 7.7, 59, 30, 45, '1 bar'],
  ['Crisps', 536, 6.5, 53, 34, 25, '1 bag'],
  ['Digestive biscuit', 480, 7, 63, 21, 15, '1 biscuit'],
  ['Cake, sponge', 380, 5, 52, 17, 70, '1 slice'],
  ['Ice cream, vanilla', 207, 3.5, 24, 11, 60, '1 scoop'],
  ['Orange juice', 45, 0.7, 10.4, 0.2, 250, '1 glass'],
  ['Cola', 42, 0, 10.6, 0, 330, '1 can'],
  ['Tea with milk', 7, 0.4, 0.6, 0.3, 250, '1 mug'],
  ['Coffee, latte', 56, 3.4, 5, 2.4, 350, '1 regular'],
  ['Honey', 304, 0.3, 82, 0, 21, '1 tbsp'],
  ['Sugar', 400, 0, 100, 0, 4, '1 tsp'],
];

export const BUILTIN_FOODS: FoodItem[] = BUILTIN.map(([name, kcal, protein, carbs, fat, g, label], i) => ({
  id: `b${i}`,
  name,
  per100: { kcal, protein, carbs, fat },
  servingGrams: g,
  servingLabel: label,
  source: 'builtin',
}));

export function searchBuiltin(q: string): FoodItem[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return BUILTIN_FOODS.filter((f) => words.every((w) => f.name.toLowerCase().includes(w))).slice(0, 20);
}

/* ---------- Open Food Facts ---------- */

const OFF_FIELDS = 'code,product_name,product_name_en,brands,nutriments,serving_size,serving_quantity';
const headers = { 'User-Agent': 'UltraLife/1.0 (mobile app)' };

function fromOFF(p: any): FoodItem | null {
  const n = p?.nutriments || {};
  const name = (p.product_name_en || p.product_name || '').trim();
  let kcal = Number(n['energy-kcal_100g']);
  if (!isFinite(kcal) || kcal <= 0) {
    const kj = Number(n['energy_100g'] ?? n['energy-kj_100g']);
    kcal = isFinite(kj) ? kj / 4.184 : NaN;
  }
  if (!name || !isFinite(kcal)) return null;
  const num = (v: any) => (isFinite(Number(v)) ? Number(v) : 0);
  const sq = num(p.serving_quantity);
  return {
    id: `off_${p.code}`,
    name,
    brand: (p.brands || '').split(',')[0]?.trim() || undefined,
    per100: {
      kcal: Math.round(kcal),
      protein: num(n.proteins_100g),
      carbs: num(n.carbohydrates_100g),
      fat: num(n.fat_100g),
      fibre: num(n.fiber_100g),
      sugar: num(n.sugars_100g),
      salt: num(n.salt_100g),
    },
    servingGrams: sq > 0 ? sq : undefined,
    servingLabel: p.serving_size || undefined,
    source: 'openfoodfacts',
    barcode: p.code,
  };
}

export async function searchOnline(q: string, signal?: AbortSignal): Promise<FoodItem[]> {
  const url =
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}` +
    `&search_simple=1&action=process&json=1&page_size=30&sort_by=unique_scans_n&fields=${OFF_FIELDS}`;
  const res = await fetch(url, { headers, signal });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const json = await res.json();
  return (json.products || []).map(fromOFF).filter(Boolean) as FoodItem[];
}

export async function lookupBarcode(code: string): Promise<FoodItem | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`, { headers });
  if (!res.ok) return null;
  const json = await res.json();
  if (json.status !== 1 || !json.product) return null;
  return fromOFF({ ...json.product, code });
}

/* ---------- maths ---------- */

export function scale(per100: Nutrients, grams: number): Nutrients {
  const f = grams / 100;
  return {
    kcal: per100.kcal * f,
    protein: per100.protein * f,
    carbs: per100.carbs * f,
    fat: per100.fat * f,
  };
}

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

export function sum(entries: FoodEntry[], meal?: Meal): Nutrients {
  return entries
    .filter((e) => !meal || e.meal === meal)
    .reduce((acc, e) => {
      const n = scale(e.food.per100, e.grams);
      return { kcal: acc.kcal + n.kcal, protein: acc.protein + n.protein, carbs: acc.carbs + n.carbs, fat: acc.fat + n.fat };
    }, { ...ZERO });
}

/** Mifflin–St Jeor estimate of daily calories, adjusted for activity and goal. */
export function suggestCalories(body: {
  weightKg?: number;
  heightCm?: number;
  age?: number;
  sex?: 'male' | 'female';
  activity?: string;
  goalWeightKg?: number;
}): number | null {
  const { weightKg: w, heightCm: h, age: a, sex } = body;
  if (!w || !h || !a || !sex) return null;
  const bmr = 10 * w + 6.25 * h - 5 * a + (sex === 'male' ? 5 : -161);
  const mult: Record<string, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very: 1.9 };
  let tdee = bmr * (mult[body.activity || 'light'] ?? 1.375);
  if (body.goalWeightKg && body.goalWeightKg < w - 0.5) tdee -= 500; // ~0.5 kg / week
  else if (body.goalWeightKg && body.goalWeightKg > w + 0.5) tdee += 300;
  return Math.round(tdee / 10) * 10;
}

export const r0 = (n: number) => Math.round(n);
export const r1 = (n: number) => Math.round(n * 10) / 10;
