import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

import { getGlassStyle, Radius } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function AmbientBackdrop(_props: { accentColor?: string }) {
  return null;
}

interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  children: React.ReactNode;
  style?: PressableProps['style'];
  containerStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
}

export function AnimatedPressable({
  children,
  style,
  containerStyle,
  scaleTo = 0.965,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: AnimatedPressableProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn: PressableProps['onPressIn'] = (e) => {
    if (!disabled) {
      Animated.spring(scale, {
        toValue: scaleTo,
        useNativeDriver: USE_NATIVE_DRIVER,
        speed: 45,
        bounciness: 4,
      }).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut: PressableProps['onPressOut'] = (e) => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 35,
      bounciness: 6,
    }).start();
    onPressOut?.(e);
  };

  return (
    <Animated.View style={[containerStyle, { transform: [{ scale }] }]}>
      <Pressable
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}
        {...rest}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function FadeSlideIn({
  children,
  delay = 0,
  duration = 340,
  distance = 14,
  scaleFrom = 0.97,
  triggerKey,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  duration?: number;
  distance?: number;
  scaleFrom?: number;
  triggerKey?: string | number;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [progress, delay, duration, triggerKey]);

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });

  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [scaleFrom, 1],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY }, { scale }],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

export function GlassCard({
  children,
  style,
  strength = 'regular',
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  strength?: 'subtle' | 'regular' | 'strong';
}) {
  const { palette, isDark } = useAppPalette();

  return (
    <View style={[styles.glassCard, getGlassStyle(isDark, strength), style]}>
      <View
        pointerEvents="none"
        style={[styles.specularLine, { backgroundColor: palette.glassHighlight }]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  glassCard: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  specularLine: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: StyleSheet.hairlineWidth,
    opacity: 0.7,
    zIndex: 1,
  },
});
