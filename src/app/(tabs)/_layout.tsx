import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/AppHeader';
import { getFloatingShadow, getWebBlurStyle, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

const BAR_HEIGHT = 68;
const BAR_MAX_WIDTH = 360;

type IconName = keyof typeof Ionicons.glyphMap;

/** Round icon "bubble" — filled ink circle when the tab is active. */
function TabBubble({
  focused,
  icon,
  iconActive,
  palette,
}: {
  focused: boolean;
  icon: IconName;
  iconActive: IconName;
  palette: ReturnType<typeof useAppPalette>['palette'];
}) {
  return (
    <View
      style={[
        styles.bubble,
        { backgroundColor: focused ? palette.primary : palette.surfaceElevated },
      ]}>
      <Ionicons
        name={focused ? iconActive : icon}
        size={21}
        color={focused ? palette.onPrimary : palette.text}
      />
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { palette, isDark } = useAppPalette();
  const { currentUser } = useAppStore();
  const isManager = currentUser?.role === 'manager';

  const bottomOffset = Platform.OS === 'web' ? Space.lg : Math.max(insets.bottom, Space.lg);
  const sideMargin = Math.max(Space.xl, (width - BAR_MAX_WIDTH) / 2);

  return (
    <View style={[styles.root, { backgroundColor: palette.canvas }]}>
      <AppHeader />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          tabBarActiveTintColor: palette.onPrimary,
          tabBarInactiveTintColor: palette.text,
          sceneStyle: { backgroundColor: palette.canvas },
          tabBarStyle: [
            {
              position: 'absolute',
              left: sideMargin,
              right: sideMargin,
              bottom: bottomOffset,
              height: BAR_HEIGHT,
              paddingTop: 0,
              paddingBottom: 0,
              paddingHorizontal: 6,
              borderRadius: BAR_HEIGHT / 2,
              borderTopWidth: 0,
              backgroundColor: palette.chromeBg,
            },
            getFloatingShadow(isDark),
            getWebBlurStyle(),
          ],
          tabBarItemStyle: {
            height: BAR_HEIGHT,
            paddingVertical: 0,
            justifyContent: 'center',
            alignItems: 'center',
          },
          tabBarIconStyle: {
            width: 52,
            height: 52,
            marginTop: 0,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Időpontok',
            tabBarIcon: ({ focused }) => (
              <TabBubble
                focused={focused}
                icon="home-outline"
                iconActive="home"
                palette={palette}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="bookings"
          options={{
            title: currentUser?.role === 'receptionist' ? 'Napi nézet' : 'Foglalásaim',
            tabBarIcon: ({ focused }) => (
              <TabBubble
                focused={focused}
                icon="calendar-clear-outline"
                iconActive="calendar-clear"
                palette={palette}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="admin"
          options={{
            title: 'Pályák',
            href: isManager ? '/(tabs)/admin' : null,
            tabBarIcon: ({ focused }) => (
              <TabBubble
                focused={focused}
                icon="stats-chart-outline"
                iconActive="stats-chart"
                palette={palette}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profil',
            tabBarIcon: ({ focused }) => (
              <TabBubble
                focused={focused}
                icon="person-outline"
                iconActive="person"
                palette={palette}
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
  bubble: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
