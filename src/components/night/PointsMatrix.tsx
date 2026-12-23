import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppPalette } from '@/context/AppStoreContext';

/**
 * Megbízhatósági pontszám pontmátrixként: 100 pötty, ahány pontod van
 * arányosan annyi világít. A korlátozási küszöb alatt narancsra vált.
 */
export function PointsMatrix({
  points,
  threshold = 50,
  maxPoints = 100,
}: {
  points: number;
  threshold?: number;
  maxPoints?: number;
}) {
  const { palette, isDark } = useAppPalette();
  const safeMax = Math.max(1, maxPoints);
  const clamped = Math.max(0, Math.min(safeMax, Math.round(points)));
  const litCount = Math.max(0, Math.min(100, Math.round((clamped / safeMax) * 100)));
  const low = clamped < threshold;
  const lit = low ? palette.warning : palette.primary;
  const unlit = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.09)';

  return (
    <View
      style={styles.grid}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Megbízhatósági pontszám"
      accessibilityValue={{ min: 0, max: safeMax, now: clamped }}>
      {Array.from({ length: 100 }, (_, i) => (
        <View key={i} style={styles.cell}>
          <View style={[styles.dot, { backgroundColor: i < litCount ? lit : unlit }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -2.5 },
  cell: { width: '5%', aspectRatio: 1, padding: 2.5 },
  dot: { flex: 1, borderRadius: 999 },
});
