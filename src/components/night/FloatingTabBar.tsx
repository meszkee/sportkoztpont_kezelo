import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts, Glow } from '@/constants/designSystem';

type IconPair = { on: keyof typeof Ionicons.glyphMap; off: keyof typeof Ionicons.glyphMap };

export const TAB_ICONS: Record<string, IconPair> = {
  index: { on: 'calendar', off: 'calendar-outline' },
  bookings: { on: 'ticket', off: 'ticket-outline' },
  admin: { on: 'options', off: 'options-outline' },
  reports: { on: 'bar-chart', off: 'bar-chart-outline' },
  profile: { on: 'person-circle', off: 'person-circle-outline' },
};

const BAR_HEIGHT = 58;
const PILL_HEIGHT = 44;
const COLLAPSED_W = 44;
const COMPACT_GAP = 8;
const ICON_LEFT = 12;
const ICON_BOX = 20;
const LABEL_GAP = 8;
const LABEL_PAD_RIGHT = 16;
const EXPANDED_CHROME_W = ICON_LEFT + ICON_BOX + LABEL_GAP + LABEL_PAD_RIGHT; // 56
const SPRING_CONFIG = { speed: 20, bounciness: 5, useNativeDriver: false } as const;

type TabItemProps = {
  label: string;
  icon: IconPair;
  focused: boolean;
  ready: boolean;
  expandedWidth: number;
  onPress: () => void;
};

