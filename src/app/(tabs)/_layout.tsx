import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { AppHeader } from '@/components/AppHeader';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function TabsLayout() {
  const { palette } = useAppPalette();
  const { currentUser } = useAppStore();
  const isManager = currentUser?.role === 'manager';

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <AppHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarStyle: {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
            height: Platform.OS === 'ios' ? 84 : 64,
            paddingTop: 6,
            paddingBottom: Platform.OS === 'ios' ? 24 : 8,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Időpontok',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="calendar-outline" size={size} color={String(color)} />
            ),
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: currentUser?.role === 'receptionist' ? 'Napi nézet' : 'Foglalásaim',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="ticket-outline" size={size} color={String(color)} />
            ),
          }}
        />
        <Tabs.Screen
          name="admin"
          options={{
            title: 'Pályák',
            href: isManager ? '/(tabs)/admin' : null,
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="settings-outline" size={size} color={String(color)} />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profil',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="person-outline" size={size} color={String(color)} />
            ),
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
