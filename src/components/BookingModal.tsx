import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AnimatedPressable } from '@/components/glass/GlassPrimitives';
import {
  IOSBanner,
  IOSGroupedCard,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  getGlassStyle,
  getHeroScrimStyle,
  getSportAccent,
  getWebBlurStyle,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { SwipeToConfirm } from '@/components/night/SwipeToConfirm';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import {
  checkUserBookingLimit,
  formatCurrency,
  formatHourRange,
  getRelatedCourtIds,
} from '@/utils/bookingRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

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
  const { palette, isDark } = useAppPalette();
  const { state, currentUser, createBooking } = useAppStore();
  const [participants, setParticipants] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedSummary, setConfirmedSummary] = useState<string | null>(null);

  const entrance = useRef(new Animated.Value(0)).current;
  const photoZoom = useRef(new Animated.Value(1.08)).current;
  const pricePop = useRef(new Animated.Value(1)).current;
  const celebrateScale = useRef(new Animated.Value(0.3)).current;
  const ringScale = useRef(new Animated.Value(0.7)).current;
  const ringOpacity = useRef(new Animated.Value(0.75)).current;

  useEffect(() => {
    if (court) {
      setParticipants(court.recommendedCapacity || 10);
    }
    setError(null);
    setSubmitting(false);
    setConfirmedSummary(null);
  }, [court, visible]);

  useEffect(() => {
    if (visible && court && hour !== null) {
      entrance.setValue(0);
      photoZoom.setValue(1.1);
      Animated.parallel([
        Animated.spring(entrance, {
          toValue: 1,
          useNativeDriver: USE_NATIVE_DRIVER,
          speed: 18,
          bounciness: 6,
        }),
        Animated.timing(photoZoom, {
          toValue: 1,
          duration: 540,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    }
  }, [visible, court, hour, entrance, photoZoom]);

  useEffect(() => {
    pricePop.setValue(0.95);
    Animated.spring(pricePop, {
      toValue: 1,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 38,
      bounciness: 8,
    }).start();
  }, [participants, pricePop]);

  if (!court || hour === null) return null;

  const sportAccent = getSportAccent(court.sport, isDark);
  const threshold = state.scoringRules?.restrictionThreshold ?? 50;
  const lateCancelPenalty = state.scoringRules?.lateCancelPenalty ?? 10;
  const limitCheck = currentUser
    ? checkUserBookingLimit(currentUser, state.bookings, new Date(), threshold)
    : { allowed: false, reason: 'Jelentkezz be a foglaláshoz.', activeCount: 0 };

  const perPerson = Math.round(court.hourlyRate / Math.max(1, participants));
  const { parentCourt, childCourts } = getRelatedCourtIds(court, state.courts);

  const animateAndClose = (afterClose?: () => void) => {
    Animated.timing(entrance, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      onClose();
      afterClose?.();
    });
  };

  const handleConfirm = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await createBooking(court.id, dateKey, hour, participants);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen foglalás.');
        return;
      }

      const msg = `${court.name} lefoglalva (${dateKey}, ${formatHourRange(hour)}).`;
      setConfirmedSummary(msg);
      celebrateScale.setValue(0.3);
      ringScale.setValue(0.7);
      ringOpacity.setValue(0.75);

      Animated.parallel([
        Animated.spring(celebrateScale, {
          toValue: 1,
          useNativeDriver: USE_NATIVE_DRIVER,
          speed: 16,
          bounciness: 10,
        }),
        Animated.timing(ringScale, {
          toValue: 1.55,
          duration: 620,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 620,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();

      setTimeout(() => {
        animateAndClose(() => onSuccess(msg));
      }, 880);
    } finally {
      setSubmitting(false);
    }
  };

  const sheetTranslateY = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [68, 0],
  });
  const sheetScale = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1],
  });

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={() => animateAndClose()}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }, getWebBlurStyle(12)]}>
        <Animated.View
          style={[
            styles.sheet,
            getGlassStyle(isDark, 'strong'),
            {
              opacity: entrance.interpolate({
                inputRange: [0, 1],
                outputRange: [0.25, 1],
              }),
              transform: [{ translateY: sheetTranslateY }, { scale: sheetScale }],
            },
          ]}>
          {/* Cinematic Court Photo Header */}
          <View style={styles.heroWrap}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ scale: photoZoom }] },
              ]}>
              <Image
                source={SPORT_IMAGES[court.sport]}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={260}
              />
            </Animated.View>
            <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

            {/* Top Floating Bar */}
            <View style={styles.heroTopBar}>
              <View
                style={[
                  styles.sportGlassPill,
                  {
                    backgroundColor: palette.darkGlassBg,
                    borderColor: palette.darkGlassBorder,
                  },
                  getWebBlurStyle(14),
                ]}>
                <SportIcon sport={court.sport} size={14} color={palette.accent} />
                <Text style={styles.sportGlassText}>{SPORT_META[court.sport].label}</Text>
              </View>

              <AnimatedPressable
                onPress={() => animateAndClose()}
                accessibilityRole="button"
                accessibilityLabel="Bezárás"
                style={[
                  styles.closeCircle,
                  {
                    backgroundColor: palette.darkGlassBg,
                    borderColor: palette.darkGlassBorder,
                  },
                  getWebBlurStyle(14),
                ]}>
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </AnimatedPressable>
            </View>

            {/* Bottom Court Info & Slot Pill */}
            <View style={styles.heroBottom}>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {court.name}
              </Text>
              <View style={styles.slotBadgeRow}>
                <View style={[styles.slotLimePill, { backgroundColor: palette.accent }]}>
                  <Ionicons name="calendar-outline" size={13} color={palette.accentText} />
                  <Text style={[styles.slotLimeText, IOSType.tabular, { color: palette.accentText }]}>
                    {dateKey} • {formatHourRange(hour)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.ratePill,
                    {
                      backgroundColor: palette.darkGlassBg,
                      borderColor: sportAccent.color,
                    },
                  ]}>
                  <Text style={[styles.ratePillText, IOSType.tabular]}>
                    {formatCurrency(court.hourlyRate)}/óra
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {confirmedSummary ? (
            <View style={styles.celebrateWrap}>
              <View style={styles.celebrateBadgeHost}>
                <Animated.View
                  style={[
                    styles.celebrateHalo,
                    {
                      borderColor: palette.accent,
                      opacity: ringOpacity,
                      transform: [{ scale: ringScale }],
                    },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.celebrateCircle,
                    {
                      backgroundColor: palette.accent,
                      transform: [{ scale: celebrateScale }],
                    },
                  ]}>
                  <Ionicons name="checkmark" size={34} color={palette.accentText} />
                </Animated.View>
              </View>
              <Text style={[IOSType.title2, { color: palette.text, textAlign: 'center' }]}>
                Foglalás rögzítve!
              </Text>
              <Text style={[IOSType.subhead, { color: palette.textMuted, textAlign: 'center' }]}>
                {confirmedSummary}
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.body}>
              {parentCourt || childCourts.length > 0 ? (
                <IOSBanner
                  tone="info"
                  icon="git-branch-outline"
                  text={
                    parentCourt
                      ? 'Részpálya – a többi részpálya szabad marad.'
                      : 'Egész terem – a részpályák zárolva lesznek.'
                  }
                />
              ) : null}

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
                      Létszám
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.stepperPill,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <Pressable
                      onPress={() => setParticipants((p) => Math.max(1, p - 1))}
                      accessibilityRole="button"
                      accessibilityLabel="Létszám csökkentése"
                      style={({ pressed }) => [styles.stepBtn, { opacity: pressed ? 0.55 : 1 }]}>
                      <Ionicons name="remove" size={18} color={palette.primaryText} />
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
                      <Ionicons name="add" size={18} color={palette.primaryText} />
                    </Pressable>
                  </View>
                </View>
              </IOSGroupedCard>

              <Animated.View
                style={[
                  styles.perPersonCard,
                  {
                    backgroundColor: palette.heroBg,
                    borderColor: palette.heroBorder,
                    transform: [{ scale: pricePop }],
                  },
                ]}>
                <Text style={[styles.perPersonEyebrow, { color: palette.heroText }]}>
                  Fejenként
                </Text>
                <View style={[styles.perPersonBadge, { backgroundColor: palette.accentSoft }]}>
                  <Text style={[styles.perPersonVal, IOSType.tabular, { color: palette.accent }]}>
                    ~{formatCurrency(perPerson)} / fő
                  </Text>
                </View>
              </Animated.View>

              <IOSBanner
                tone="info"
                icon="cash-outline"
                text="Fizetés a helyszínen"
              />

              <Text style={[styles.cancelRule, { color: palette.textMuted }]}>
                24 órán kívül díjmentes • belül −{lateCancelPenalty} pt
              </Text>

              {!limitCheck.allowed && limitCheck.reason ? (
                <IOSBanner tone="danger" text={limitCheck.reason} />
              ) : null}

              {error ? <IOSBanner tone="danger" text={error} /> : null}

              {Platform.OS === 'web' ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={!limitCheck.allowed || submitting}
                  onPress={handleConfirm}
                  style={({ pressed }) => ({
                    backgroundColor: '#2853CD',
                    borderRadius: 28,
                    minHeight: 56,
                    justifyContent: 'center',
                    alignItems: 'center',
                    opacity: !limitCheck.allowed || submitting ? 0.5 : pressed ? 0.8 : 1,
                  })}>
                  <Text style={[IOSType.callout, { color: '#FFFFFF', fontWeight: '600' }]}>
                    {submitting ? 'Mentés…' : 'Foglalás megerősítése'}
                  </Text>
                </Pressable>
              ) : (
                <SwipeToConfirm
                  key={error ?? 'swipe'}
                  label="Húzd a foglaláshoz"
                  doneLabel={submitting ? 'Mentés...' : 'Lefoglalva'}
                  disabled={!limitCheck.allowed || submitting}
                  onConfirm={handleConfirm}
                />
              )}
            </ScrollView>
          )}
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
    maxWidth: 540,
    maxHeight: '92%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  heroWrap: {
    height: 168,
    justifyContent: 'space-between',
    padding: Space.md,
    overflow: 'hidden',
  },
  heroTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sportGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sportGlassText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  closeCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBottom: {
    gap: 3,
  },
  heroTagline: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 11,
    fontWeight: '600',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  slotBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  slotLimePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  slotLimeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  ratePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  ratePillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  celebrateWrap: {
    paddingVertical: 48,
    paddingHorizontal: Space.xl,
    alignItems: 'center',
    gap: Space.md,
  },
  celebrateBadgeHost: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrateHalo: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
  },
  celebrateCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: Space.lg,
    paddingBottom: Space.xxl,
    gap: Space.md,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.md,
    paddingVertical: 13,
    gap: Space.sm,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  stepperLabelWrap: {
    flex: 1,
    gap: 2,
  },
  stepperPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 40,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
  stepVal: {
    minWidth: 52,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
  },
  perPersonCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.md,
    paddingVertical: 13,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Space.sm,
  },
  perPersonLeft: {
    flex: 1,
    gap: 2,
  },
  perPersonEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  perPersonSub: {
    fontSize: 12,
    fontWeight: '500',
  },
  perPersonBadge: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.md,
  },
  perPersonVal: {
    fontSize: 17,
    fontWeight: '800',
  },
  cancelRule: {
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: Space.xs,
  },
});
