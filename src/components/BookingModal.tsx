import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { SportIcon } from '@/components/SportIcon';
import { Radius, Space, SPORT_META } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import { checkUserBookingLimit, formatCurrency, formatHourRange, getRelatedCourtIds } from '@/utils/bookingRules';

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
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
                <SportIcon sport={court.sport} size={20} color={palette.primaryText} />
              </View>
              <View style={styles.headerText}>
                <Text style={[styles.title, { color: palette.text }]}>{court.name}</Text>
                <Text style={[styles.subtitle, { color: palette.textMuted }]}>
                  {SPORT_META[court.sport].label} • {dateKey} • {formatHourRange(hour)}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} accessibilityLabel="Bezárás" style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={palette.text} />
            </Pressable>
          </View>

          {/* Divisible hall explanation (US-12) */}
          {(parentCourt || childCourts.length > 0) && (
            <View
              style={[
                styles.infoBox,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}>
              <Ionicons name="git-branch-outline" size={18} color={palette.primaryText} />
              <Text style={[styles.infoText, { color: palette.textSecondary }]}>
                {parentCourt
                  ? `Részpálya (${parentCourt.name} része). A többi részpálya továbbra is szabad marad másoknak.`
                  : `Osztható egész terem: a foglalás idejére a részpályák (${childCourts.map((c) => c.name).join(', ')}) nem foglalhatók.`}
              </Text>
            </View>
          )}

          {/* Price & Payment at venue (US-02) */}
          <View
            style={[
              styles.pricePanel,
              { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
            ]}>
            <View style={styles.priceRow}>
              <Text style={[styles.priceLabel, { color: palette.textSecondary }]}>Óradíj</Text>
              <Text style={[styles.priceValue, { color: palette.text }]}>
                {formatCurrency(court.hourlyRate)}
              </Text>
            </View>

            <View style={styles.priceRow}>
              <View>
                <Text style={[styles.priceLabel, { color: palette.textSecondary }]}>
                  Tervezett létszám
                </Text>
                <Text style={[styles.helperText, { color: palette.textMuted }]}>
                  Fejenkénti összeg számításához
                </Text>
              </View>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => setParticipants((p) => Math.max(1, p - 1))}
                  accessibilityLabel="Létszám csökkentése"
                  style={[styles.stepBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <Ionicons name="remove" size={18} color={palette.text} />
                </Pressable>
                <Text style={[styles.stepVal, { color: palette.text }]}>{participants} fő</Text>
                <Pressable
                  onPress={() => setParticipants((p) => Math.min(30, p + 1))}
                  accessibilityLabel="Létszám növelése"
                  style={[styles.stepBtn, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  <Ionicons name="add" size={18} color={palette.text} />
                </Pressable>
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: palette.border }]} />

            <View style={styles.priceRow}>
              <Text style={[styles.perPersonLabel, { color: palette.text }]}>Fejenkénti összeg</Text>
              <Text style={[styles.perPersonVal, { color: palette.primaryText }]}>
                ~{formatCurrency(perPerson)} / fő
              </Text>
            </View>

            <View style={[styles.payNote, { backgroundColor: palette.primarySoft }]}>
              <Ionicons name="cash-outline" size={16} color={palette.primaryText} />
              <Text style={[styles.payNoteText, { color: palette.primaryText }]}>
                Fizetés a helyszínen (online fizetés nincs)
              </Text>
            </View>
          </View>

          <Text style={[styles.cancelRule, { color: palette.textMuted }]}>
            A foglalás a kezdés előtt 24 óráig pontlevonás nélkül lemondható. 24 órán belüli lemondás: −10 pont.
          </Text>

          {!limitCheck.allowed && (
            <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
              <Ionicons name="alert-circle" size={18} color={palette.danger} />
              <Text style={[styles.errorText, { color: palette.danger }]}>{limitCheck.reason}</Text>
            </View>
          )}

          {error && (
            <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
              <Ionicons name="alert-circle" size={18} color={palette.danger} />
              <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              style={[styles.secondaryBtn, { borderColor: palette.border }]}>
              <Text style={[styles.secondaryBtnText, { color: palette.text }]}>Mégse</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={!limitCheck.allowed || submitting}
              style={[
                styles.primaryBtn,
                {
                  backgroundColor:
                    limitCheck.allowed && !submitting ? palette.primary : palette.surfaceMuted,
                },
              ]}>
              <Text
                style={[
                  styles.primaryBtnText,
                  {
                    color:
                      limitCheck.allowed && !submitting ? palette.onPrimary : palette.textMuted,
                  },
                ]}>
                {submitting ? 'Mentés...' : 'Foglalás véglegesítése'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Space.lg,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Space.lg,
    gap: Space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    flex: 1,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  pricePanel: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Space.md,
    gap: Space.md,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  priceLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  helperText: {
    fontSize: 11,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepVal: {
    minWidth: 48,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
  },
  divider: {
    height: 1,
  },
  perPersonLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  perPersonVal: {
    fontSize: 18,
    fontWeight: '800',
  },
  payNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.sm,
  },
  payNoteText: {
    fontSize: 13,
    fontWeight: '700',
  },
  cancelRule: {
    fontSize: 12,
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: Space.sm,
    marginTop: Space.xs,
  },
  secondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  primaryBtn: {
    flex: 2,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.md,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
