import { useColorScheme } from 'react-native';

/**
 * UltraLife "Pebble" design system — soft matter & bubbles.
 * Tactile, bouncy and joyful; faith and reflection screens switch to "still water"
 * (same shapes, slower motion, no bounce). Red is reserved for "over target" only.
 */
export type Theme = {
  dark: boolean;
  bg: string;          // canvas
  card: string;        // widget / card surface
  cardAlt: string;     // inset fields, chips
  text: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  tint: string;        // productivity violet
  tintSoft: string;
  danger: string;      // over-target red
  success: string;
  track: string;       // ring track
  shadow: string;      // clay shadow colour
  prayer: string;      // sage emerald
  prayerDeep: string;  // emerald for text on light surfaces
  prayerSoft: string;
  nutrition: string;   // marigold
  nutritionSoft: string;
  nutritionInk: string;
  tabBar: string;
};

const light: Theme = {
  dark: false,
  bg: '#F3F0FA',
  card: '#FFFFFF',
  cardAlt: '#F3F0FA',
  text: '#1C1530',
  textSecondary: '#6E6685',
  textTertiary: '#A59EBB',
  separator: '#ECE7F6',
  tint: '#6C4CF5',
  tintSoft: '#EEE9FF',
  danger: '#E5243B',
  success: '#2BA88A',
  track: 'rgba(108,76,245,0.10)',
  shadow: '#4C34A0',
  prayer: '#2BA88A',
  prayerDeep: '#1E7F68',
  prayerSoft: '#E3F4EE',
  nutrition: '#FFB547',
  nutritionSoft: '#FFF1DC',
  nutritionInk: '#92400E',
  tabBar: '#1C1530',
};

const dark: Theme = {
  dark: true,
  bg: '#120E1F',
  card: '#1D1830',
  cardAlt: '#2C2545',
  text: '#F4F0FF',
  textSecondary: '#9C93B8',
  textTertiary: '#6E6685',
  separator: '#2C2545',
  tint: '#9B85FF',
  tintSoft: '#2C2545',
  danger: '#FF5468',
  success: '#5BD6B4',
  track: 'rgba(155,133,255,0.16)',
  shadow: '#000000',
  prayer: '#5BD6B4',
  prayerDeep: '#5BD6B4',
  prayerSoft: '#16302B',
  nutrition: '#FFC870',
  nutritionSoft: '#3A2C17',
  nutritionInk: '#FFC870',
  tabBar: '#2C2545',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Semantic colours for rings & charts. Red is reserved for "over goal" — never decoration. */
export const ringColors = {
  todo: '#6C4CF5',      // violet
  average: '#38B6FF',   // sky
  calories: '#FFB547',  // marigold
  breakfast: '#FFB547',
  lunch: '#3DD68C',
  dinner: '#6C4CF5',
  snacks: '#FF8A3D',
  water: '#38B6FF',
  protein: '#3DD68C',
  carbs: '#FFB547',
  fat: '#9B85FF',
  over: '#E5243B',
};

export const radius = { sm: 14, md: 20, lg: 32, pill: 999 };
export const space = (n: number) => n * 4;

/** Font family names, loaded in App.tsx with expo-font. */
export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  mono: 'DMMono_500Medium',
  monoRegular: 'DMMono_400Regular',
  arabic: 'NotoNaskhArabic_500Medium',
};

/**
 * Type scale. Headlines are big and chunky (Bricolage); body stays plain (Jakarta) so the
 * playfulness comes from shape and motion. Ticking numbers use `num` (DM Mono, tabular).
 */
export const font = {
  largeTitle: { fontFamily: fonts.display, fontSize: 36, letterSpacing: -1 },
  title: { fontFamily: fonts.display, fontSize: 23, letterSpacing: -0.4 },
  headline: { fontFamily: fonts.bold, fontSize: 16, letterSpacing: -0.2 },
  body: { fontFamily: fonts.medium, fontSize: 16, letterSpacing: -0.2 },
  callout: { fontFamily: fonts.medium, fontSize: 15, letterSpacing: -0.1 },
  subhead: { fontFamily: fonts.medium, fontSize: 14, letterSpacing: -0.1 },
  footnote: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0 },
  caption: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0 },
  num: { fontFamily: fonts.mono, fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
  mono: fonts.mono,
};

/**
 * Spring presets. Pebble motion is bouncy — a visible one-to-two-bounce overshoot —
 * except `still`, used on Prayer and Diary.
 */
export const springs = {
  press: { damping: 14, stiffness: 420, mass: 0.6 },
  bouncy: { damping: 11, stiffness: 230, mass: 0.7 },
  jelly: { damping: 10, stiffness: 180, mass: 0.7 },
  snappy: { damping: 16, stiffness: 260, mass: 0.8 },
  gentle: { damping: 18, stiffness: 150, mass: 1 },
  sheet: { damping: 22, stiffness: 240, mass: 0.9 },
  still: { damping: 26, stiffness: 90, mass: 1.1 },
  level: { damping: 15, stiffness: 70, mass: 1 },
};

/** Soft two-layer "clay" shadow used under cards and widgets. */
export const clay = (t: Theme, lift = 0) =>
  t.dark
    ? { borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' }
    : {
        shadowColor: t.shadow,
        shadowOpacity: 0.1 + lift * 0.12,
        shadowRadius: 18 + lift * 12,
        shadowOffset: { width: 0, height: 8 + lift * 6 },
        elevation: 3 + lift * 10,
      };
