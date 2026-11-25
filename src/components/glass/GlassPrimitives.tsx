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

export function AmbientBackdrop({ accentColor }: { accentColor?: string }) {
  const { palette, isDark } = useAppPalette();
  const primaryGlow = accentColor ?? palette.primary;
  const pulse = useRef(new Animated.Value(0.85)).current;
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    pulse.setValue(0.5);
    Animated.timing(pulse, {
      toValue: 1,
      duration: 520,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [primaryGlow, pulse]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 4600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 4600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [drift]);

  const orb1X = drift.interpolate({ inputRange: [0, 1], outputRange: [-18, 18] });
  const orb1Y = drift.interpolate({ inputRange: [0, 1], outputRange: [-12, 14] });
  const orb1Scale = drift.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.08] });

  const orb2X = drift.interpolate({ inputRange: [0, 1], outputRange: [16, -16] });
  const orb2Y = drift.interpolate({ inputRange: [0, 1], outputRange: [14, -12] });

  const webBlur =
    Platform.OS === 'web'
      ? ({ filter: 'blur(72px)' } as ViewStyle)
      : {};

  return (
    <View style={styles.backdropRoot} pointerEvents="none">
      <Animated.View
        style={[
          styles.orbTopRight,
          webBlur,
          {
            backgroundColor: primaryGlow,
            opacity: Animated.multiply(pulse, isDark ? 0.26 : 0.20),
            transform: [
              { translateX: orb1X },
              { translateY: orb1Y },
              { scale: orb1Scale },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orbMidLeft,
          webBlur,
          {
            backgroundColor: palette.accent,
            opacity: Animated.multiply(pulse, isDark ? 0.12 : 0.15),
            transform: [{ translateX: orb2X }, { translateY: orb2Y }],
          },
        ]}
      />
      <View
        style={[
          styles.orbBottomRight,
          webBlur,
          {
            backgroundColor: palette.primary,
            opacity: isDark ? 0.16 : 0.11,
          },
        ]}
      />
    </View>
  );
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
  backdropRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  orbTopRight: {
    position: 'absolute',
    top: -110,
    right: -80,
    width: 340,
    height: 340,
    borderRadius: 170,
  },
  orbMidLeft: {
    position: 'absolute',
    top: 220,
    left: -120,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  orbBottomRight: {
    position: 'absolute',
    bottom: -90,
    right: -40,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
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
