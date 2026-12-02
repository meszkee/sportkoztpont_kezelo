import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { IOSButton } from '@/components/ios/IOSPrimitives';
import { IOSType, Radius, Space } from '@/constants/designSystem';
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
  const allRows = [
    ...summary.checkedIn,
    ...summary.confirmedNotArrived,
    ...summary.declined,
  ];

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: palette.glassBgSubtle,
          borderColor: palette.glassStroke,
        },
      ]}>
      <View style={styles.topHeader}>
        <View style={styles.titleRow}>
          <Ionicons name="people-outline" size={15} color={palette.primaryText} />
          <Text style={[IOSType.footnote, { color: palette.text, fontWeight: '700' }]}>
            Résztvevők és élő jelenlét
          </Text>
        </View>
        <View style={[styles.liveBadge, { backgroundColor: palette.primarySoft }]}>
          <View style={[styles.liveDot, { backgroundColor: palette.freeDot }]} />
          <Text style={[styles.liveText, { color: palette.primaryText }]}>Élő</Text>
        </View>
      </View>

      <View style={styles.countersRow}>
        <View style={[styles.counterPill, { backgroundColor: palette.freeBg }]}>
          <Text style={[styles.counterText, IOSType.tabular, { color: palette.freeText }]}>
            Megérkezett: {summary.checkedInCount}
          </Text>
        </View>
        <View style={[styles.counterPill, { backgroundColor: palette.ownBg }]}>
          <Text style={[styles.counterText, IOSType.tabular, { color: palette.ownText }]}>
            Visszaigazolt: {summary.goingCount}/{plannedCount}
          </Text>
        </View>
        {summary.notGoingCount > 0 ? (
          <View style={[styles.counterPill, { backgroundColor: palette.bookedBg }]}>
            <Text style={[styles.counterText, IOSType.tabular, { color: palette.bookedText }]}>
              Nem jön: {summary.notGoingCount}
            </Text>
          </View>
        ) : null}
      </View>

      {allRows.length === 0 ? (
        <Text style={[IOSType.caption, { color: palette.textMuted }]}>
          Még nincs rögzített résztvevői visszajelzés.
        </Text>
      ) : (
        <View style={styles.rows}>
          {allRows.map((p) => {
            const arrived = Boolean(p.checkedInAt);
            const declined = !arrived && p.rsvpStatus === 'not_going';

            let badgeLabel = 'Visszaigazolt, még nincs ott';
            let badgeBg: string = palette.ownBg;
            let badgeColor: string = palette.ownText;
            let iconName: keyof typeof Ionicons.glyphMap = 'time-outline';

            if (arrived) {
              const method = p.checkInMethod === 'manual' ? 'Kézi' : 'GPS';
              badgeLabel = `Megérkezett • ${formatTimeHHMM(p.checkedInAt)} (${method})`;
              badgeBg = palette.freeBg;
              badgeColor = palette.freeText;
              iconName = 'checkmark-circle';
            } else if (declined) {
              badgeLabel = 'Nem jön';
              badgeBg = palette.bookedBg;
              badgeColor = palette.bookedText;
              iconName = 'close-circle-outline';
            }

            return (
              <View key={p.id} style={styles.participantRow}>
                <View style={styles.nameWrap}>
                  <Text style={[IOSType.footnote, { color: palette.text, fontWeight: '600' }]}>
                    {p.displayName}
                    {p.isOrganizer ? ' (szervező)' : ''}
                  </Text>
                  <View style={[styles.statusChip, { backgroundColor: badgeBg }]}>
                    <Ionicons name={iconName} size={12} color={badgeColor} />
                    <Text style={[styles.statusChipText, IOSType.tabular, { color: badgeColor }]}>
                      {badgeLabel}
                    </Text>
                  </View>
                </View>

                {receptionistMode && isBookingActive && !arrived && onManualCheckInParticipant ? (
                  <IOSButton
                    label="Check-in"
                    compact
                    variant="secondary"
                    onPress={() => onManualCheckInParticipant(p)}
                  />
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Space.sm,
    gap: 8,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveText: {
    fontSize: 10,
    fontWeight: '800',
  },
  countersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  counterPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  counterText: {
    fontSize: 11,
    fontWeight: '700',
  },
  rows: {
    gap: 6,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameWrap: {
    flex: 1,
    gap: 3,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  statusChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
