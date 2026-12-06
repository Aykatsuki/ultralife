import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Empty, haptic, Segmented, Tap } from '../../components/ui';
import { useLibrary } from '../../lib/food';
import { r0, searchBuiltin, searchOnline, BUILTIN_FOODS } from '../../lib/foods';
import type { FoodItem } from '../../lib/types';
import type { RootStack } from '../../navigation';
import { font, radius, useTheme, fonts } from '../../theme';

type Tab = 'search' | 'recent' | 'custom';

export default function AddFoodScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'AddFood'>) {
  const t = useTheme();
  const { meal, date } = route.params;
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('search');
  const [online, setOnline] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const recent = useLibrary('recent').data?.items ?? [];
  const custom = useLibrary('custom').data?.items ?? [];
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: `Add to ${meal[0].toUpperCase() + meal.slice(1)}` });
  }, [meal, navigation]);

  // Debounced online search
  useEffect(() => {
    setError('');
    const query = q.trim();
    if (query.length < 2) {
      setOnline([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const id = setTimeout(async () => {
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      try {
        setOnline(await searchOnline(query, ctl.signal));
      } catch (e: any) {
        if (e?.name !== 'AbortError') setError('Couldn’t reach the online food database. Showing common foods only.');
      } finally {
        if (!ctl.signal.aborted) setLoading(false);
      }
    }, 450);
    return () => clearTimeout(id);
  }, [q]);

  const local = q.trim() ? [...custom.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())), ...searchBuiltin(q)] : BUILTIN_FOODS.slice(0, 25);
  const data: FoodItem[] = tab === 'search' ? [...local, ...online.filter((o) => !local.some((l) => l.id === o.id))] : tab === 'recent' ? recent : custom;

  const open = (food: FoodItem) => {
    haptic();
    navigation.navigate('FoodDetail', { food, meal, date });
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: t.card, borderRadius: radius.md, paddingHorizontal: 12, height: 44 }}>
            <Ionicons name="search" size={18} color={t.textTertiary} />
            <TextInput
              value={q}
              onChangeText={(v) => { setQ(v); if (tab !== 'search') setTab('search'); }}
              placeholder="Search foods & brands"
              placeholderTextColor={t.textTertiary}
              autoFocus
              returnKeyType="search"
              style={[font.body, { flex: 1, color: t.text, marginLeft: 8 }]}
            />
            {q ? (
              <Pressable onPress={() => setQ('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={t.textTertiary} />
              </Pressable>
            ) : null}
          </View>
          <Tap onPress={() => navigation.navigate('Scanner', { meal, date })} scaleTo={0.88} style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center', marginLeft: 8 }}>
            <Ionicons name="barcode-outline" size={24} color={t.tint} />
          </Tap>
        </View>
        <Segmented<Tab>
          style={{ marginTop: 12 }}
          options={[
            { label: 'All foods', value: 'search' },
            { label: `Recent`, value: 'recent' },
            { label: `My foods`, value: 'custom' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      <FlatList
        data={data}
        keyExtractor={(f) => f.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        ListHeaderComponent={
          <>
            {tab === 'custom' ? (
              <Pressable onPress={() => navigation.navigate('CustomFood', { meal, date })} style={{ flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: t.card, borderRadius: radius.md, marginBottom: 8 }}>
                <Ionicons name="create-outline" size={20} color={t.tint} />
                <Text style={[font.body, { color: t.tint, fontFamily: fonts.semibold, marginLeft: 10 }]}>Create a food</Text>
              </Pressable>
            ) : null}
            {tab === 'search' && !q ? <Text style={[font.footnote, { color: t.textSecondary, margin: 4 }]}>COMMON FOODS</Text> : null}
            {error ? <Text style={[font.footnote, { color: '#FF9500', margin: 4 }]}>{error}</Text> : null}
          </>
        }
        ListFooterComponent={tab === 'search' && loading ? <ActivityIndicator style={{ marginTop: 16 }} /> : null}
        ListEmptyComponent={
          loading ? null : (
            <Empty
              title={tab === 'recent' ? 'No recent foods' : tab === 'custom' ? 'No custom foods yet' : 'No results'}
              message={tab === 'search' ? 'Try another name, or scan the barcode.' : undefined}
            />
          )
        }
        renderItem={({ item, index }) => {
          const g = item.servingGrams ?? 100;
          const kcal = (item.per100.kcal * g) / 100;
          return (
            <Pressable
              onPress={() => open(item)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: t.card,
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderTopLeftRadius: index === 0 ? radius.md : 0,
                borderTopRightRadius: index === 0 ? radius.md : 0,
                borderBottomLeftRadius: index === data.length - 1 ? radius.md : 0,
                borderBottomRightRadius: index === data.length - 1 ? radius.md : 0,
                borderBottomWidth: index === data.length - 1 ? 0 : 0.5,
                borderBottomColor: t.separator,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={[font.body, { color: t.text }]} numberOfLines={1}>{item.name}</Text>
                <Text style={[font.footnote, { color: t.textSecondary }]} numberOfLines={1}>
                  {[item.brand, item.servingLabel ?? `${g} g`, `${r0(kcal)} kcal`].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {item.source === 'openfoodfacts' ? <Ionicons name="globe-outline" size={14} color={t.textTertiary} style={{ marginRight: 8 }} /> : null}
              <Ionicons name="add-circle-outline" size={24} color={t.tint} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}
