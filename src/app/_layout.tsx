import { DarkTheme, DefaultTheme, Redirect, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStoreProvider, useAppPalette, useAppStore } from '@/context/AppStoreContext';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { isHydrated, currentUser } = useAppStore();
  const { palette } = useAppPalette();
  const segments = useSegments();

  useEffect(() => {
    if (isHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isHydrated]);

  if (!isHydrated) {
    return (
      <View style={[styles.loader, { backgroundColor: palette.canvas }]}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  const inAuthGroup = segments[0] === '(auth)';

  if (!currentUser && !inAuthGroup) {
    return <Redirect href="/(auth)/login" />;
  }
  if (currentUser && inAuthGroup) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <SafeAreaProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AppStoreProvider>
          <RootNavigator />
        </AppStoreProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
