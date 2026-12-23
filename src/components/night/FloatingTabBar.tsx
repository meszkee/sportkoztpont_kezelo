import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, getCardShadow, Glow } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';

type IconPair = { on: keyof typeof Ionicons.glyphMap; off: keyof typeof Ionicons.glyphMap };

export const TAB_ICONS: Record<string, IconPair> = {
  index: { on: 'calendar', off: 'calendar-outline' },
  bookings: { on: 'ticket', off: 'ticket-outline' },
  admin: { on: 'options', off: 'options-outline' },
  reports: { on: 'bar-chart', off: 'bar-chart-outline' },
  profile: { on: 'person-circle', off: 'person-circle-outline' },
};

const BAR_HEIGHT = 56;
const PILL_HEIGHT = 46;
const BAR_PAD = 5;
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Egyenlő szélességű, kompakt lebegő menüsor: minden fülön ikon és rövid felirat
 * látható, az aktív kapszula pedig GPU-gyorsított translateX animációval csúszik.
 */
export function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  hidden = [],
}: BottomTabBarProps & { hidden?: string[] }) {
  const { palette, isDark } = useAppPalette();
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bottom = Platform.OS === 'web' ? 12 : Math.max(insets.bottom + 14, 30);
  const routes = state.routes.filter((r) => !hidden.includes(r.name));

  const wrapBg = isDark ? '#070B14' : palette.canvas;
  const barBg = isDark ? '#0E1524' : '#FFFFFF';
  const barBorder = isDark ? 'rgba(255,255,255,0.08)' : palette.border;
  const activePillBg = isDark ? Glow.alabaster : palette.primary;
  const activeFg = isDark ? '#0A0A0A' : palette.onPrimary;
  const inactiveFg = isDark ? '#8D98B8' : palette.textMuted;

  const maxAvailable = Math.max(180, windowWidth - 28);
  const idealBarWidth = routes.length <= 2 ? 228 : routes.length === 3 ? 310 : 372;
  const barWidth = Math.min(idealBarWidth, maxAvailable);
  const innerWidth = barWidth - BAR_PAD * 2;
  const tabWidth = routes.length > 0 ? innerWidth / routes.length : innerWidth;

  const activeKey = state.routes[state.index]?.key;
  const activeIdx = Math.max(
    0,
    routes.findIndex((r) => r.key === activeKey),
  );

  const targetX = activeIdx * tabWidth;
  const translateX = useRef(new Animated.Value(targetX)).current;
  const layoutKey = `${routes.map((r) => r.key).join('|')}:${Math.round(tabWidth)}`;
  const prevLayoutKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (prevLayoutKeyRef.current !== layoutKey) {
      prevLayoutKeyRef.current = layoutKey;
      translateX.setValue(targetX);
      return;
    }
    Animated.spring(translateX, {
      toValue: targetX,
      stiffness: 420,
      damping: 34,
      mass: 0.85,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [layoutKey, targetX, translateX]);

  const go = (routeKey: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(routeKey);
  };

  return (
    <View
      style={[styles.wrap, { paddingBottom: bottom, backgroundColor: wrapBg }]}
      pointerEvents="box-none">
      <View
        style={[
          styles.bar,
          {
            width: barWidth,
            backgroundColor: barBg,
            borderColor: barBorder,
          },
          !isDark && getCardShadow(false),
        ]}
        accessibilityRole="tablist">
        <View style={styles.barInner}>
          {routes.length > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingPill,
                {
                  width: tabWidth,
                  backgroundColor: activePillBg,
                  transform: [{ translateX }],
                },
              ]}
            />
          ) : null}

          {routes.map((route) => {
            const focused = activeKey === route.key;
            const opts = descriptors[route.key]?.options ?? {};
            const label = typeof opts.title === 'string' ? opts.title : route.name;
            const icon = TAB_ICONS[route.name] ?? { on: 'ellipse', off: 'ellipse-outline' };
            const fg = focused ? activeFg : inactiveFg;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={() => go(route.key, focused)}
                style={[styles.tabPressable, { width: tabWidth }]}>
                <Ionicons name={focused ? icon.on : icon.off} size={20} color={fg} />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    {
                      color: fg,
                      fontFamily: focused ? Fonts.semibold : Fonts.medium,
                    },
                  ]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    padding: BAR_PAD,
  },
  barInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: PILL_HEIGHT / 2,
    overflow: 'hidden',
  },
  slidingPill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
  },
  tabPressable: {
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    zIndex: 1,
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 13,
    paddingHorizontal: 4,
  },
});
