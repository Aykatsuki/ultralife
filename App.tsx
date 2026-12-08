import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { BricolageGrotesque_600SemiBold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import { PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans';
import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { NotoNaskhArabic_500Medium } from '@expo-google-fonts/noto-naskh-arabic';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { AuthProvider, useAuth } from './src/lib/auth';
import { navigationRef, NotificationsManager } from './src/lib/notifications';
import { springs, useTheme, fonts } from './src/theme';
import { haptic } from './src/components/ui';
import Banner from './src/components/Banner';
import type { RootStack, TabsParams } from './src/navigation';
import { AuthStack, ForgotScreen, LoginScreen, SignUpScreen } from './src/screens/auth/AuthScreens';
import DashboardScreen from './src/screens/DashboardScreen';
import TodoScreen from './src/screens/TodoScreen';
import DiaryScreen from './src/screens/DiaryScreen';
import PrayerScreen from './src/screens/PrayerScreen';
import FoodScreen from './src/screens/food/FoodScreen';
import AddFoodScreen from './src/screens/food/AddFoodScreen';
import FoodDetailScreen from './src/screens/food/FoodDetailScreen';
import CustomFoodScreen from './src/screens/food/CustomFoodScreen';
import GoalsScreen from './src/screens/food/GoalsScreen';
import HistoryScreen from './src/screens/food/HistoryScreen';
import { AdminScreen, SettingsScreen } from './src/screens/SettingsScreen';
import FitnessScreen from './src/screens/fitness/FitnessScreen';
import WorkoutScreen from './src/screens/fitness/WorkoutScreen';
import { useRingAutoSync } from './src/lib/ring/ring';
import { useHealthAutoSync } from './src/lib/health';

const Root = createNativeStackNavigator<RootStack>();
const Auth = createNativeStackNavigator<AuthStack>();
const Tabs = createBottomTabNavigator<TabsParams>();

const TAB_ICONS: Record<keyof TabsParams, [any, any]> = {
  Home: ['grid', 'grid-outline'],
  Todo: ['checkmark-circle', 'checkmark-circle-outline'],
  Diary: ['book', 'book-outline'],
  Prayer: ['moon', 'moon-outline'],
  Food: ['restaurant', 'restaurant-outline'],
  Fitness: ['fitness', 'fitness-outline'],
};

/** Tab icon that does a small spring "pop" when selected. */
function TabIcon({ name, focused, color }: { name: keyof TabsParams; focused: boolean; color: string }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (focused) s.value = withSequence(withTiming(0.7, { duration: 90 }), withSpring(1, springs.jelly));
  }, [focused, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={style}>
      <Ionicons name={TAB_ICONS[name][focused ? 0 : 1]} size={23} color={color} />
    </Animated.View>
  );
}

const BLOB = 50;

/**
 * Pebble tab bar: a floating dark pill. The active tab sits in a coloured bubble that
 * slides between tabs on a jelly spring and stretches as it travels (a gooey blob).
 */
function PebbleTabBar({ state, navigation, descriptors }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const n = state.routes.length;
  const itemW = w ? (w - 12) / n : 0;
  const x = useSharedValue(0);
  const stretch = useSharedValue(1);
  const placed = React.useRef(false);
  const active = state.routes[state.index].name as keyof TabsParams;
  const blobColor = active === 'Prayer' ? t.prayer : active === 'Food' ? '#FF8A3D' : t.tint;
  useEffect(() => {
    if (!itemW) return;
    const to = 6 + state.index * itemW + (itemW - BLOB) / 2;
    if (!placed.current) {
      x.value = to;
      placed.current = true;
      return;
    }
    x.value = withSpring(to, springs.jelly);
    stretch.value = withSequence(withTiming(1.45, { duration: 110 }), withSpring(1, springs.jelly));
  }, [state.index, itemW, x, stretch]);
  const blob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scaleX: stretch.value }, { scaleY: 1 - (stretch.value - 1) * 0.3 }] }));

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: Math.max(insets.bottom, 10) + 6,
        height: 64,
        borderRadius: 32,
        backgroundColor: t.tabBar,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 6,
        shadowColor: t.shadow,
        shadowOpacity: 0.28,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 12,
      }}
    >
      {itemW ? (
        <Animated.View
          style={[
            { position: 'absolute', left: 0, top: 7, width: BLOB, height: BLOB, borderRadius: BLOB / 2, backgroundColor: blobColor, shadowColor: blobColor, shadowOpacity: 0.55, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
            blob,
          ]}
        />
      ) : null}
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const { options } = descriptors[route.key];
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={options.title ?? route.name}
            onPress={() => {
              const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !e.defaultPrevented) {
                haptic('select');
                navigation.navigate(route.name as never);
              }
            }}
            style={{ flex: 1, height: 64, alignItems: 'center', justifyContent: 'center' }}
          >
            <TabIcon name={route.name as keyof TabsParams} focused={focused} color={focused ? '#fff' : t.dark ? '#9C93B8' : '#A59EBB'} />
          </Pressable>
        );
      })}
    </View>
  );
}

