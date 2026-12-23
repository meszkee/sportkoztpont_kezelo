import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityActionEvent,
  Animated,
  Easing,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { Fonts, getGlowStyle, Glow } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';

const KNOB = 52;
const PAD = 5;

type Props = {
  label: string;
  doneLabel: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  style?: ViewStyle;
};

/**
 * Csúszkás megerősítés: a fogantyút jobbra kell húzni. 85% fölött teljesít,
 * különben visszaugrik. Koppintással / képernyőolvasóval is működik.
 */
export function SwipeToConfirm({ label, doneLabel, onConfirm, disabled, style }: Props) {
  const { palette, isDark } = useAppPalette();
  const [width, setWidth] = useState(0);
  const [done, setDone] = useState(false);
  const x = useRef(new Animated.Value(0)).current;
  const max = Math.max(0, width - KNOB - PAD * 2);
  const maxRef = useRef(0);
  maxRef.current = max;
  const moved = useRef(false);

  useEffect(() => {
    if (disabled && !done) x.setValue(0);
  }, [disabled, done, x]);

  const finish = () => {
    if (done) return;
    setDone(true);
    Animated.timing(x, {
      toValue: maxRef.current,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => {
      setTimeout(() => {
        Promise.resolve(onConfirm()).catch(() => {});
      }, 250);
    });
  };

  const reset = () => {
    Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !disabled && !done,
        onMoveShouldSetPanResponder: (_e, g) => !disabled && !done && Math.abs(g.dx) > 4,
        onPanResponderGrant: () => {
          moved.current = false;
        },
        onPanResponderMove: (_e, g) => {
          if (Math.abs(g.dx) > 4) moved.current = true;
          x.setValue(Math.max(0, Math.min(maxRef.current, g.dx)));
        },
        onPanResponderRelease: (_e, g) => {
          if (!moved.current) return; // koppintás: a Pressable kezeli
          if (g.dx >= maxRef.current * 0.85) finish();
          else reset();
        },
        onPanResponderTerminate: reset,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [disabled, done],
  );

  const fillWidth = x.interpolate({ inputRange: [0, Math.max(1, max)], outputRange: [KNOB + PAD * 2, Math.max(KNOB + PAD * 2, width)] });
  const labelOpacity = x.interpolate({ inputRange: [0, Math.max(1, max * 0.7)], outputRange: [1, 0], extrapolate: 'clamp' });

  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'activate') finish();
  };

  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[
        styles.track,
        isDark
          ? [getGlowStyle(), webInnerGlow]
          : { backgroundColor: '#E6EEFC', borderColor: palette.primary },
        disabled && { opacity: 0.45 },
        style,
      ]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={done ? doneLabel : `${label}. Húzd jobbra, vagy koppints duplán.`}
      accessibilityState={{ disabled: !!disabled }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onAction}>
      <Animated.View
        style={[
          styles.fill,
          !isDark && { backgroundColor: palette.primary },
          {
            width: done ? '100%' : fillWidth,
            opacity: done ? 1 : x.interpolate({ inputRange: [0, 8], outputRange: [0, 1], extrapolate: 'clamp' }),
          },
        ]}
      />
      <Animated.Text
        style={[
          styles.label,
          !isDark && { color: palette.primaryText },
          { opacity: done ? 0 : labelOpacity },
        ]}
        numberOfLines={1}>
        {label}
      </Animated.Text>
      {done ? (
        <Text style={[styles.label, styles.doneLabel]} numberOfLines={1}>
          {doneLabel}
        </Text>
      ) : null}
      <Animated.View style={[styles.knobWrap, { transform: [{ translateX: x }] }]} {...responder.panHandlers}>
        <Pressable
          disabled={disabled || done}
          onPress={() => {
            if (!moved.current) finish();
          }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.knob,
            !isDark && { backgroundColor: palette.primary, borderColor: palette.primaryDark },
          ]}>
          <Ionicons name={done ? 'checkmark' : 'chevron-forward'} size={22} color="#FFFFFF" />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const webInnerGlow =
  Platform.OS === 'web'
    ? ({
        backgroundImage:
          'radial-gradient(90% 120% at 50% 130%, rgba(61,107,255,0.22), rgba(61,107,255,0) 60%)',
        userSelect: 'none',
        touchAction: 'none',
      } as unknown as ViewStyle)
    : null;

const styles = StyleSheet.create({
  track: {
    height: 64,
    borderRadius: 32,
    backgroundColor: Glow.fill,
    borderWidth: 1.5,
    borderColor: Glow.border,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 32,
    backgroundColor: 'rgba(61,107,255,0.4)',
  },
  label: {
    position: 'absolute',
    left: KNOB + PAD,
    right: 0,
    textAlign: 'center',
    color: '#FFFFFF',
    fontFamily: Fonts.medium,
    fontSize: 16,
  },
  doneLabel: { left: 0, right: KNOB + PAD },
  knobWrap: { position: 'absolute', left: PAD, top: PAD - 1.5 },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#3D6BFF',
    borderWidth: 1,
    borderColor: 'rgba(160,190,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
