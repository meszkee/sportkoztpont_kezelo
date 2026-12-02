import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { getGlassStyle, getWebBlurStyle, IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { MAX_CHECKIN_DISTANCE_METERS } from '@/utils/attendanceRules';
import { formatHourRange } from '@/utils/bookingRules';
import { requestCurrentGpsPosition } from '@/utils/locationService';

interface GpsCheckInModalProps {
  visible: boolean;
  courtName: string;
  dateKey: string;
  hour: number;
  bookingId?: string;
  inviteToken?: string;
  guestName?: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function GpsCheckInModal(props: GpsCheckInModalProps) {
  if (!props.visible) return null;
  return <GpsCheckInModalBody {...props} />;
}

function GpsCheckInModalBody({
  visible,
  courtName,
  dateKey,
  hour,
  bookingId,
  inviteToken,
  guestName,
  onClose,
  onSuccess,
}: GpsCheckInModalProps) {
  const { palette, isDark } = useAppPalette();
  const {
    backendMode,
    state,
    currentUser,
    checkInWithGps,
    checkInInviteGuestWithGps,
  } = useAppStore();

  const alreadyAcceptedGdpr = Boolean(currentUser?.gdprLocationAcceptedAt);
  const [gdprAccepted, setGdprAccepted] = useState(alreadyAcceptedGdpr);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitCoordinates = async (latitude: number, longitude: number) => {
    const res = inviteToken
      ? await checkInInviteGuestWithGps(inviteToken, { latitude, longitude }, guestName, gdprAccepted)
      : bookingId
        ? await checkInWithGps(bookingId, { latitude, longitude }, gdprAccepted)
        : { ok: false, error: 'Hiányzó foglalás azonosító.' };

    if (!res.ok) {
      setError(res.error ?? 'A GPS check-in nem sikerült.');
      return;
    }

    const bonusMsg =
      res.data && res.data.bonusAwarded > 0
        ? ` (+${res.data.bonusAwarded} megbízhatósági pont jóváírva)`
        : '';
    onSuccess(
      `Sikeres check-in (${res.data?.distanceMeters ?? 0} m távolság)${bonusMsg}.`
    );
    onClose();
  };

  const handleRealGpsCheckIn = async () => {
    if (!gdprAccepted) {
      setError('A GPS-ellenőrzéshez előbb fogadd el az egyszeri helyhasználati tájékoztatót.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const gps = await requestCurrentGpsPosition();
      if (!gps.ok) {
        setError(gps.error);
        return;
      }
      await submitCoordinates(gps.latitude, gps.longitude);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSimulate = async (offsetLat: number) => {
    if (!gdprAccepted) {
      setError('A szimulációhoz is fogadd el előbb a GDPR helyhasználati nyilatkozatot.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await submitCoordinates(state.center.latitude + offsetLat, state.center.longitude);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }, getWebBlurStyle(12)]}>
        <View style={[styles.sheet, getGlassStyle(isDark, 'strong')]}>
          <IOSSheetHeader
            title="GPS Bejelentkezés"
            subtitle={`${courtName} • ${dateKey} ${formatHourRange(hour)}`}
            onClose={onClose}
          />

          <ScrollView contentContainerStyle={styles.body}>
            <IOSGroupedCard style={styles.gdprCard}>
              <View style={styles.gdprHeader}>
                <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
                  <Ionicons name="shield-checkmark-outline" size={18} color={palette.primaryText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    GDPR helyadat-tájékoztató
                  </Text>
                  <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                    Adatvédelmi garancia (US-05)
                  </Text>
                </View>
              </View>

              <Text style={[IOSType.subhead, { color: palette.textSecondary, lineHeight: 20 }]}>
                A GPS-koordinátád kizárólag a „Megérkeztem” gomb megnyomásakor kerül lekérésre, a{' '}
                {state.center.name} ({MAX_CHECKIN_DISTANCE_METERS} m sugarú körzet) távolság
                ellenőrzésére. A pontos koordinátákat nem tároljuk el, csak a bejelentkezés tényét
                és idejét rögzítjük.
              </Text>

              <Pressable
                onPress={() => setGdprAccepted((v) => !v)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: gdprAccepted }}
                style={[
                  styles.checkRow,
                  {
                    backgroundColor: gdprAccepted ? palette.freeBg : palette.glassBgSubtle,
                    borderColor: gdprAccepted ? palette.freeBorder : palette.glassStroke,
                  },
                ]}>
                <Ionicons
                  name={gdprAccepted ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={gdprAccepted ? palette.freeText : palette.textMuted}
                />
                <Text style={[IOSType.callout, { color: palette.text, flex: 1 }]}>
                  Elfogadom a helymeghatározás egyszeri használatát
                </Text>
              </Pressable>
            </IOSGroupedCard>

            {error ? (
              <View style={styles.errorStack}>
                <IOSBanner tone="danger" icon="location-outline" text={error} />
                <View
                  style={[
                    styles.receptionHint,
                    { backgroundColor: palette.warningSoft, borderColor: palette.closedBorder },
                  ]}>
                  <Ionicons name="information-circle-outline" size={18} color={palette.closedText} />
                  <Text style={[IOSType.footnote, { color: palette.closedText, flex: 1 }]}>
                    Ha a GPS pontatlan beltéren vagy nem elérhető, kérd a recepciós kézi
                    bejelentkeztetését a pultnál!
                  </Text>
                </View>
              </View>
            ) : null}

            <IOSButton
              label={
                submitting
                  ? 'GPS ellenőrzés folyamatban...'
                  : error
                    ? 'Újrapróbálás GPS-szel'
                    : 'Megérkeztem (GPS check-in)'
              }
              icon="navigate"
              variant="accent"
              fullWidth
              disabled={submitting || !gdprAccepted}
              onPress={handleRealGpsCheckIn}
            />

            {backendMode === 'local' ? (
              <View
                style={[
                  styles.demoBox,
                  { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                ]}>
                <Text style={[IOSType.caption, { color: palette.textMuted, fontWeight: '700' }]}>
                  DEMÓ MÓD • GPS SZIMULÁCIÓ (böngésző / emulátor teszthez)
                </Text>
                <View style={styles.demoBtnRow}>
                  <IOSButton
                    label="Helyszínen (~0 m)"
                    variant="secondary"
                    compact
                    style={{ flex: 1 }}
                    disabled={submitting || !gdprAccepted}
                    onPress={() => handleDemoSimulate(0.0001)}
                  />
                  <IOSButton
                    label="Távol (~440 m)"
                    variant="secondary"
                    compact
                    style={{ flex: 1 }}
                    disabled={submitting || !gdprAccepted}
                    onPress={() => handleDemoSimulate(0.004)}
                  />
                </View>
              </View>
            ) : null}
          </ScrollView>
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
    maxHeight: '90%',
    borderRadius: Radius.xl,
    overflow: 'hidden',
  },
  body: {
    padding: Space.lg,
    gap: Space.md,
  },
  gdprCard: {
    padding: Space.md,
    gap: Space.sm,
  },
  gdprHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
    marginTop: 4,
  },
  errorStack: {
    gap: Space.xs,
  },
  receptionHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  demoBox: {
    padding: Space.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Space.xs,
  },
  demoBtnRow: {
    flexDirection: 'row',
    gap: Space.xs,
  },
});
