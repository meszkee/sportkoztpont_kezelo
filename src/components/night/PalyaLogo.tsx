import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Fonts, Glow } from '@/constants/designSystem';

/**
 * A „Pálya” jel: vastag, lekerekített „P”, amelynek öble a pálya
 * felezőkörét idézi, benne a középponttal. Csak View-kból áll,
 * így nem kell hozzá SVG csomag.
 */
export function PalyaMark({ size = 28, color = Glow.lavender }: { size?: number; color?: string }) {
  const t = Math.max(3, Math.round(size * 0.15));
  const bowlW = size * 0.74;
  const bowlH = size * 0.6;
  const dot = size * 0.18;
  return (
    <View style={{ width: size * 0.8, height: size }} accessibilityElementsHidden importantForAccessibility="no">
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: t,
          height: size,
          borderRadius: t / 2,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: bowlW,
          height: bowlH,
          borderWidth: t,
          borderColor: color,
          borderTopLeftRadius: t,
          borderBottomLeftRadius: t / 2,
          borderTopRightRadius: bowlH / 2,
          borderBottomRightRadius: bowlH / 2,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: bowlW / 2 + t / 4 - dot / 2,
          top: bowlH / 2 - dot / 2,
          width: dot,
          height: dot,
          borderRadius: dot / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** Jel + „Pálya” felirat a bejelentkezéshez. */
export function PalyaLogo({ size = 36, color = Glow.lavender }: { size?: number; color?: string }) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="Pálya">
      <PalyaMark size={size} color={color} />
      <Text style={[styles.word, { color, fontSize: size * 0.9, lineHeight: size }]}>Pálya</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { fontFamily: Fonts.logo, letterSpacing: -0.8 },
});
