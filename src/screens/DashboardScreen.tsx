import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import WidgetGrid from '../components/WidgetGrid';
import { WIDGETS } from '../components/widgets';
import { haptic, Screen, Sheet, Tap } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useDoc } from '../lib/data';
import { greeting, longLabel, todayKey } from '../lib/dates';
import { DEFAULT_LAYOUT, LAYOUT_VERSION, migrateLayout, sanitize, Slot, WidgetItem, WidgetSize, WidgetType, WIDGET_INFO } from '../lib/dashboard';
import { useNow } from '../lib/prayer';
import { font, useTheme, fonts } from '../theme';

const SIZE_LABEL: Record<WidgetSize, string> = { small: 'Bubble', strip: 'Pill', wide: 'Slab', large: 'Tall slab' };

export default function DashboardScreen() {
  const t = useTheme();
  const nav = useNavigation<any>();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const { profile } = useAuth();
  const now = useNow(60000, focused);
  const stored = useDoc<{ items: WidgetItem[]; v?: number }>('settings', 'dashboard-v2', () => ({ items: DEFAULT_LAYOUT, v: LAYOUT_VERSION }));
  const [items, setItems] = useState<WidgetItem[] | null>(null);
  const [edit, setEdit] = useState(false);
  const [gallery, setGallery] = useState(false);

  useEffect(() => {
    if (!stored.data || items) return;
    const v = stored.data.v ?? 2;
    const next = sanitize(migrateLayout(sanitize(stored.data.items), v));
    setItems(next);
    if (v < LAYOUT_VERSION) stored.update(() => ({ items: next, v: LAYOUT_VERSION }));
  }, [stored.data, items]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const editRef = useRef(edit);
  editRef.current = edit;

  const updateRef = useRef(stored.update);
  updateRef.current = stored.update;
  const save = useCallback(() => {
    if (itemsRef.current) updateRef.current(() => ({ items: itemsRef.current!, v: LAYOUT_VERSION }));
  }, []);

  const finish = useCallback(() => {
    if (!editRef.current) return;
    setEdit(false);
    save();
  }, [save]);

  // Leaving the screen ends edit mode and saves.
  useFocusEffect(useCallback(() => () => finish(), [finish]));

  const open = (item: WidgetItem) => {
    const tab = WIDGET_INFO[item.type].tab;
    if (item.type === 'diary') nav.navigate('Diary', { date: todayKey(), ts: Date.now() });
    else nav.navigate(tab);
  };

  const add = (type: WidgetType, size: WidgetSize) => {
    haptic('success');
    setItems((cur) => [...(cur ?? []), { id: type, type, size }]);
    setGallery(false);
  };

  // Stable so the grid only re-renders widgets whose size or position changed.
  const renderWidget = useCallback(
    (item: WidgetItem, slot: Slot) => {
      const W = WIDGETS[item.type];
      return <W size={item.size} w={slot.w} h={slot.h} active={focused} />;
    },
    [focused],
  );

  const firstName = (profile?.name || '').split(' ')[0];
  const present = new Set((items ?? []).map((i) => i.type));
  const available = (Object.keys(WIDGET_INFO) as WidgetType[]).filter((k) => !present.has(k));

  const right = edit ? (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Tap onPress={() => setGallery(true)} scaleTo={0.88}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.card, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={22} color={t.tint} />
        </View>
      </Tap>
      <Tap onPress={() => { haptic('success'); finish(); }} scaleTo={0.9} style={{ height: 36, borderRadius: 18, backgroundColor: t.tint, paddingHorizontal: 16, justifyContent: 'center' }}>
        <Text style={[font.headline, { color: '#fff', fontSize: 15 }]}>Done</Text>
      </Tap>
    </Animated.View>
  ) : (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Tap onPress={() => { haptic('medium'); setEdit(true); }} scaleTo={0.9} style={{ height: 38, borderRadius: 19, backgroundColor: t.card, paddingHorizontal: 15, justifyContent: 'center' }}>
        <Text style={[font.headline, { color: t.tint, fontSize: 14 }]}>Edit</Text>
      </Tap>
      <Tap onPress={() => nav.navigate('Settings')} scaleTo={0.88}>
        {/* size lives on the inner view so the circle can't be stretched by the header on small Android phones */}
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: t.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontFamily: fonts.display, fontSize: 17 }}>{(firstName || 'U')[0].toUpperCase()}</Text>
        </View>
      </Tap>
    </Animated.View>
  );

  return (
    <Screen title={firstName ? `Hey ${firstName}` : greeting(now)} subtitle={`${firstName ? `${greeting(now)} · ` : ''}${longLabel(todayKey())}`} right={right}>
      {items ? (
        <WidgetGrid
          items={items}
          width={width - 32}
          edit={edit}
          onEnterEdit={() => setEdit(true)}
          onChange={setItems}
          onOpen={open}
          paused={!focused}
          renderWidget={renderWidget}
        />
      ) : null}

      {items && !items.length ? (
        <Pressable onPress={() => { setEdit(true); setGallery(true); }} style={{ alignItems: 'center', paddingVertical: 40 }}>
          <Ionicons name="add-circle" size={44} color={t.tint} />
          <Text style={[font.headline, { color: t.text, marginTop: 8 }]}>Add widgets</Text>
        </Pressable>
      ) : null}

      <Text style={[font.footnote, { color: t.textTertiary, textAlign: 'center', marginTop: 14 }]}>
        {edit ? 'Drag to move · drag ⤢ to resize · tap ⊖ to remove · + to add' : 'Hold any widget, or tap Edit, to add, remove and resize widgets'}
      </Text>

      <Sheet visible={gallery} onClose={() => setGallery(false)} title="Add a Widget">
        <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
          {available.length ? (
            available.map((type) => {
              const info = WIDGET_INFO[type];
              return (
                <View key={type} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: t.separator }}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: info.color + '22', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                    <Ionicons name={info.icon as any} size={22} color={info.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[font.headline, { color: t.text }]}>{info.name}</Text>
                    <Text style={[font.footnote, { color: t.textSecondary }]}>{info.description}</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                      {info.sizes.map((s) => (
                        <Tap key={s} onPress={() => add(type, s)} scaleTo={0.9} style={{ backgroundColor: t.tintSoft, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 7 }}>
                          <Text style={[font.footnote, { color: t.tint, fontFamily: fonts.semibold }]}>+ {SIZE_LABEL[s]}</Text>
                        </Tap>
                      ))}
                    </View>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={[font.subhead, { color: t.textSecondary, paddingVertical: 20, textAlign: 'center' }]}>Every widget is already on your dashboard.</Text>
          )}
          <Pressable
            onPress={() => {
              haptic('warning');
              setItems(DEFAULT_LAYOUT);
              setGallery(false);
            }}
            style={{ paddingVertical: 16, alignItems: 'center' }}
          >
            <Text style={[font.body, { color: t.danger }]}>Reset to default layout</Text>
          </Pressable>
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
