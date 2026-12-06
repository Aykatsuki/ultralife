import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import DateBar from '../components/DateBar';
import RichEditor, { DEFAULT_COLOR, EditorState, RichEditorHandle } from '../components/RichEditor';
import { Card, haptic, Screen, Sheet, Tap } from '../components/ui';
import { getDocData, newId, setDocData, useCollection, useDoc } from '../lib/data';
import { todayKey } from '../lib/dates';
import { emptyDiary, plainText, savePage } from '../lib/diary';
import type { DiaryDay } from '../lib/types';
import { font, useTheme, fonts } from '../theme';

const FONTS = [
  { label: 'Default', value: '-apple-system, Roboto, sans-serif' },
  { label: 'Serif', value: 'Georgia, serif' },
  { label: 'Mono', value: 'Courier New, monospace' },
  { label: 'Handwritten', value: 'cursive' },
];
const SIZES = [
  { label: 'Small', value: 2 },
  { label: 'Body', value: 3 },
  { label: 'Large', value: 4 },
  { label: 'Title', value: 5 },
  { label: 'Huge', value: 6 },
];
const COLORS = [DEFAULT_COLOR, '#8E8E93', '#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF', '#AF52DE'];

export default function DiaryScreen() {
  const t = useTheme();
  const route = useRoute<any>();
  const [date, setDate] = useState(todayKey());
  const { data } = useDoc<DiaryDay>('diary', date, () => emptyDiary(date));
  const { rows } = useCollection<DiaryDay>('diary');
  const marked = new Set(rows.filter((d) => d.pages?.some((p) => plainText(p.html))).map((d) => d.id));

  const [pageIndex, setPageIndex] = useState(0);
  const [fmt, setFmt] = useState<EditorState>({ bold: false, italic: false, underline: false, size: 3, font: '', color: '' });
  const [menu, setMenu] = useState<null | 'font' | 'size' | 'color'>(null);
  const editor = useRef<RichEditorHandle>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const slide = useRef(new Animated.Value(0)).current;

  const pages = data?.pages?.length ? data.pages : emptyDiary(date).pages;
  const page = pages[Math.min(pageIndex, pages.length - 1)];

  // Debounced saving, always bound to the date/page the text was typed on.
  const pending = useRef<{ date: string; pageId: string; html: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p) await savePage(p.date, p.pageId, p.html).catch((e) => console.warn('diary save', e));
  }, []);

  const shownKey = useRef('');

  // Open on today when navigated from the dashboard widget.
  useEffect(() => {
    if (route.params?.date) {
      flush();
      shownKey.current = '';
      setDate(route.params.date);
      setPageIndex(0);
    }
  }, [route.params?.date, route.params?.ts, flush]);

  // Push the page's HTML into the editor only when the visible page changes.
  useEffect(() => {
    if (!data || !page) return;
    const k = `${date}:${page.id}`;
    if (shownKey.current === k) return;
    shownKey.current = k;
    editor.current?.setHtml(page.html);
  }, [data, date, page, route.params?.ts]);

  useFocusEffect(useCallback(() => () => { flush(); }, [flush]));

  const onChange = (html: string) => {
    if (!page) return;
    pending.current = { date, pageId: page.id, html };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { flush(); }, 600);
  };

  const turnTo = (i: number, dir: 1 | -1) => {
    flush();
    haptic('light');
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 120, useNativeDriver: true }),
      Animated.timing(slide, { toValue: -24 * dir, duration: 120, useNativeDriver: true }),
    ]).start(() => {
      setPageIndex(i);
      slide.setValue(24 * dir);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(slide, { toValue: 0, useNativeDriver: true, speed: 18, bounciness: 4 }),
      ]).start();
    });
  };

  const addPage = async () => {
    await flush();
    const day = await getDocData<DiaryDay>('diary', date);
    const base = day?.pages?.length ? day.pages : pages;
    await setDocData('diary', date, { date, pages: [...base, { id: newId(), html: '', updatedAt: Date.now() }] });
    turnTo(base.length, 1);
  };

  const deletePage = () => {
    Alert.alert(pages.length > 1 ? 'Delete this page?' : 'Clear this page?', 'This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: pages.length > 1 ? 'Delete' : 'Clear',
        style: 'destructive',
        onPress: async () => {
          pending.current = null;
          if (timer.current) clearTimeout(timer.current);
          haptic('warning');
          if (pages.length > 1) {
            const rest = pages.filter((p) => p.id !== page.id);
            await setDocData('diary', date, { date, pages: rest });
            shownKey.current = '';
            setPageIndex(Math.max(0, pageIndex - 1));
          } else {
            await setDocData('diary', date, { date, pages: [{ ...page, html: '', updatedAt: Date.now() }] });
            editor.current?.setHtml('');
          }
        },
      },
    ]);
  };

  const exec = (cmd: string, value?: string) => {
    haptic('light');
    editor.current?.exec(cmd, value);
  };

  const ToolBtn = ({ icon, label, active, onPress }: { icon?: any; label?: string; active?: boolean; onPress: () => void }) => (
    <Tap onPress={onPress} scaleTo={0.88} style={{ minWidth: 38, height: 38, borderRadius: 10, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? t.tint + '22' : 'transparent' }}>
      {icon ? <Ionicons name={icon} size={20} color={active ? t.tint : t.text} /> : <Text style={[font.subhead, { color: active ? t.tint : t.text, fontFamily: fonts.semibold }]}>{label}</Text>}
    </Tap>
  );

  const fontLabel = FONTS.find((f) => fmt.font && f.value.toLowerCase().includes(fmt.font.replace(/["']/g, '').split(',')[0].toLowerCase()))?.label ?? 'Font';

  return (
    <Screen title="Diary" scroll={false}>
      <KeyboardAvoidingView style={{ flex: 1, paddingHorizontal: 16 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}>
        <DateBar
          date={date}
          marked={marked}
          onChange={(d) => {
            flush();
            setDate(d);
            setPageIndex(0);
          }}
        />

        {/* Formatting toolbar */}
        <Card style={{ paddingVertical: 4, paddingHorizontal: 6, marginBottom: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ alignItems: 'center' }}>
            <ToolBtn label="B" active={fmt.bold} onPress={() => exec('bold')} />
            <Tap onPress={() => exec('italic')} scaleTo={0.88} style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: fmt.italic ? t.tint + '22' : 'transparent' }}>
              <Text style={[font.subhead, { color: fmt.italic ? t.tint : t.text, fontFamily: fonts.semibold, fontStyle: 'italic' }]}>I</Text>
            </Tap>
            <Tap onPress={() => exec('underline')} scaleTo={0.88} style={{ width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: fmt.underline ? t.tint + '22' : 'transparent' }}>
              <Text style={[font.subhead, { color: fmt.underline ? t.tint : t.text, fontFamily: fonts.semibold, textDecorationLine: 'underline' }]}>U</Text>
            </Tap>
            <View style={{ width: 1, height: 22, backgroundColor: t.separator, marginHorizontal: 6 }} />
            <ToolBtn label={fontLabel} onPress={() => setMenu('font')} />
            <ToolBtn label={SIZES.find((s) => s.value === fmt.size)?.label ?? 'Size'} onPress={() => setMenu('size')} />
            <Tap onPress={() => setMenu('color')} scaleTo={0.88} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: t.separator, backgroundColor: colorFromState(fmt.color, t.text) }} />
            </Tap>
            <View style={{ width: 1, height: 22, backgroundColor: t.separator, marginHorizontal: 6 }} />
            <ToolBtn icon="list" onPress={() => exec('insertUnorderedList')} />
            <ToolBtn icon="arrow-undo-outline" onPress={() => exec('undo')} />
            <ToolBtn icon="arrow-redo-outline" onPress={() => exec('redo')} />
            <ToolBtn icon="chevron-down" onPress={() => editor.current?.blur()} />
          </ScrollView>
        </Card>

        {/* The page */}
        <Card style={{ flex: 1, paddingTop: 12, paddingBottom: 0 }}>
          <Animated.View style={{ flex: 1, opacity: fade, transform: [{ translateX: slide }] }}>
            <RichEditor ref={editor} initialHtml={page?.html ?? ''} onChange={onChange} onState={setFmt} />
          </Animated.View>
          <View style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 0.5, borderTopColor: t.separator, paddingVertical: 8 }}>
            <Pressable onPress={deletePage} hitSlop={10} style={{ padding: 4 }}>
              <Ionicons name="trash-outline" size={20} color={t.danger} />
            </Pressable>
            <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
              <Pressable disabled={pageIndex === 0} onPress={() => turnTo(pageIndex - 1, -1)} hitSlop={10} style={{ opacity: pageIndex === 0 ? 0.3 : 1, padding: 4 }}>
                <Ionicons name="chevron-back" size={20} color={t.tint} />
              </Pressable>
              <Text style={[font.footnote, { color: t.textSecondary, marginHorizontal: 12, fontFamily: fonts.semibold }]}>
                Page {Math.min(pageIndex, pages.length - 1) + 1} of {pages.length}
              </Text>
              <Pressable disabled={pageIndex >= pages.length - 1} onPress={() => turnTo(pageIndex + 1, 1)} hitSlop={10} style={{ opacity: pageIndex >= pages.length - 1 ? 0.3 : 1, padding: 4 }}>
                <Ionicons name="chevron-forward" size={20} color={t.tint} />
              </Pressable>
            </View>
            <Pressable onPress={addPage} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', padding: 4 }}>
              <Ionicons name="add-circle" size={22} color={t.tint} />
              <Text style={[font.footnote, { color: t.tint, fontFamily: fonts.semibold, marginLeft: 3 }]}>Page</Text>
            </Pressable>
          </View>
        </Card>
        <View style={{ height: Platform.OS === 'ios' ? 96 : 84 }} />
      </KeyboardAvoidingView>

      <Picker visible={menu === 'font'} title="Font" onClose={() => setMenu(null)}>
        {FONTS.map((f) => (
          <PickerRow key={f.label} label={f.label} fontFamily={f.label === 'Serif' ? (Platform.OS === 'ios' ? 'Georgia' : 'serif') : f.label === 'Mono' ? font.mono : undefined} onPress={() => { setMenu(null); exec('fontName', f.value); }} />
        ))}
      </Picker>
      <Picker visible={menu === 'size'} title="Text size" onClose={() => setMenu(null)}>
        {SIZES.map((s) => (
          <PickerRow key={s.value} label={s.label} size={[13, 16, 18, 24, 30][s.value - 2]} selected={fmt.size === s.value} onPress={() => { setMenu(null); exec('fontSize', String(s.value)); }} />
        ))}
      </Picker>
      <Picker visible={menu === 'color'} title="Text colour" onClose={() => setMenu(null)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingVertical: 8 }}>
          {COLORS.map((c) => (
            <Tap key={c} onPress={() => { setMenu(null); exec('foreColor', c); }} scaleTo={0.85} style={{ margin: 8 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c === DEFAULT_COLOR ? t.text : c, borderWidth: 2, borderColor: t.separator }} />
            </Tap>
          ))}
        </View>
      </Picker>
    </Screen>
  );
}

function colorFromState(c: string, fallback: string) {
  if (!c || /rgb\(1,\s*1,\s*1\)|#010101/i.test(c)) return fallback;
  return c;
}

function Picker({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {children}
    </Sheet>
  );
}

function PickerRow({ label, onPress, size, selected, fontFamily }: { label: string; onPress: () => void; size?: number; selected?: boolean; fontFamily?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={() => { haptic('light'); onPress(); }} style={{ paddingVertical: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 0.5, borderBottomColor: t.separator }}>
      <Text style={{ color: t.text, fontSize: size ?? 17, flex: 1, fontFamily }}>{label}</Text>
      {selected ? <Ionicons name="checkmark" size={20} color={t.tint} /> : null}
    </Pressable>
  );
}
