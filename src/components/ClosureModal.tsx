import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Radius, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import { toDateKey } from '@/utils/bookingRules';

interface ClosureModalProps {
  visible: boolean;
  court: Court | null;
  onClose: () => void;
  onClosed: (msg: string) => void;
}

export function ClosureModal({ visible, court, onClose, onClosed }: ClosureModalProps) {
  const { palette } = useAppPalette();
  const { getAffectedBookingsForClosure, createClosure } = useAppStore();

  const todayKey = toDateKey(new Date());
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);
  const [reason, setReason] = useState('Karbantartás / felújítás');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setStartDate(todayKey);
    setEndDate(todayKey);
    setReason('Karbantartás / felújítás');
    setError(null);
    setSubmitting(false);
  }, [court, visible, todayKey]);

  if (!court) return null;

  const validDates = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate);
  const affectedBookings = validDates
    ? getAffectedBookingsForClosure(court.id, startDate, endDate)
    : [];

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await createClosure(court.id, startDate, endDate, reason);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen lezárás.');
        return;
      }
      const cancelled = res.data?.cancelledCount ?? 0;
      onClosed(
        cancelled > 0
          ? `${court.name} lezárva. ${cancelled} érintett foglalás törölve (játékosok értesítve, pontlevonás nélkül).`
          : `${court.name} lezárva (${startDate} – ${endDate}).`
      );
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
            <View>
              <Text style={[styles.title, { color: palette.text }]}>Pálya időszakos lezárása</Text>
              <Text style={[styles.sub, { color: palette.textMuted }]}>{court.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={palette.text} />
            </Pressable>
          </View>

          <View style={styles.row2}>
            <View style={styles.half}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Kezdő dátum</Text>
              <TextInput
                value={startDate}
                onChangeText={setStartDate}
                placeholder="ÉÉÉÉ-HH-NN"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}
              />
            </View>
            <View style={styles.half}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Záró dátum</Text>
              <TextInput
                value={endDate}
                onChangeText={setEndDate}
                placeholder="ÉÉÉÉ-HH-NN"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Lezárás indoka *</Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="pl. Parketta csiszolás"
              placeholderTextColor={palette.textMuted}
              style={[
                styles.input,
                { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}
            />
          </View>

          {affectedBookings.length > 0 && (
            <View
              style={[
                styles.warningBox,
                { backgroundColor: palette.closedBg, borderColor: palette.closedBorder },
              ]}>
              <Ionicons name="warning" size={20} color={palette.closedText} />
              <Text style={[styles.warningText, { color: palette.closedText }]}>
                Figyelem! Erre az időszakra már van {affectedBookings.length} aktív foglalás. Mentéskor a foglalások törlődnek, az érintett játékosok értesítést kapnak (pontlevonás nélkül).
              </Text>
            </View>
          )}

          {error && (
            <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
              <Ionicons name="alert-circle" size={18} color={palette.danger} />
              <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
            </View>
          )}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={[styles.secBtn, { borderColor: palette.border }]}>
              <Text style={[styles.secBtnText, { color: palette.text }]}>Mégse</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={[styles.priBtn, { backgroundColor: palette.warning, opacity: submitting ? 0.6 : 1 }]}>
              <Text style={styles.priBtnText}>
                {submitting
                  ? 'Mentés...'
                  : affectedBookings.length > 0
                    ? 'Lezárás és értesítés'
                    : 'Lezárás mentése'}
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
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  sub: {
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row2: {
    flexDirection: 'row',
    gap: Space.md,
  },
  half: {
    flex: 1,
    gap: 6,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    fontSize: 15,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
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
  },
  secBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  priBtn: {
    flex: 2,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.md,
  },
  priBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
