import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ring from '../../components/Ring';
import { Button, Card, haptic, Segmented, Tap } from '../../components/ui';
import { getDocData, newId, setDocData } from '../../lib/data';
import { emptyFoodDay, rememberFood } from '../../lib/food';
import { r0, r1, scale } from '../../lib/foods';
import { FoodDay, Meal, MEALS } from '../../lib/types';
import type { RootStack } from '../../navigation';
import { font, radius, ringColors, useTheme, fonts } from '../../theme';
import { Ionicons } from '@expo/vector-icons';

type Unit = 'serving' | 'g';

export default function FoodDetailScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'FoodDetail'>) {
  const t = useTheme();
  const { food, date, entry } = route.params;
  const servingG = food.servingGrams ?? 100;
  const [meal, setMeal] = useState<Meal>(entry?.meal ?? route.params.meal);
  const [unit, setUnit] = useState<Unit>(entry ? 'g' : food.servingGrams ? 'serving' : 'g');
  const [amount, setAmount] = useState(entry ? String(r1(entry.grams)) : food.servingGrams ? '1' : '100');
  const [busy, setBusy] = useState(false);

  const qty = Math.max(0, parseFloat(amount.replace(',', '.')) || 0);
  const grams = unit === 'g' ? qty : qty * servingG;
  const n = scale(food.per100, grams);
  const macroKcal = n.protein * 4 + n.carbs * 4 + n.fat * 9 || 1;

  const step = (dir: 1 | -1) => {
    haptic();
    const inc = unit === 'g' ? 10 : 0.5;
    setAmount(String(Math.max(0, r1(qty + dir * inc))));
  };

  const switchUnit = (u: Unit) => {
    if (u === unit) return;
    setAmount(u === 'g' ? String(r1(grams)) : String(r1(grams / servingG)));
    setUnit(u);
  };

  const save = async () => {
    if (grams <= 0) return;
    setBusy(true);
    try {
      const day = (await getDocData<FoodDay>('food', date)) ?? emptyFoodDay(date);
      const item = { id: entry?.id ?? newId(), meal, food, grams, createdAt: entry?.createdAt ?? Date.now() };
      const entries = entry ? day.entries.map((e) => (e.id === entry.id ? item : e)) : [...day.entries, item];
      await setDocData('food', date, { ...day, date, entries });
      rememberFood(food).catch(() => {});
      haptic('success');
      if (entry) navigation.goBack();
      else navigation.popToTop(); // back to the food log
    } catch (e: any) {
      Alert.alert('Couldn’t save', e?.message ?? 'Please try again.');
      setBusy(false);
    }
  };

  const remove = () => {
    if (!entry) return;
    Alert.alert('Remove this food?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const day = (await getDocData<FoodDay>('food', date)) ?? emptyFoodDay(date);
          await setDocData('food', date, { ...day, entries: day.entries.filter((e) => e.id !== entry.id) });
          haptic('warning');
          navigation.goBack();
        },
      },
    ]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={[font.title, { color: t.text }]}>{food.name}</Text>
        {food.brand ? <Text style={[font.subhead, { color: t.textSecondary, marginTop: 2 }]}>{food.brand}</Text> : null}

        <Card style={{ marginTop: 16 }}>
          <Segmented<Unit>
            options={[
              { label: food.servingLabel ? `Serving (${food.servingLabel})` : `Serving (${servingG} g)`, value: 'serving' },
              { label: 'Grams', value: 'g' },
            ]}
            value={unit}
            onChange={switchUnit}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 16 }}>
            <Tap onPress={() => step(-1)} scaleTo={0.85} style={stepStyle(t.cardAlt)}>
              <Ionicons name="remove" size={22} color={t.text} />
            </Tap>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                selectTextOnFocus
                style={{ color: t.text, fontSize: 34, fontFamily: fonts.display, textAlign: 'center', minWidth: 100 }}
              />
              <Text style={[font.footnote, { color: t.textSecondary }]}>{unit === 'g' ? 'grams' : `serving${qty === 1 ? '' : 's'} · ${r0(grams)} g`}</Text>
            </View>
            <Tap onPress={() => step(1)} scaleTo={0.85} style={stepStyle(t.cardAlt)}>
              <Ionicons name="add" size={22} color={t.text} />
            </Tap>
          </View>
        </Card>

        <Card style={{ marginTop: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ring value={r0(n.kcal)} goal={Math.max(1, r0(n.kcal))} color={ringColors.calories} size={96} stroke={10} label={`${r0(n.kcal)}`} sublabel="kcal" overIsBad={false} />
            <View style={{ flex: 1, marginLeft: 18, gap: 10 }}>
              <MacroBar label="Protein" g={n.protein} pct={(n.protein * 4) / macroKcal} color={ringColors.protein} />
              <MacroBar label="Carbs" g={n.carbs} pct={(n.carbs * 4) / macroKcal} color={ringColors.carbs} />
              <MacroBar label="Fat" g={n.fat} pct={(n.fat * 9) / macroKcal} color={ringColors.fat} />
            </View>
          </View>
          <Text style={[font.footnote, { color: t.textTertiary, marginTop: 12 }]}>
            Per 100 g: {r0(food.per100.kcal)} kcal · P {r1(food.per100.protein)} · C {r1(food.per100.carbs)} · F {r1(food.per100.fat)}
            {food.source === 'openfoodfacts' ? ' · Open Food Facts' : ''}
          </Text>
        </Card>

        <Text style={[font.footnote, { color: t.textSecondary, marginTop: 20, marginBottom: 8, marginLeft: 4 }]}>MEAL</Text>
        <Segmented<Meal> options={MEALS.map((m) => ({ label: m[0].toUpperCase() + m.slice(1), value: m }))} value={meal} onChange={setMeal} />

        <Button title={entry ? 'Save Changes' : 'Add to Diary'} onPress={save} loading={busy} disabled={grams <= 0} style={{ marginTop: 24 }} />
        {entry ? <Button title="Remove" kind="plain" onPress={remove} style={{ marginTop: 8 }} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const stepStyle = (bg: string) => ({ width: 48, height: 48, borderRadius: 24, backgroundColor: bg, alignItems: 'center' as const, justifyContent: 'center' as const });

function MacroBar({ label, g, pct, color }: { label: string; g: number; pct: number; color: string }) {
  const t = useTheme();
  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 4 }}>
        <Text style={[font.footnote, { color: t.textSecondary, flex: 1 }]}>{label}</Text>
        <Text style={[font.footnote, { color: t.text, fontFamily: fonts.semibold }]}>{r1(g)} g</Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: t.track, overflow: 'hidden' }}>
        <View style={{ width: `${Math.min(100, pct * 100)}%`, height: '100%', backgroundColor: color, borderRadius: radius.sm }} />
      </View>
    </View>
  );
}
