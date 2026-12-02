import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Megbízhatósági pontszám pontmátrixként: 100 pötty, ahány pontod van,
 * annyi világít. 50 pont alatt narancsra vált.
 */
export function PointsMatrix({ points }: { points: number }) {
  const p = Math.max(0, Math.min(100, Math.round(points)));
  const low = p < 50;
  const lit = low ? '#FF8A2A' : '#5C84FF';
  return (
    <View
      style={styles.grid}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Megbízhatósági pontszám"
      accessibilityValue={{ min: 0, max: 100, now: p }}>
      {Array.from({ length: 100 }, (_, i) => (
        <View key={i} style={styles.cell}>
          <View style={[styles.dot, { backgroundColor: i < p ? lit : '#1E2842' }]} />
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
