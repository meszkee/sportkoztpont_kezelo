import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, Glow } from '@/constants/designSystem';

import { PalyaMark } from './PalyaLogo';

type IconPair = { on: keyof typeof Ionicons.glyphMap; off: keyof typeof Ionicons.glyphMap };

export const TAB_ICONS: Record<string, IconPair> = {
  index: { on: 'calendar', off: 'calendar-outline' },
  bookings: { on: 'ticket', off: 'ticket-outline' },
  admin: { on: 'options', off: 'options-outline' },
  profile: { on: 'person-circle', off: 'person-circle-outline' },
};

/**
 * „Nyúló címkés” lebegő menüsor: az aktív fül világos kapszulában mutatja
 * a nevét, a többi csak ikon. Jobbra külön körben a Pálya jel.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  hidden = [],
}: BottomTabBarProps & { hidden?: string[] }) {
  const insets = useSafeAreaInsets();
  const bottom = Platform.OS === 'web' ? 16 : Math.max(insets.bottom, 12);
  const routes = state.routes.filter((r) => !hidden.includes(r.name));

  const go = (routeKey: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(routeKey);
  };

  return (
    <View style={[styles.wrap, { paddingBottom: bottom }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {routes.map((route) => {
          const focused = state.routes[state.index]?.key === route.key;
          const opts = descriptors[route.key]?.options ?? {};
          const label = typeof opts.title === 'string' ? opts.title : route.name;
          const icon = TAB_ICONS[route.name] ?? { on: 'ellipse', off: 'ellipse-outline' };
          return focused ? (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: true }}
              accessibilityLabel={label}
              onPress={() => go(route.key, true)}
              style={styles.activePill}>
              <Ionicons name={icon.on} size={19} color="#0A0A0A" />
              <Text style={styles.activeLabel} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: false }}
              accessibilityLabel={label}
              onPress={() => go(route.key, false)}
              hitSlop={4}
              style={styles.iconBtn}>
              <Ionicons name={icon.off} size={22} color="#8D98B8" />
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Pálya kezdőlap"
        onPress={() => {
          const fallbackName = routes[0]?.name;
          const targetName = !hidden.includes('index') ? 'index' : fallbackName;
          const home = targetName ? state.routes.find((r) => r.name === targetName) : undefined;
          if (home) go(home.key, state.routes[state.index]?.key === home.key);
        }}
        style={styles.logo}>
        <PalyaMark size={24} color={Glow.lavender} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#070B14',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  bar: {
    flex: 1,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#0E1524',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 7,
  },
  activePill: {
    height: 44,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 22,
    backgroundColor: Glow.alabaster,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  activeLabel: { color: '#0A0A0A', fontFamily: Fonts.semibold, fontSize: 13 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  logo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    borderColor: 'rgba(229,228,226,0.35)',
    backgroundColor: '#0A0F1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
