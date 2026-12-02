import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts, Glow, Radius, Space } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';
import { BookingParticipant } from '@/types/domain';
import { summarizeBookingParticipants } from '@/utils/attendanceRules';

interface ParticipantsLivePanelProps {
  bookingId: string;
  plannedCount: number;
  participants: BookingParticipant[];
  isBookingActive: boolean;
  receptionistMode?: boolean;
  onManualCheckInParticipant?: (participant: BookingParticipant) => void;
}

function formatTimeHHMM(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}

/**
 * US-06: élő résztvevői lista. Letisztult sorok: monogram, név, állapot pöttyel.
 */
export function ParticipantsLivePanel({
  bookingId,
  plannedCount,
  participants,
  isBookingActive,
  receptionistMode = false,
  onManualCheckInParticipant,
}: ParticipantsLivePanelProps) {
  const { palette } = useAppPalette();
  const summary = summarizeBookingParticipants(bookingId, participants, plannedCount);
  const allRows = [...summary.checkedIn, ...summary.confirmedNotArrived, ...summary.declined];

  return (
    <View style={[styles.wrap, { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.text }]}>Ki van már ott</Text>
        <View style={styles.live}>
          <View style={[styles.dot, { backgroundColor: palette.freeDot }]} />
          <Text style={[styles.liveText, { color: palette.textMuted }]}>Élő</Text>
        </View>
      </View>

      <View style={styles.counters}>
        <Counter value={summary.checkedInCount} label="megérkezett" color={palette.freeDot} />
        <Counter value={`${summary.goingCount}/${plannedCount}`} label="visszaigazolt" color={palette.ownDot} />
        {summary.notGoingCount > 0 ? (
          <Counter value={summary.notGoingCount} label="nem jön" color={palette.bookedDot} />
        ) : null}
      </View>

      {allRows.length === 0 ? (
        <Text style={[styles.empty, { color: palette.textMuted }]}>Még nincs visszajelzés.</Text>
      ) : (
        <View>
          {allRows.map((p, i) => {
            const arrived = Boolean(p.checkedInAt);
            const declined = !arrived && p.rsvpStatus === 'not_going';
            const dotColor = arrived ? palette.freeDot : declined ? palette.bookedDot : palette.ownDot;
            const statusText = arrived
              ? `Megérkezett ${formatTimeHHMM(p.checkedInAt)} · ${p.checkInMethod === 'manual' ? 'kézi' : 'GPS'}`
              : declined
                ? 'Nem jön'
                : 'Visszaigazolt, még nincs ott';

            return (
              <View
                key={p.id}
                style={[
                  styles.row,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                ]}>
                <View style={[styles.avatar, { backgroundColor: palette.surfaceMuted }]}>
                  <Text style={[styles.avatarText, { color: palette.textSecondary }]}>{initials(p.displayName)}</Text>
                  <View style={[styles.avatarDot, { backgroundColor: dotColor, borderColor: palette.surfaceElevated }]} />
                </View>
                <View style={styles.nameWrap}>
                  <Text
                    style={[styles.name, { color: declined ? palette.textMuted : palette.text }]}
                    numberOfLines={1}>
                    {p.displayName}
                    {p.isOrganizer ? <Text style={{ color: palette.textMuted }}> · szervező</Text> : null}
                  </Text>
                  <Text style={[styles.status, { color: palette.textMuted }]} numberOfLines={1}>
                    {statusText}
                  </Text>
                </View>

                {receptionistMode && isBookingActive && !arrived && onManualCheckInParticipant ? (
                  <Pressable
                    onPress={() => onManualCheckInParticipant(p)}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.displayName} kézi check-in`}
                    style={({ pressed }) => [styles.checkBtn, pressed && { opacity: 0.7 }]}>
                    <Text style={styles.checkBtnText}>Check-in</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Counter({ value, label, color }: { value: number | string; label: string; color: string }) {
  const { palette } = useAppPalette();
  return (
    <View style={styles.counter}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.counterValue, { color: palette.text }]}>{value}</Text>
      <Text style={[styles.counterLabel, { color: palette.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm + 2,
    gap: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: Fonts.semibold, fontSize: 14 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveText: { fontFamily: Fonts.medium, fontSize: 12 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  counters: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  counterValue: { fontFamily: Fonts.semibold, fontSize: 13, fontVariant: ['tabular-nums'] },
  counterLabel: { fontFamily: Fonts.regular, fontSize: 13 },
  empty: { fontFamily: Fonts.regular, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: Fonts.semibold, fontSize: 11 },
  avatarDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  nameWrap: { flex: 1, gap: 1 },
  name: { fontFamily: Fonts.medium, fontSize: 14 },
  status: { fontFamily: Fonts.regular, fontSize: 12, fontVariant: ['tabular-nums'] },
  checkBtn: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Glow.border,
    backgroundColor: Glow.fill,
    justifyContent: 'center',
  },
  checkBtnText: { fontFamily: Fonts.medium, fontSize: 13, color: '#FFFFFF' },
});
