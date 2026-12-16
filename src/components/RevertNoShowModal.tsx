import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { getGlassStyle, getWebBlurStyle, IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';
import { Booking } from '@/types/domain';
import { formatHourRange } from '@/utils/bookingRules';

const QUICK_REASONS = [
  'GPS hiba a bejáratnál',
  'Helyszínen igazolva (későn jelentkezett be)',
  'Hálózati / telefonos probléma',
];

interface RevertNoShowModalProps {
  visible: boolean;
  booking: Booking | null;
  courtName: string;
  onClose: () => void;
  onConfirm: (bookingId: string, reason: string) => Promise<{ ok: boolean; error?: string }>;
}

export function RevertNoShowModal(props: RevertNoShowModalProps) {
  if (!props.visible || !props.booking) return null;
  return <RevertNoShowModalBody {...props} booking={props.booking} />;
}

function RevertNoShowModalBody({
  visible,
  booking,
  courtName,
  onClose,
  onConfirm,
}: Omit<RevertNoShowModalProps, 'booking'> & { booking: Booking }) {
  const { palette, isDark } = useAppPalette();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const points = booking.noShowPenaltyApplied ?? 20;

  const handleSubmit = async () => {
    const clean = reason.trim();
    if (clean.length < 5) {
      setError('Kötelező legalább 5 karakteres indoklást megadni.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await onConfirm(booking.id, clean);
      if (!res.ok) {
        setError(res.error ?? 'A visszavonás sikertelen.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }, getWebBlurStyle(12)]}>
        <View style={[styles.sheet, getGlassStyle(isDark, 'strong')]}>
          <IOSSheetHeader
            title="No-show visszavonása"
            subtitle={`${courtName} • ${booking.date} ${formatHourRange(booking.hour)}`}
            onClose={onClose}
          />

          <View style={styles.body}>
            <IOSBanner
              tone="info"
              icon="arrow-undo-outline"
              text={booking.guestPhone
                ? `A visszavonás törli ${booking.userName} ezen távolmaradását a telefonszámhoz tartozó számlálóból.`
                : `Foglaló: ${booking.userName}. A visszavonással +${points} pont jóváíródik a pontnaplójában.`}
            />

            <View style={styles.chipsWrap}>
              {QUICK_REASONS.map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => setReason(preset)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: palette.glassBgSubtle,
                      borderColor: palette.glassStroke,
                    },
                  ]}>
                  <Text style={[IOSType.caption, { color: palette.primaryText, fontWeight: '600' }]}>
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>
                Kötelező indoklás
              </Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder="Pl. A játékos időben megérkezett, de a telefonja lemerült"
                placeholderTextColor={palette.textMuted}
                multiline
                numberOfLines={3}
                style={[
                  styles.input,
                  {
                    color: palette.text,
                    backgroundColor: palette.glassBgSubtle,
                    borderColor: palette.glassStroke,
                  },
                ]}
              />
            </View>

            {error ? <IOSBanner tone="danger" text={error} /> : null}

            <View style={styles.actions}>
              <IOSButton
                label="Mégsem"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={onClose}
                disabled={submitting}
              />
              <IOSButton
                label={submitting ? 'Mentés...' : 'Visszavonás és pont-jóváírás'}
                variant="primary"
                style={{ flex: 1.4 }}
                onPress={handleSubmit}
                disabled={submitting}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Space.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    borderRadius: Radius.xl,
    overflow: 'hidden',
  },
  body: {
    padding: Space.lg,
    gap: Space.md,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Space.sm,
    minHeight: 78,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: Space.sm,
  },
});
