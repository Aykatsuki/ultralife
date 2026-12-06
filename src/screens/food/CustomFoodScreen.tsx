import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Button, Card, Field } from '../../components/ui';
import { newId } from '../../lib/data';
import { saveCustomFood } from '../../lib/food';
import type { FoodItem } from '../../lib/types';
import type { RootStack } from '../../navigation';
import { font, useTheme } from '../../theme';

/** Create your own food. Nutrition is entered per serving, as printed on most labels. */
export default function CustomFoodScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'CustomFood'>) {
  const t = useTheme();
  const [f, setF] = useState({ name: '', brand: '', serving: '100', kcal: '', protein: '', carbs: '', fat: '' });
  const [error, setError] = useState('');
  const num = (s: string) => parseFloat(s.replace(',', '.')) || 0;
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const save = async () => {
    const g = num(f.serving);
    if (!f.name.trim()) return setError('Give the food a name.');
    if (g <= 0) return setError('Enter the serving size in grams.');
    if (!f.kcal) return setError('Enter the calories per serving.');
    const k = 100 / g;
    const food: FoodItem = {
      id: 'c_' + newId(),
      name: f.name.trim(),
      brand: f.brand.trim() || undefined,
      per100: { kcal: num(f.kcal) * k, protein: num(f.protein) * k, carbs: num(f.carbs) * k, fat: num(f.fat) * k },
      servingGrams: g,
      servingLabel: `1 serving (${g} g)`,
      source: 'custom',
    };
    await saveCustomFood(food);
    navigation.replace('FoodDetail', { food, meal: route.params.meal, date: route.params.date });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Card>
          <Field label="Name" placeholder="e.g. Mum’s chicken curry" value={f.name} onChangeText={set('name')} />
          <Field label="Brand (optional)" value={f.brand} onChangeText={set('brand')} />
          <Field label="Serving size (g)" keyboardType="decimal-pad" value={f.serving} onChangeText={set('serving')} />
        </Card>
        <Text style={[font.footnote, { color: t.textSecondary, margin: 8, marginTop: 16 }]}>NUTRITION PER SERVING</Text>
        <Card>
          <Field label="Calories (kcal)" keyboardType="decimal-pad" value={f.kcal} onChangeText={set('kcal')} />
          <Field label="Protein (g)" keyboardType="decimal-pad" value={f.protein} onChangeText={set('protein')} />
          <Field label="Carbohydrate (g)" keyboardType="decimal-pad" value={f.carbs} onChangeText={set('carbs')} />
          <Field label="Fat (g)" keyboardType="decimal-pad" value={f.fat} onChangeText={set('fat')} />
        </Card>
        {error ? <Text style={[font.footnote, { color: t.danger, margin: 8 }]}>{error}</Text> : null}
        <Button title="Save Food" onPress={save} style={{ marginTop: 16 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
