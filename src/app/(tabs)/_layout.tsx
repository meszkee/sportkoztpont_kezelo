import { Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { FloatingTabBar } from '@/components/night/FloatingTabBar';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function TabsLayout() {
  const { palette } = useAppPalette();
  const { currentUser } = useAppStore();
  const isPlayer = currentUser?.role === 'player';
  const isManager = currentUser?.role === 'manager';
  const isStaff = currentUser?.role === 'receptionist' || currentUser?.role === 'manager';
  const hiddenTabs = [
    ...(isPlayer ? [] : ['index']),
    ...(isManager ? [] : ['admin', 'reports']),
  ];

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <AppHeader />
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} hidden={hiddenTabs} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: palette.canvas },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Időpontok',
            href: isPlayer ? '/(tabs)' : null,
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: isStaff ? 'Napi nézet' : 'Foglalásaim',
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
          name="reports"
          options={{
            title: 'Kimutatások',
            href: isManager ? '/(tabs)/reports' : null,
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
