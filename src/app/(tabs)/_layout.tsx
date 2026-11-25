import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { getWebBlurStyle } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { palette } = useAppPalette();
  const { currentUser } = useAppStore();
  const isManager = currentUser?.role === 'manager';
  const bottomPad = Platform.OS === 'web' ? 10 : Math.max(insets.bottom, 10);

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <AppHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarStyle: [
            {
              backgroundColor: palette.chromeBg,
              borderTopColor: palette.separator,
              borderTopWidth: StyleSheet.hairlineWidth,
              height: 58 + bottomPad,
              paddingTop: 8,
              paddingBottom: bottomPad,
            },
            getWebBlurStyle(),
          ],
          tabBarItemStyle: {
            paddingVertical: 0,
            justifyContent: 'center',
          },
          tabBarIconStyle: {
            marginTop: 0,
            marginBottom: 2,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            lineHeight: 15,
            fontWeight: '600',
            letterSpacing: -0.1,
            marginBottom: 0,
            paddingBottom: 0,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Időpontok',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name={focused ? 'calendar' : 'calendar-outline'}
                size={22}
                color={String(color)}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: currentUser?.role === 'receptionist' ? 'Napi nézet' : 'Foglalásaim',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name={focused ? 'ticket' : 'ticket-outline'}
                size={22}
                color={String(color)}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="admin"
          options={{
            title: 'Pályák',
            href: isManager ? '/(tabs)/admin' : null,
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name={focused ? 'options' : 'options-outline'}
                size={22}
                color={String(color)}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profil',
            tabBarIcon: ({ color, focused }) => (
              <Ionicons
                name={focused ? 'person-circle' : 'person-circle-outline'}
                size={22}
                color={String(color)}
              />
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
