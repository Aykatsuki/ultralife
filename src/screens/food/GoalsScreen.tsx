import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Field, haptic, Segmented } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { setDocData } from '../../lib/data';
import { todayKey } from '../../lib/dates';
import { suggestCalories } from '../../lib/foods';
import { MEALS, Meal, Profile } from '../../lib/types';
import type { RootStack } from '../../navigation';
import { font, useTheme } from '../../theme';

type Activity = NonNullable<Profile['body']['activity']>;
const str = (n?: number) => (n == null ? '' : String(n));
const num = (s: string) => {
  const v = parseFloat(s.replace(',', '.'));
  return isFinite(v) ? v : undefined;
};

const Half = ({ children }: { children: React.ReactNode }) => <View style={{ flex: 1 }}>{children}</View>;

export default function GoalsScreen({ navigation }: NativeStackScreenProps<RootStack, 'Goals'>) {
  const t = useTheme();
  const { profile, updateProfile } = useAuth();
  const b = profile?.body ?? {};
  const g = profile!.goals;
  const [body, setBody] = useState({ weight: str(b.weightKg), height: str(b.heightCm), goal: str(b.goalWeightKg), age: str(b.age) });
  const [sex, setSex] = useState<'male' | 'female'>(b.sex ?? 'male');
  const [activity, setActivity] = useState<Activity>(b.activity ?? 'light');
  const [goals, setGoals] = useState({ calories: str(g.calories), protein: str(g.protein), carbs: str(g.carbs), fat: str(g.fat), water: str(g.waterMl) });
  const [split, setSplit] = useState<Record<Meal, string>>({
    breakfast: str(g.mealSplit.breakfast),
    lunch: str(g.mealSplit.lunch),
    dinner: str(g.mealSplit.dinner),
    snacks: str(g.mealSplit.snacks),
  });

  const suggestion = suggestCalories({ weightKg: num(body.weight), heightCm: num(body.height), age: num(body.age), sex, activity, goalWeightKg: num(body.goal) });
  const bmi = num(body.weight) && num(body.height) ? num(body.weight)! / Math.pow(num(body.height)! / 100, 2) : null;
  const splitTotal = MEALS.reduce((s, m) => s + (num(split[m]) ?? 0), 0);

  const applySuggestion = () => {
    if (!suggestion) return;
    haptic('success');
    // 30% protein / 40% carbs / 30% fat
    setGoals((p) => ({
      ...p,
      calories: String(suggestion),
      protein: String(Math.round((suggestion * 0.3) / 4)),
      carbs: String(Math.round((suggestion * 0.4) / 4)),
      fat: String(Math.round((suggestion * 0.3) / 9)),
    }));
  };

  const save = async () => {
    if (Math.round(splitTotal) !== 100) return Alert.alert('Meal split', `Your meal percentages add up to ${splitTotal}%. Please make them total 100%.`);
    const weightKg = num(body.weight);
    const prevWeight = profile?.body.weightKg;
    await updateProfile((p) => ({
      ...p,
      body: { weightKg, heightCm: num(body.height), goalWeightKg: num(body.goal), age: num(body.age), sex, activity },
      goals: {
        calories: num(goals.calories) ?? p.goals.calories,
        protein: num(goals.protein) ?? p.goals.protein,
        carbs: num(goals.carbs) ?? p.goals.carbs,
        fat: num(goals.fat) ?? p.goals.fat,
        waterMl: num(goals.water) ?? p.goals.waterMl,
        mealSplit: { breakfast: num(split.breakfast) ?? 25, lunch: num(split.lunch) ?? 30, dinner: num(split.dinner) ?? 35, snacks: num(split.snacks) ?? 10 },
      },
    }));
    if (weightKg && weightKg !== prevWeight) await setDocData('weights', todayKey(), { date: todayKey(), kg: weightKg });
    haptic('success');
    navigation.goBack();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Text style={[font.footnote, { color: t.textSecondary, margin: 8 }]}>ABOUT YOU</Text>
        <Card>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Half><Field label="Weight (kg)" keyboardType="decimal-pad" value={body.weight} onChangeText={(v) => setBody({ ...body, weight: v })} /></Half>
            <Half><Field label="Goal weight (kg)" keyboardType="decimal-pad" value={body.goal} onChangeText={(v) => setBody({ ...body, goal: v })} /></Half>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Half><Field label="Height (cm)" keyboardType="decimal-pad" value={body.height} onChangeText={(v) => setBody({ ...body, height: v })} /></Half>
            <Half><Field label="Age" keyboardType="number-pad" value={body.age} onChangeText={(v) => setBody({ ...body, age: v })} /></Half>
          </View>
          <Segmented options={[{ label: 'Male', value: 'male' }, { label: 'Female', value: 'female' }]} value={sex} onChange={setSex} />
          <Text style={[font.footnote, { color: t.textSecondary, marginTop: 14, marginBottom: 6 }]}>Activity level</Text>
          <Segmented<Activity>
            options={[
              { label: 'Low', value: 'sedentary' },
              { label: 'Light', value: 'light' },
              { label: 'Moderate', value: 'moderate' },
              { label: 'High', value: 'active' },
            ]}
            value={activity}
            onChange={setActivity}
          />
          {bmi ? <Text style={[font.footnote, { color: t.textSecondary, marginTop: 12 }]}>BMI {bmi.toFixed(1)}</Text> : null}
        </Card>

        {suggestion ? (
          <Card style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={[font.headline, { color: t.text }]}>Suggested: {suggestion} kcal</Text>
              <Text style={[font.footnote, { color: t.textSecondary }]}>Estimated from your stats and goal weight.</Text>
            </View>
            <Button title="Use" small onPress={applySuggestion} />
          </Card>
        ) : null}

        <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>DAILY GOALS</Text>
        <Card>
          <Field label="Calories (kcal)" keyboardType="number-pad" value={goals.calories} onChangeText={(v) => setGoals({ ...goals, calories: v })} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Half><Field label="Protein (g)" keyboardType="number-pad" value={goals.protein} onChangeText={(v) => setGoals({ ...goals, protein: v })} /></Half>
            <Half><Field label="Carbs (g)" keyboardType="number-pad" value={goals.carbs} onChangeText={(v) => setGoals({ ...goals, carbs: v })} /></Half>
            <Half><Field label="Fat (g)" keyboardType="number-pad" value={goals.fat} onChangeText={(v) => setGoals({ ...goals, fat: v })} /></Half>
          </View>
          <Field label="Water (ml)" keyboardType="number-pad" value={goals.water} onChangeText={(v) => setGoals({ ...goals, water: v })} />
        </Card>

        <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 20 }]}>MEAL SPLIT (% OF CALORIES)</Text>
        <Card>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {MEALS.map((m) => (
              <Half key={m}>
                <Field label={m[0].toUpperCase() + m.slice(1)} keyboardType="number-pad" value={split[m]} onChangeText={(v) => setSplit({ ...split, [m]: v })} />
              </Half>
            ))}
          </View>
          <Text style={[font.footnote, { color: Math.round(splitTotal) === 100 ? t.textSecondary : t.danger }]}>Total {splitTotal}%</Text>
        </Card>

        <Button title="Save" onPress={save} style={{ marginTop: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