function MainTabs() {
  return (
    <Tabs.Navigator tabBar={(props) => <PebbleTabBar {...props} />} screenOptions={{ headerShown: false, animation: 'fade', freezeOnBlur: true, lazy: true }}>
      <Tabs.Screen name="Home" component={DashboardScreen} />
      <Tabs.Screen name="Fitness" component={FitnessScreen} />
      <Tabs.Screen name="Todo" component={TodoScreen} options={{ title: 'To-Do' }} />
      <Tabs.Screen name="Diary" component={DiaryScreen} />
      <Tabs.Screen name="Prayer" component={PrayerScreen} />
      <Tabs.Screen name="Food" component={FoodScreen} />
    </Tabs.Navigator>
  );
}

/** Syncs the smart ring whenever the app opens. */
function RingSync() {
  const { profile } = useAuth();
  useRingAutoSync(profile?.body.weightKg);
  return null;
}

/** Counts steps with the phone and reads Health Connect while signed in. */
function HealthSync() {
  const { profile } = useAuth();
  useHealthAutoSync(profile?.body);
  return null;
}

function Navigation() {
  const t = useTheme();
  const { user, initializing } = useAuth();
  const base = t.dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: t.bg, card: t.card, text: t.text, border: t.separator, primary: t.tint } };
  const push = Platform.OS === 'android' ? ('ios_from_right' as const) : ('default' as const);

  if (initializing) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.bg }}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme}>
      {user ? (
        <>
          <NotificationsManager />
          <RingSync />
          <HealthSync />
          <Root.Navigator
            screenOptions={{
              headerTintColor: t.tint,
              headerTitleStyle: { color: t.text },
              headerShadowVisible: false,
              headerStyle: { backgroundColor: t.bg },
              animation: push,
              gestureEnabled: true,
              fullScreenGestureEnabled: true,
              freezeOnBlur: true,
            }}
          >
            <Root.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
            <Root.Screen name="AddFood" component={AddFoodScreen} options={{ title: 'Add Food', presentation: 'modal', animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'default' }} />
            <Root.Screen name="FoodDetail" component={FoodDetailScreen} options={{ title: 'Food' }} />
            <Root.Screen name="CustomFood" component={CustomFoodScreen} options={{ title: 'New Food' }} />
            <Root.Screen name="Goals" component={GoalsScreen} options={{ title: 'Goals & Profile' }} />
            <Root.Screen name="FoodHistory" component={HistoryScreen} options={{ title: 'History' }} />
            <Root.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings', presentation: 'modal', animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'default' }} />
            <Root.Screen name="Admin" component={AdminScreen} options={{ title: 'Admin' }} />
            <Root.Screen name="Workout" component={WorkoutScreen} options={{ headerShown: false, presentation: 'fullScreenModal', gestureEnabled: false }} />
          </Root.Navigator>
        </>
      ) : (
        <Auth.Navigator screenOptions={{ headerShown: false, animation: push }}>
          <Auth.Screen name="Login" component={LoginScreen} />
          <Auth.Screen name="SignUp" component={SignUpScreen} />
          <Auth.Screen name="Forgot" component={ForgotScreen} />
        </Auth.Navigator>
      )}
    </NavigationContainer>
  );
}

export default function App() {
  const t = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_800ExtraBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    DMMono_400Regular,
    DMMono_500Medium,
    NotoNaskhArabic_500Medium,
  });
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: t.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <StatusBar style={t.dark ? 'light' : 'dark'} />
          <Navigation />
          <Banner />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
