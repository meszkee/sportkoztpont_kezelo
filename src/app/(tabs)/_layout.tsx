import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { getWebBlurStyle, Radius } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

function TabPillIcon({
  name,
  color,
  focused,
  activeBg,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
  activeBg: string;
}) {
  return (
    <View style={[styles.iconPill, focused && { backgroundColor: activeBg }]}>
      <Ionicons name={name} size={20} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { palette } = useAppPalette();
  const { currentUser } = useAppStore();
  const isPlayer = currentUser?.role === 'player';
  const isManager = currentUser?.role === 'manager';
  const isStaff = currentUser?.role === 'receptionist' || currentUser?.role === 'manager';
  const bottomPad = Platform.OS === 'web' ? 10 : Math.max(insets.bottom, 10);

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <AppHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: palette.primaryText,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarStyle: [
            {
              backgroundColor: palette.chromeBg,
              borderTopColor: palette.separator,
              borderTopWidth: StyleSheet.hairlineWidth,
              height: 62 + bottomPad,
              paddingTop: 6,
              paddingBottom: bottomPad,
            },
            getWebBlurStyle(24),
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
            fontWeight: '700',
            letterSpacing: -0.1,
            marginBottom: 0,
            paddingBottom: 0,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Időpontok',
            href: isPlayer ? '/(tabs)' : null,
            tabBarIcon: ({ color, focused }) => (
              <TabPillIcon
                name={focused ? 'calendar' : 'calendar-outline'}
                color={String(color)}
                focused={focused}
                activeBg={palette.primarySoft}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: isStaff ? 'Napi nézet' : 'Foglalásaim',
            tabBarIcon: ({ color, focused }) => (
              <TabPillIcon
                name={focused ? 'ticket' : 'ticket-outline'}
                color={String(color)}
                focused={focused}
                activeBg={palette.primarySoft}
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
              <TabPillIcon
                name={focused ? 'options' : 'options-outline'}
                color={String(color)}
                focused={focused}
                activeBg={palette.primarySoft}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profil',
            tabBarIcon: ({ color, focused }) => (
              <TabPillIcon
                name={focused ? 'person-circle' : 'person-circle-outline'}
                color={String(color)}
                focused={focused}
                activeBg={palette.primarySoft}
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
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
