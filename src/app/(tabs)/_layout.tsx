import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { FloatingTabBar } from '@/components/night/FloatingTabBar';
import { NightBackground } from '@/components/night/NightBackground';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function TabsLayout() {
  const { palette } = useAppPalette();
  const { currentUser } = useAppStore();
  const isManager = currentUser?.role === 'manager';

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <NightBackground />
      <AppHeader />
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} hidden={isManager ? [] : ['admin']} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: 'transparent' },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Időpontok',
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: currentUser?.role === 'receptionist' ? 'Napi nézet' : 'Foglalásaim',
          }}
        />
        <Tabs.Screen
          name="admin"
          options={{
            title: 'Pályák',
            href: isManager ? '/(tabs)/admin' : null,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profil',
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
