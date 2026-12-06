import { getDocData, setDocData, useDoc } from './data';
import { sum } from './foods';
import type { FoodDay, FoodItem, Profile } from './types';

export const emptyFoodDay = (date: string): FoodDay => ({ date, entries: [], waterMl: 0 });

export function useFoodDay(date: string) {
  return useDoc<FoodDay>('food', date, () => emptyFoodDay(date));
}

export function dayTotals(day: FoodDay | null | undefined, profile: Profile | null) {
  const entries = day?.entries ?? [];
  const total = sum(entries);
  const goal = profile?.goals.calories ?? 2000;
  return { total, goal, remaining: goal - total.kcal, water: day?.waterMl ?? 0, waterGoal: profile?.goals.waterMl ?? 2000 };
}

type Library = { items: FoodItem[] };

export async function rememberFood(food: FoodItem) {
  const lib = (await getDocData<Library>('library', 'recent')) ?? { items: [] };
  const items = [food, ...lib.items.filter((f) => f.id !== food.id)].slice(0, 40);
  await setDocData('library', 'recent', { items });
}

export async function saveCustomFood(food: FoodItem) {
  const lib = (await getDocData<Library>('library', 'custom')) ?? { items: [] };
  await setDocData('library', 'custom', { items: [food, ...lib.items.filter((f) => f.id !== food.id)] });
}

export async function deleteCustomFood(id: string) {
  const lib = (await getDocData<Library>('library', 'custom')) ?? { items: [] };
  await setDocData('library', 'custom', { items: lib.items.filter((f) => f.id !== id) });
}

export const useLibrary = (which: 'recent' | 'custom') => useDoc<Library>('library', which, () => ({ items: [] }));
