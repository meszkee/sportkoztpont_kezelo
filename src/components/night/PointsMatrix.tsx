import React from 'react';
import { StyleSheet, View } from 'react-native';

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
  const safeMax = Math.max(1, maxPoints);
  const clamped = Math.max(0, Math.min(safeMax, Math.round(points)));
  const litCount = Math.max(0, Math.min(100, Math.round((clamped / safeMax) * 100)));
  const low = clamped < threshold;
  const lit = low ? '#FF8A2A' : '#5C84FF';
  return (
    <View
      style={styles.grid}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Megbízhatósági pontszám"
      accessibilityValue={{ min: 0, max: safeMax, now: clamped }}>
      {Array.from({ length: 100 }, (_, i) => (
        <View key={i} style={styles.cell}>
          <View style={[styles.dot, { backgroundColor: i < litCount ? lit : '#1E2842' }]} />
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
