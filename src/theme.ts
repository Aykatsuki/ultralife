import { useColorScheme, Platform } from 'react-native';

export type Theme = {
  dark: boolean;
  bg: string;          // grouped background
  card: string;        // card / grouped cell
  cardAlt: string;     // inset fields
  text: string;
  textSecondary: string;
  textTertiary: string;
  separator: string;
  tint: string;
  danger: string;
  success: string;
  track: string;       // ring track
};

const light: Theme = {
  dark: false,
  bg: '#F2F2F7',
  card: '#FFFFFF',
  cardAlt: '#F2F2F7',
  text: '#000000',
  textSecondary: '#6C6C70',
  textTertiary: '#AEAEB2',
  separator: 'rgba(60,60,67,0.18)',
  tint: '#007AFF',
  danger: '#FF3B30',
  success: '#34C759',
  track: 'rgba(120,120,128,0.14)',
};

const dark: Theme = {
  dark: true,
  bg: '#000000',
  card: '#1C1C1E',
  cardAlt: '#2C2C2E',
  text: '#FFFFFF',
  textSecondary: '#AEAEB2',
  textTertiary: '#636366',
  separator: 'rgba(84,84,88,0.6)',
  tint: '#0A84FF',
  danger: '#FF453A',
  success: '#30D158',
  track: 'rgba(120,120,128,0.24)',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Semantic colours for rings & charts. Red is reserved for "over goal". */
export const ringColors = {
  todo: '#5E5CE6',      // indigo
  average: '#64D2FF',   // light blue
  calories: '#FF9F0A',  // orange
  breakfast: '#FFD60A', // yellow
  lunch: '#30D158',     // green
  dinner: '#5E5CE6',    // indigo
  snacks: '#BF5AF2',    // purple
  water: '#0A84FF',     // blue
  protein: '#30D158',
  carbs: '#FF9F0A',
  fat: '#BF5AF2',
  over: '#FF3B30',
};

export const radius = { sm: 10, md: 14, lg: 20 };
export const space = (n: number) => n * 4;

export const font = {
  largeTitle: { fontSize: 34, fontWeight: '700' as const, letterSpacing: 0.37 },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: 0.35 },
  headline: { fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.41 },
  body: { fontSize: 17, fontWeight: '400' as const, letterSpacing: -0.41 },
  callout: { fontSize: 16, fontWeight: '400' as const, letterSpacing: -0.32 },
  subhead: { fontSize: 15, fontWeight: '400' as const, letterSpacing: -0.24 },
  footnote: { fontSize: 13, fontWeight: '400' as const, letterSpacing: -0.08 },
  caption: { fontSize: 12, fontWeight: '500' as const, letterSpacing: 0 },
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
};

/** Spring presets shared by every animation so motion feels consistent. */
export const springs = {
  press: { damping: 20, stiffness: 420, mass: 0.6 },
  bouncy: { damping: 13, stiffness: 230, mass: 0.7 },
  snappy: { damping: 22, stiffness: 280, mass: 0.8 },
  gentle: { damping: 20, stiffness: 150, mass: 1 },
  sheet: { damping: 26, stiffness: 260, mass: 0.9 },
};
