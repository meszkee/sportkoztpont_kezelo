import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet } from 'react-native';

/** Ködös sötétkék színátmenet a képernyők tetején („Éjszakai csarnok”). */
export function NightBackground({ variant = 'default' }: { variant?: 'default' | 'mist' }) {
  if (variant === 'mist') {
    return (
      <LinearGradient
        pointerEvents="none"
        colors={['#081426', '#13294A', '#3E5A82', '#8EA3C2']}
        locations={[0, 0.38, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />
    );
  }
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['#0C1C36', '#0A1426', '#070B14']}
      locations={[0, 0.3, 0.6]}
      style={StyleSheet.absoluteFill}
    />
  );
}
