import type { FoodEntry, FoodItem, Meal } from './lib/types';

export type RootStack = {
  Tabs: undefined;
  AddFood: { meal: Meal; date: string };
  FoodDetail: { food: FoodItem; meal: Meal; date: string; entry?: FoodEntry };
  Scanner: { meal: Meal; date: string };
  CustomFood: { meal: Meal; date: string };
  Goals: undefined;
  FoodHistory: undefined;
  Settings: undefined;
  Admin: undefined;
  Workout: undefined;
};

export type TabsParams = {
  Home: undefined;
  Todo: undefined;
  Diary: { date?: string; ts?: number } | undefined;
  Prayer: undefined;
  Food: undefined;
  Fitness: undefined;
};
