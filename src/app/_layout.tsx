import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRootNavigationState,
  useRouter,
  useSegments,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStoreProvider, useAppPalette, useAppStore } from '@/context/AppStoreContext';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { isHydrated, currentUser } = useAppStore();
  const { palette, isDark } = useAppPalette();
  const segments = useSegments();
  const rootNavState = useRootNavigationState();
  const router = useRouter();

  const navTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: palette.primary,
        background: palette.canvas,
        card: palette.surface,
        text: palette.text,
        border: palette.separator,
      },
    };
  }, [isDark, palette]);

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  const inAuthGroup = segments[0] === '(auth)';
  const inInviteRoute = segments[0] === 'invite';

  useEffect(() => {
    if (!isHydrated || !rootNavState?.key) return;
    if (!currentUser && !inAuthGroup && !inInviteRoute) {
      router.replace('/(auth)/login');
    } else if (currentUser && inAuthGroup) {
      if (currentUser.role === 'manager') {
        router.replace('/(tabs)/admin');
      } else if (currentUser.role === 'receptionist') {
        router.replace('/(tabs)/bookings');
      } else {
        router.replace('/(tabs)');
      }
    }
  }, [isHydrated, rootNavState?.key, currentUser, inAuthGroup, inInviteRoute, router]);

  if (!isHydrated) {
    return (
      <View style={[styles.loader, { backgroundColor: palette.canvas }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  return (
    <ThemeProvider value={navTheme}>
      <View style={[styles.root, { backgroundColor: palette.canvas }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: palette.canvas },
          }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="invite/[token]" />
        </Stack>
      </View>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppStoreProvider>
        <RootNavigator />
      </AppStoreProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