function FloatingTabItem({
  label,
  icon,
  focused,
  ready,
  expandedWidth,
  onPress,
}: TabItemProps) {
  const [focusAnim] = useState(() => new Animated.Value(focused ? 1 : 0));

  useEffect(() => {
    Animated.spring(focusAnim, {
      toValue: focused ? 1 : 0,
      ...SPRING_CONFIG,
    }).start();
  }, [focused, focusAnim]);

  const inactiveIconOpacity = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const labelOpacity = focusAnim.interpolate({
    inputRange: [0.3, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const animatedWidth = focusAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [COLLAPSED_W, Math.max(COLLAPSED_W, expandedWidth)],
  });

  if (!ready) {
    return focused ? (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: true }}
        accessibilityLabel={label}
        onPress={onPress}
        style={styles.activePillFallback}>
        <View style={styles.iconBox}>
          <Ionicons name={icon.on} size={19} color="#0A0A0A" />
        </View>
        <Text style={styles.activeLabel} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    ) : (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: false }}
        accessibilityLabel={label}
        onPress={onPress}
        hitSlop={4}
        style={styles.iconBtn}>
        <Ionicons name={icon.off} size={22} color="#8D98B8" />
      </Pressable>
    );
  }

  return (
    <Animated.View style={[styles.tabSlot, { width: animatedWidth }]}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={onPress}
        hitSlop={focused ? 0 : 4}
        style={styles.tabPressable}>
        <View style={styles.iconBox}>
          <Animated.View
            style={[StyleSheet.absoluteFill, styles.iconCenter, { opacity: inactiveIconOpacity }]}>
            <Ionicons name={icon.off} size={22} color="#8D98B8" />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.iconCenter, { opacity: focusAnim }]}>
            <Ionicons name={icon.on} size={19} color="#0A0A0A" />
          </Animated.View>
        </View>
        <Animated.View style={[styles.labelWrap, { opacity: labelOpacity }]}>
          <Text style={styles.activeLabel} numberOfLines={1}>
            {label}
          </Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * „Nyúló címkés” lebegő menüsor: az aktív fül világos kapszulában mutatja
 * a nevét, a többi csak ikon, váltáskor a kapszula simán átcsúszik.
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
  const isCompact = routes.length <= 2;

  const [innerWidth, setInnerWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});
  const [pillLeft] = useState(() => new Animated.Value(0));
  const [pillWidth] = useState(() => new Animated.Value(COLLAPSED_W));
  const initializedLayoutRef = useRef<string | null>(null);

  const activeKey = state.routes[state.index]?.key;
  const activeIdx = Math.max(
    0,
    routes.findIndex((r) => r.key === activeKey),
  );

  const getExpandedWidth = (routeKey: string) => {
    const raw = EXPANDED_CHROME_W + (labelWidths[routeKey] ?? 0);
    if (!isCompact && innerWidth > 0 && routes.length > 1) {
      const maxAllowed = Math.max(COLLAPSED_W, innerWidth - (routes.length - 1) * (COLLAPSED_W + 4));
      return Math.min(raw, maxAllowed);
    }
    return raw;
  };

  const allLabelsMeasured = routes.every((r) => (labelWidths[r.key] ?? 0) > 0);
  const ready = allLabelsMeasured && (isCompact || innerWidth > 0);
  const layoutSignature = `${routes.map((r) => r.key).join('|')}:${isCompact ? 'c' : 'w'}`;

  const activeRouteKey = routes[activeIdx]?.key ?? '';
  const targetWidth = ready ? getExpandedWidth(activeRouteKey) : COLLAPSED_W;
  let targetLeft = 0;
  if (ready && routes.length > 1) {
    if (isCompact) {
      targetLeft = activeIdx * (COLLAPSED_W + COMPACT_GAP);
    } else {
      const totalTabsW = (routes.length - 1) * COLLAPSED_W + targetWidth;
      const gap = Math.max(0, (innerWidth - totalTabsW) / (routes.length - 1));
      targetLeft = activeIdx * (COLLAPSED_W + gap);
    }
  }

  useEffect(() => {
    if (!ready) return;
    if (initializedLayoutRef.current !== layoutSignature) {
      initializedLayoutRef.current = layoutSignature;
      pillLeft.setValue(targetLeft);
      pillWidth.setValue(targetWidth);
      return;
    }
    Animated.parallel([
      Animated.spring(pillLeft, { toValue: targetLeft, ...SPRING_CONFIG }),
      Animated.spring(pillWidth, { toValue: targetWidth, ...SPRING_CONFIG }),
    ]).start();
  }, [layoutSignature, pillLeft, pillWidth, ready, targetLeft, targetWidth]);

  const go = (routeKey: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(routeKey);
  };

  return (
    <View style={[styles.wrap, { paddingBottom: bottom }]} pointerEvents="box-none">
      <View style={[styles.bar, isCompact ? styles.barCompact : styles.barWide]} accessibilityRole="tablist">
        <View
          style={styles.measureRow}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants">
          {routes.map((route) => {
            const opts = descriptors[route.key]?.options ?? {};
            const label = typeof opts.title === 'string' ? opts.title : route.name;
            return (
              <Text
                key={route.key}
                style={styles.activeLabel}
                numberOfLines={1}
                onLayout={(e) => {
                  const w = Math.ceil(e.nativeEvent.layout.width);
                  if (w > 0) {
                    setLabelWidths((prev) => (prev[route.key] === w ? prev : { ...prev, [route.key]: w }));
                  }
                }}>
                {label}
              </Text>
            );
          })}
        </View>

        <View
          onLayout={(e) => setInnerWidth(e.nativeEvent.layout.width)}
          style={[styles.barInner, isCompact ? styles.barInnerCompact : styles.barInnerWide]}>
          {ready ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.slidingPill,
                {
                  left: pillLeft,
                  width: pillWidth,
                },
              ]}
            />
          ) : null}

          {routes.map((route) => {
            const focused = activeKey === route.key;
            const opts = descriptors[route.key]?.options ?? {};
            const label = typeof opts.title === 'string' ? opts.title : route.name;
            const icon = TAB_ICONS[route.name] ?? { on: 'ellipse', off: 'ellipse-outline' };
            return (
              <FloatingTabItem
                key={`${layoutSignature}:${route.key}`}
                label={label}
                icon={icon}
                focused={focused}
                ready={ready}
                expandedWidth={getExpandedWidth(route.key)}
                onPress={() => go(route.key, focused)}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: '#070B14',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: '#0E1524',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
  },
  barWide: {
    flex: 1,
    maxWidth: 420,
  },
  barCompact: {},
  barInner: {
    height: PILL_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  barInnerWide: {
    flex: 1,
    justifyContent: 'space-between',
  },
  barInnerCompact: {
    gap: COMPACT_GAP,
  },
  measureRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 1000,
    flexDirection: 'row',
    opacity: 0,
  },
  slidingPill: {
    position: 'absolute',
    top: 0,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    backgroundColor: Glow.alabaster,
  },
  tabSlot: {
    height: PILL_HEIGHT,
    overflow: 'hidden',
    borderRadius: PILL_HEIGHT / 2,
  },
  tabPressable: {
    flex: 1,
    height: PILL_HEIGHT,
    paddingLeft: ICON_LEFT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: ICON_BOX,
    height: ICON_BOX,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  iconCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelWrap: {
    marginLeft: LABEL_GAP,
    flexShrink: 0,
  },
  activePillFallback: {
    height: PILL_HEIGHT,
    paddingLeft: ICON_LEFT,
    paddingRight: LABEL_PAD_RIGHT,
    borderRadius: PILL_HEIGHT / 2,
    backgroundColor: Glow.alabaster,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LABEL_GAP,
    flexShrink: 1,
  },
  activeLabel: { color: '#0A0A0A', fontFamily: Fonts.semibold, fontSize: 13 },
  iconBtn: { width: COLLAPSED_W, height: PILL_HEIGHT, alignItems: 'center', justifyContent: 'center' },
});
