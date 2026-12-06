import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { AuthProvider, useAuth } from './src/lib/auth';
import { navigationRef, NotificationsManager } from './src/lib/notifications';
import { springs, useTheme } from './src/theme';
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
import ScannerScreen from './src/screens/food/ScannerScreen';
import CustomFoodScreen from './src/screens/food/CustomFoodScreen';
import GoalsScreen from './src/screens/food/GoalsScreen';
import HistoryScreen from './src/screens/food/HistoryScreen';
import { AdminScreen, SettingsScreen } from './src/screens/SettingsScreen';
import FitnessScreen from './src/screens/fitness/FitnessScreen';
import WorkoutScreen from './src/screens/fitness/WorkoutScreen';
import { useRingAutoSync } from './src/lib/ring/ring';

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
function TabIcon({ name, focused, color, size }: { name: keyof TabsParams; focused: boolean; color: string; size: number }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (focused) s.value = withSequence(withTiming(0.82, { duration: 90 }), withSpring(1, springs.bouncy));
  }, [focused, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={style}>
      <Ionicons name={TAB_ICONS[name][focused ? 0 : 1]} size={size - 2} color={color} />
    </Animated.View>
  );
}

function MainTabs() {
  const t = useTheme();
  return (
    <Tabs.Navigator
      screenListeners={{ tabPress: () => haptic('select') }}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: t.tint,
        tabBarInactiveTintColor: t.textTertiary,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
        tabBarItemStyle: { paddingHorizontal: 0 },
        animation: 'fade',
        tabBarStyle: {
          position: 'absolute',
          borderTopColor: t.separator,
          borderTopWidth: StyleSheet.hairlineWidth,
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : t.dark ? 'rgba(18,18,20,0.98)' : 'rgba(250,250,252,0.98)',
          elevation: 0,
        },
        tabBarBackground: () => (Platform.OS === 'ios' ? <BlurView tint={t.dark ? 'dark' : 'light'} intensity={90} style={StyleSheet.absoluteFill} /> : null),
        tabBarIcon: ({ focused, color, size }) => <TabIcon name={route.name} focused={focused} color={color} size={size} />,
      })}
    >
      <Tabs.Screen name="Home" component={DashboardScreen} />
      <Tabs.Screen name="Todo" component={TodoScreen} options={{ title: 'To-Do' }} />
      <Tabs.Screen name="Diary" component={DiaryScreen} />
      <Tabs.Screen name="Prayer" component={PrayerScreen} />
      <Tabs.Screen name="Fitness" component={FitnessScreen} />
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
          <Root.Navigator
            screenOptions={{
              headerTintColor: t.tint,
              headerTitleStyle: { color: t.text },
              headerShadowVisible: false,
              headerStyle: { backgroundColor: t.bg },
              animation: push,
              gestureEnabled: true,
              fullScreenGestureEnabled: true,
            }}
          >
            <Root.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
            <Root.Screen name="AddFood" component={AddFoodScreen} options={{ title: 'Add Food', presentation: 'modal', animation: Platform.OS === 'android' ? 'slide_from_bottom' : 'default' }} />
            <Root.Screen name="FoodDetail" component={FoodDetailScreen} options={{ title: 'Food' }} />
            <Root.Screen name="Scanner" component={ScannerScreen} options={{ title: 'Scan Barcode', headerTransparent: true, headerTintColor: '#fff', headerTitleStyle: { color: '#fff' } }} />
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
