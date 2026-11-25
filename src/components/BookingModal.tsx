import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSeparator,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import { IOSType, Radius, Space, SPORT_META } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import {
  checkUserBookingLimit,
  formatCurrency,
  formatHourRange,
  getRelatedCourtIds,
} from '@/utils/bookingRules';

interface BookingModalProps {
  visible: boolean;
  court: Court | null;
  dateKey: string;
  hour: number | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function BookingModal({
  visible,
  court,
  dateKey,
  hour,
  onClose,
  onSuccess,
}: BookingModalProps) {
  const { palette } = useAppPalette();
  const { state, currentUser, createBooking } = useAppStore();
  const [participants, setParticipants] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (court) {
      setParticipants(court.recommendedCapacity || 10);
    }
    setError(null);
    setSubmitting(false);
  }, [court, visible]);

  if (!court || hour === null) return null;

  const limitCheck = currentUser
    ? checkUserBookingLimit(currentUser, state.bookings)
    : { allowed: false, reason: 'Jelentkezz be a foglaláshoz.', activeCount: 0 };

  const perPerson = Math.round(court.hourlyRate / Math.max(1, participants));
  const { parentCourt, childCourts } = getRelatedCourtIds(court, state.courts);

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await createBooking(court.id, dateKey, hour, participants);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen foglalás.');
        return;
      }
      onSuccess(`${court.name} lefoglalva (${dateKey}, ${formatHourRange(hour)}).`);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }]}>
        <View style={[styles.sheet, { backgroundColor: palette.canvas }]}>
          <View style={{ backgroundColor: palette.surface }}>
            <IOSSheetHeader title="Foglalás megerősítése" onClose={onClose} />
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {/* Court & Slot summary */}
            <IOSGroupedCard style={styles.summaryCard}>
              <View style={styles.titleRow}>
                <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
                  <SportIcon sport={court.sport} size={22} color={palette.primary} />
                </View>
                <View style={styles.headerText}>
                  <Text style={[IOSType.headline, { color: palette.text }]}>{court.name}</Text>
                  <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
                    {SPORT_META[court.sport].label} • {dateKey} • {formatHourRange(hour)}
                  </Text>
                </View>
              </View>
            </IOSGroupedCard>

            {/* Divisible hall explanation (US-12) */}
            {parentCourt || childCourts.length > 0 ? (
              <IOSBanner
                tone="info"
                icon="git-branch-outline"
                text={
                  parentCourt
                    ? `Részpálya (${parentCourt.name} része). A többi részpálya továbbra is szabad marad másoknak.`
                    : `Osztható egész terem: a foglalás idejére a részpályák (${childCourts.map((c) => c.name).join(', ')}) nem foglalhatók.`
                }
              />
            ) : null}

            {/* Inset Grouped Pricing & Stepper */}
            <IOSGroupedCard>
              <View style={styles.priceRow}>
                <Text style={[IOSType.callout, { color: palette.textSecondary }]}>Óradíj</Text>
                <Text style={[styles.priceValue, IOSType.tabular, { color: palette.text }]}>
                  {formatCurrency(court.hourlyRate)}
                </Text>
              </View>

              <IOSSeparator inset={Space.lg} />

              <View style={styles.priceRow}>
                <View style={styles.stepperLabelWrap}>
                  <Text style={[IOSType.callout, { color: palette.textSecondary }]}>
                    Tervezett létszám
                  </Text>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                    Fejenkénti összeg számításához
                  </Text>
                </View>

                <View
                  style={[
                    styles.stepperPill,
                    { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}>
                  <Pressable
                    onPress={() => setParticipants((p) => Math.max(1, p - 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Létszám csökkentése"
                    style={({ pressed }) => [styles.stepBtn, { opacity: pressed ? 0.55 : 1 }]}>
                    <Ionicons name="remove" size={18} color={palette.primary} />
                  </Pressable>
                  <View style={[styles.stepDivider, { backgroundColor: palette.separator }]} />
                  <Text style={[styles.stepVal, IOSType.tabular, { color: palette.text }]}>
                    {participants} fő
                  </Text>
                  <View style={[styles.stepDivider, { backgroundColor: palette.separator }]} />
                  <Pressable
                    onPress={() => setParticipants((p) => Math.min(30, p + 1))}
                    accessibilityRole="button"
                    accessibilityLabel="Létszám növelése"
                    style={({ pressed }) => [styles.stepBtn, { opacity: pressed ? 0.55 : 1 }]}>
                    <Ionicons name="add" size={18} color={palette.primary} />
                  </Pressable>
                </View>
              </View>

              <IOSSeparator inset={Space.lg} />

              <View style={styles.priceRow}>
                <Text style={[IOSType.headline, { color: palette.text }]}>Fejenkénti összeg</Text>
                <Text style={[styles.perPersonVal, IOSType.tabular, { color: palette.primaryText }]}>
                  ~{formatCurrency(perPerson)} / fő
                </Text>
              </View>
            </IOSGroupedCard>

            <IOSBanner
              tone="info"
              icon="cash-outline"
              text="Fizetés a helyszínen (online fizetés nincs)"
            />

            <Text style={[styles.cancelRule, { color: palette.textMuted }]}>
              A foglalás a kezdés előtt 24 óráig pontlevonás nélkül lemondható. 24 órán belüli lemondás: −10 pont.
            </Text>

            {!limitCheck.allowed && limitCheck.reason ? (
              <IOSBanner tone="danger" text={limitCheck.reason} />
            ) : null}

            {error ? <IOSBanner tone="danger" text={error} /> : null}

            <IOSButton
              label={submitting ? 'Mentés...' : 'Foglalás véglegesítése'}
              loading={submitting}
              disabled={!limitCheck.allowed || submitting}
              fullWidth
              onPress={handleConfirm}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  body: {
    padding: Space.lg,
    paddingBottom: Space.xxl,
    gap: Space.md,
  },
  summaryCard: {
    padding: Space.lg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: 14,
    gap: Space.sm,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '600',
  },
  stepperLabelWrap: {
    flex: 1,
    gap: 2,
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 42,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
  stepVal: {
    minWidth: 56,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
  },
  perPersonVal: {
    fontSize: 19,
    fontWeight: '700',
  },
  cancelRule: {
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: Space.xs,
  },
});
