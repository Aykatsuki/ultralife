import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import DateBar from '../../components/DateBar';
import Ring from '../../components/Ring';
import { Card, haptic, IconButton, Screen, SectionTitle, Tap } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useCollection } from '../../lib/data';
import { todayKey } from '../../lib/dates';
import { dayTotals, useFoodDay } from '../../lib/food';
import { r0, scale, sum } from '../../lib/foods';
import { FoodDay, Meal, MEALS } from '../../lib/types';
import type { RootStack } from '../../navigation';
import { font, ringColors, useTheme, fonts } from '../../theme';

const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
const MEAL_ICON: Record<Meal, any> = { breakfast: 'cafe-outline', lunch: 'restaurant-outline', dinner: 'pizza-outline', snacks: 'nutrition-outline' };

export default function FoodScreen() {
  const t = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStack>>();
  const { profile } = useAuth();
  const [date, setDate] = useState(todayKey());
  const { data, update } = useFoodDay(date);
  const { rows } = useCollection<FoodDay>('food');
  const marked = new Set(rows.filter((d) => d.entries?.length).map((d) => d.id));
  const { total, goal, remaining, water, waterGoal } = dayTotals(data, profile);
  const goals = profile?.goals;
  const entries = data?.entries ?? [];

  const addWater = (ml: number) => {
    haptic(ml > 0 ? 'light' : 'light');
    update((d) => ({ ...d, date, waterMl: Math.max(0, (d.waterMl || 0) + ml) }));
  };

  return (
    <Screen
      title="Food"
      right={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon="stats-chart" onPress={() => nav.navigate('FoodHistory')} />
          <IconButton icon="options" onPress={() => nav.navigate('Goals')} />
        </View>
      }
    >
      <DateBar date={date} onChange={setDate} marked={marked} />
      <Animated.View key={date} entering={FadeIn.duration(240)}>

      {/* Calories */}
      <Card>
        <Text style={[font.headline, { color: t.text }]}>Calories</Text>
        <Text style={[font.footnote, { color: t.textSecondary }]}>Remaining = Goal − Food</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
          <Ring
            value={total.kcal}
            goal={goal}
            color={ringColors.calories}
            size={140}
            stroke={14}
            label={`${r0(Math.abs(remaining))}`}
            sublabel={remaining < 0 ? 'kcal over' : 'kcal left'}
          />
          <View style={{ flex: 1, marginLeft: 20, gap: 12 }}>
            <Stat icon="flag-outline" label="Goal" value={r0(goal)} />
            <Stat icon="restaurant-outline" label="Food" value={r0(total.kcal)} color={total.kcal > goal ? ringColors.over : undefined} />
            <Stat icon="flame-outline" label={remaining < 0 ? 'Over' : 'Remaining'} value={r0(Math.abs(remaining))} color={remaining < 0 ? ringColors.over : undefined} />
          </View>
        </View>
      </Card>

      {/* Macros */}
      <Card style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-around' }}>
        <Macro label="Protein" value={total.protein} goal={goals?.protein ?? 130} color={ringColors.protein} />
        <Macro label="Carbs" value={total.carbs} goal={goals?.carbs ?? 220} color={ringColors.carbs} />
        <Macro label="Fat" value={total.fat} goal={goals?.fat ?? 65} color={ringColors.fat} />
      </Card>

      {/* Water */}
      <Card style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center' }}>
        <Ring value={water} goal={waterGoal} color={ringColors.water} size={64} stroke={8} overIsBad={false} labelSize={13} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={[font.headline, { color: t.text }]}>Water</Text>
          <Text style={[font.subhead, { color: t.textSecondary }]}>
            {(water / 1000).toFixed(2).replace(/0$/, '')} L of {(waterGoal / 1000).toFixed(1)} L · {Math.round(water / 250)} glasses
          </Text>
        </View>
        <Tap onPress={() => addWater(-250)} scaleTo={0.85} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.cardAlt, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
          <Ionicons name="remove" size={20} color={t.text} />
        </Tap>
        <Tap onPress={() => addWater(250)} scaleTo={0.85} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: ringColors.water, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="water" size={18} color="#fff" />
        </Tap>
      </Card>

      {/* Meals */}
      {MEALS.map((meal) => {
        const list = entries.filter((e) => e.meal === meal);
        const mealKcal = sum(entries, meal).kcal;
        const mealGoal = ((goals?.mealSplit[meal] ?? 25) / 100) * goal;
        return (
          <View key={meal}>
            <SectionTitle right={<Text style={[font.subhead, { color: mealKcal > mealGoal ? ringColors.over : t.textSecondary }]}>{r0(mealKcal)} / {r0(mealGoal)} kcal</Text>}>
              {MEAL_LABEL[meal]}
            </SectionTitle>
            <Card style={{ paddingVertical: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
                <Ring value={mealKcal} goal={mealGoal} color={ringColors[meal]} size={44} stroke={6} labelSize={10} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[font.subhead, { color: t.textSecondary }]}>
                    {list.length ? `${list.length} item${list.length === 1 ? '' : 's'}` : 'Nothing logged yet'}
                  </Text>
                </View>
                <Ionicons name={MEAL_ICON[meal]} size={20} color={t.textTertiary} />
              </View>
              {list.map((e) => {
                const n = scale(e.food.per100, e.grams);
                return (
                  <Animated.View key={e.id} entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)} layout={LinearTransition.springify().damping(20)}>
                  <Pressable
                    onPress={() => nav.navigate('FoodDetail', { food: e.food, meal, date, entry: e })}
                    style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 0.5, borderTopColor: t.separator }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[font.body, { color: t.text }]} numberOfLines={1}>{e.food.name}</Text>
                      <Text style={[font.footnote, { color: t.textSecondary }]} numberOfLines={1}>
                        {e.food.brand ? `${e.food.brand} · ` : ''}{r0(e.grams)} g · P {r0(n.protein)} C {r0(n.carbs)} F {r0(n.fat)}
                      </Text>
                    </View>
                    <Text style={[font.body, { color: t.text, fontVariant: ['tabular-nums'] }]}>{r0(n.kcal)}</Text>
                  </Pressable>
                  </Animated.View>
                );
              })}
              <Pressable
                onPress={() => { haptic(); nav.navigate('AddFood', { meal, date }); }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 0.5, borderTopColor: t.separator }}
              >
                <Ionicons name="add-circle" size={22} color={t.tint} />
                <Text style={[font.body, { color: t.tint, fontFamily: fonts.semibold, marginLeft: 8 }]}>Add food</Text>
              </Pressable>
            </Card>
          </View>
        );
      })}
      </Animated.View>
    </Screen>
  );
}

function Stat({ icon, label, value, color }: { icon: any; label: string; value: number; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Ionicons name={icon} size={18} color={color ?? t.textSecondary} style={{ width: 26 }} />
      <Text style={[font.subhead, { color: t.textSecondary, flex: 1 }]}>{label}</Text>
      <Text style={[font.headline, { color: color ?? t.text, fontVariant: ['tabular-nums'] }]}>{value}</Text>
    </View>
  );
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  const t = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <Ring value={value} goal={goal} color={color} size={84} stroke={9} label={`${r0(value)}g`} labelSize={16} />
      <Text style={[font.subhead, { color: t.text, fontFamily: fonts.semibold, marginTop: 8 }]}>{label}</Text>
      <Text style={[font.footnote, { color: value > goal ? ringColors.over : t.textSecondary }]}>
        {value > goal ? `${r0(value - goal)}g over` : `${r0(goal - value)}g left`}
      </Text>
    </View>
  );
}
