import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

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
  defaultExpanded?: boolean;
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
  defaultExpanded = false,
  onManualCheckInParticipant,
}: ParticipantsLivePanelProps) {
  const { palette } = useAppPalette();
  const [expanded, setExpanded] = useState(defaultExpanded);

  const summary = summarizeBookingParticipants(bookingId, participants, plannedCount);
  const allRows = [
    ...summary.checkedIn,
    ...summary.confirmedNotArrived,
    ...summary.declined,
  ];

  const summaryParts = [
    `${summary.checkedInCount} érkezett`,
    `${summary.goingCount}/${plannedCount} jön`,
  ];
  if (summary.notGoingCount > 0) {
    summaryParts.push(`${summary.notGoingCount} nem jön`);
  }

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: palette.surfaceSubtle,
          borderColor: palette.separator,
        },
      ]}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`Résztvevők: ${summaryParts.join(', ')}`}
        style={({ pressed }) => [styles.headerRow, { opacity: pressed ? 0.7 : 1 }]}>
        <View style={styles.headerLeft}>
          <Ionicons name="people-outline" size={16} color={palette.textMuted} />
          <Text style={[IOSType.footnote, { color: palette.text, fontWeight: '700' }]}>
            Résztvevők
          </Text>
          <Text
            style={[IOSType.caption, IOSType.tabular, styles.summaryText, { color: palette.textMuted }]}
            numberOfLines={1}>
            {summaryParts.join(' · ')}
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={palette.textMuted}
        />
      </Pressable>

      {expanded ? (
        <View style={[styles.body, { borderTopColor: palette.separator }]}>
          {allRows.length === 0 ? (
            <Text style={[IOSType.caption, styles.emptyText, { color: palette.textMuted }]}>
              Még nincs rögzített visszajelzés.
            </Text>
          ) : (
            allRows.map((p, idx) => {
              const arrived = Boolean(p.checkedInAt);
              const declined = !arrived && p.rsvpStatus === 'not_going';

              let dotColor: string = palette.ownDot;
              let statusText = 'Jön';
              let statusColor: string = palette.textMuted;

              if (arrived) {
                const method = p.checkInMethod === 'manual' ? 'Kézi' : 'GPS';
                const timeStr = formatTimeHHMM(p.checkedInAt);
                dotColor = palette.freeDot;
                statusText = timeStr ? `${timeStr} · ${method}` : method;
                statusColor = palette.freeText;
              } else if (declined) {
                dotColor = palette.bookedDot;
                statusText = 'Nem jön';
                statusColor = palette.textMuted;
              }

              return (
                <View
                  key={p.id}
                  style={[
                    styles.participantRow,
                    idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                  ]}>
                  <View style={styles.nameGroup}>
                    <View style={[styles.dot, { backgroundColor: dotColor }]} />
                    <Text
                      style={[IOSType.footnote, styles.nameText, { color: palette.text }]}
                      numberOfLines={1}>
                      {p.displayName}
                      {p.isOrganizer ? ' (szervező)' : ''}
                    </Text>
                  </View>

                  <View style={styles.rightGroup}>
                    <Text style={[IOSType.caption, IOSType.tabular, { color: statusColor }]}>
                      {statusText}
                    </Text>
                    {receptionistMode && isBookingActive && !arrived && onManualCheckInParticipant ? (
                      <IOSButton
                        label="Check-in"
                        compact
                        variant="secondary"
                        onPress={() => onManualCheckInParticipant(p)}
                      />
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: Radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerRow: {
    minHeight: 40,
    paddingHorizontal: Space.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  summaryText: {
    flexShrink: 1,
  },
  body: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Space.sm + 2,
  },
  emptyText: {
    paddingVertical: Space.sm,
  },
  participantRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
    paddingVertical: 6,
  },
  nameGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  nameText: {
    flexShrink: 1,
    fontWeight: '500',
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
});
