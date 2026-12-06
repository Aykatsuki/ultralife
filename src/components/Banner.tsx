import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { font, springs, useTheme, fonts } from '../theme';
import { haptic } from './ui';

export type BannerMessage = { title: string; body: string; icon?: string; color?: string; onPress?: () => void };

let listener: ((m: BannerMessage) => void) | null = null;

/** Show an iOS-style notification banner inside the app. */
export function showBanner(m: BannerMessage) {
  listener?.(m);
}

/** Mounted once at the top of the app. */
export default function Banner() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [msg, setMsg] = useState<BannerMessage | null>(null);
  const y = useSharedValue(-160);

  const hide = () => {
    y.value = withTiming(-160, { duration: 260 }, (done) => {
      if (done) runOnJS(setMsg)(null);
    });
  };

  useEffect(() => {
    listener = (m) => {
      setMsg(m);
      haptic('success');
      y.value = -160;
      // slide in, stay for a few seconds, slide away
      y.value = withSequence(withSpring(0, springs.bouncy), withDelay(4800, withTiming(-160, { duration: 300 })));
    };
    return () => {
      listener = null;
    };
  }, [y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  if (!msg) return null;

  const card = (
    <View style={{ flexDirection: 'row', alignItems: 'center', padding: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: msg.color ?? t.success, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
        <Ionicons name={(msg.icon ?? 'checkmark') as any} size={22} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row' }}>
          <Text style={[font.subhead, { color: t.text, fontFamily: fonts.bold, flex: 1 }]} numberOfLines={1}>
            {msg.title}
          </Text>
          <Text style={[font.caption, { color: t.textSecondary }]}>now</Text>
        </View>
        <Text style={[font.footnote, { color: t.text, marginTop: 1 }]} numberOfLines={3}>
          {msg.body}
        </Text>
      </View>
    </View>
  );

  return (
    <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', top: insets.top + 6, left: 10, right: 10, zIndex: 1000 }, style]}>
      <Pressable
        onPress={() => {
          msg.onPress?.();
          hide();
        }}
        style={[styles.shell, { backgroundColor: Platform.OS === 'ios' ? 'transparent' : t.dark ? 'rgba(44,44,46,0.97)' : 'rgba(255,255,255,0.97)' }]}
      >
        {Platform.OS === 'ios' ? (
          <BlurView tint={t.dark ? 'dark' : 'light'} intensity={90} style={StyleSheet.absoluteFill} />
        ) : null}
        {card}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#4C34A0',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
});
