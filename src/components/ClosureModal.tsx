import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { getGlassStyle, getWebBlurStyle, IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import { toDateKey } from '@/utils/bookingRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface ClosureModalProps {
  visible: boolean;
  court: Court | null;
  onClose: () => void;
  onClosed: (msg: string) => void;
}

export function ClosureModal({ visible, court, onClose, onClosed }: ClosureModalProps) {
  const { palette, isDark } = useAppPalette();
  const insets = useSafeAreaInsets();
  const { getAffectedBookingsForClosure, createClosure } = useAppStore();

  const todayKey = toDateKey(new Date());
  const [startDate, setStartDate] = useState(todayKey);
  const [endDate, setEndDate] = useState(todayKey);
  const [reason, setReason] = useState('Karbantartás / felújítás');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setStartDate(todayKey);
    setEndDate(todayKey);
    setReason('Karbantartás / felújítás');
    setError(null);
    setSubmitting(false);
    if (visible) {
      entrance.setValue(0);
      Animated.spring(entrance, {
        toValue: 1,
        useNativeDriver: USE_NATIVE_DRIVER,
        speed: 18,
        bounciness: 5,
      }).start();
    }
  }, [court, visible, todayKey, entrance]);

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
      <View style={[styles.overlay, { backgroundColor: palette.scrim }, getWebBlurStyle(10)]}>
        <Animated.View
          style={[
            styles.sheet,
            getGlassStyle(isDark, 'strong'),
            {
              opacity: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
              transform: [
                {
                  translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }),
                },
              ],
            },
          ]}>
          <View style={{ backgroundColor: palette.glassBgStrong }}>
            <IOSSheetHeader title="Pálya lezárása" subtitle={court.name} onClose={onClose} />
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.body,
              { paddingBottom: Math.max(insets.bottom + 24, 36) },
            ]}
            keyboardShouldPersistTaps="handled">
            <View>
              <IOSSectionHeader title="Időtartam és indoklás" />
              <IOSGroupedCard>
                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Kezdet</Text>
                  <TextInput
                    value={startDate}
                    onChangeText={setStartDate}
                    placeholder="ÉÉÉÉ-HH-NN"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Vége</Text>
                  <TextInput
                    value={endDate}
                    onChangeText={setEndDate}
                    placeholder="ÉÉÉÉ-HH-NN"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Indok *</Text>
                  <TextInput
                    value={reason}
                    onChangeText={setReason}
                    placeholder="pl. Parketta csiszolás"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.formInput, { color: palette.text }]}
                  />
                </View>
              </IOSGroupedCard>
            </View>

            {affectedBookings.length > 0 ? (
              <IOSBanner
                tone="warning"
                icon="warning"
                text={`Figyelem! Erre az időszakra már van ${affectedBookings.length} aktív foglalás. Mentéskor a foglalások törlődnek, az érintett játékosok értesítést kapnak (pontlevonás nélkül).`}
              />
            ) : null}

            {error ? <IOSBanner tone="danger" text={error} /> : null}

            <IOSButton
              label={
                submitting
                  ? 'Mentés...'
                  : affectedBookings.length > 0
                    ? 'Lezárás és értesítés'
                    : 'Lezárás mentése'
              }
              variant="warning"
              loading={submitting}
              fullWidth
              onPress={handleSubmit}
            />
          </ScrollView>
        </Animated.View>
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
    maxHeight: '88%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  body: {
    padding: Space.lg,
    paddingBottom: Space.xxl,
    gap: Space.lg,
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: Space.lg,
    gap: Space.md,
  },
  formLabel: {
    width: 72,
    fontSize: 15,
    fontWeight: '600',
  },
  formInput: {
    flex: 1,
    fontSize: 15,
    minHeight: 46,
  },
});
