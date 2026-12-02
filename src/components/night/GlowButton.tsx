import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, ViewStyle } from 'react-native';

import { Fonts, getGlowStyle, Glow } from '@/constants/designSystem';

type Props = {
  label: string;
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
};

/**
 * Fő gomb: sötét kitöltés, vékony kék keret, halvány kék fény, kék ikon.
 * A „secondary” változat ugyanaz a forma, izzás nélkül.
 */
export function GlowButton({
  label,
  onPress,
  icon,
  variant = 'primary',
  disabled,
  loading,
  style,
  accessibilityLabel,
}: Props) {
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : styles.secondary,
        primary && getGlowStyle(),
        primary && webInnerGlow,
        pressed && { transform: [{ scale: 0.98 }], opacity: 0.92 },
        (disabled || loading) && { opacity: 0.5 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          <Text style={[styles.label, !primary && { color: Glow.alabaster }]}>{label}</Text>
          {icon ? <Ionicons name={icon} size={22} color={primary ? Glow.icon : '#A9B3CF'} /> : null}
        </>
      )}
    </Pressable>
  );
}

const webInnerGlow =
  Platform.OS === 'web'
    ? ({
        backgroundImage:
          'radial-gradient(90% 120% at 50% 130%, rgba(61,107,255,0.28), rgba(61,107,255,0) 60%)',
      } as ViewStyle)
    : null;

const styles = StyleSheet.create({
  base: {
    height: 60,
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  primary: {
    backgroundColor: Glow.fill,
    borderWidth: 1.5,
    borderColor: Glow.border,
  },
  secondary: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(229,228,226,0.2)',
  },
  label: {
    color: '#FFFFFF',
    fontFamily: Fonts.medium,
    fontSize: 16,
    letterSpacing: 0.2,
  },
});
