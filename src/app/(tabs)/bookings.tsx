import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AmbientBackdrop, FadeSlideIn } from '@/components/glass/GlassPrimitives';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSegmentedControl,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  getGlassStyle,
  getHeroScrimStyle,
  getWebBlurStyle,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Booking } from '@/types/domain';
import {
  formatCurrency,
  formatHourRange,
  getBookingStartDate,
  isFreeCancellation,
  toDateKey,
} from '@/utils/bookingRules';

export default function BookingsScreen() {
  const { palette, isDark } = useAppPalette();
  const { width } = useWindowDimensions();
  const isCompact = width < 440;
  const { state, currentUser, cancelBooking } = useAppStore();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [segment, setSegment] = useState<'active' | 'history'>('active');

  const isReceptionist = currentUser?.role === 'receptionist';
  const todayKey = toDateKey(new Date());

  const displayedBookings = useMemo(() => {
    if (!currentUser) return [];
    const list = isReceptionist
      ? state.bookings.filter((b) => b.date >= todayKey && b.status === 'active')
      : state.bookings.filter((b) => b.userId === currentUser.id);

    return [...list].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.hour - b.hour;
    });
  }, [state.bookings, currentUser, isReceptionist, todayKey]);

  const activeBookings = displayedBookings.filter((b) => b.status === 'active');
  const pastOrCancelled = displayedBookings.filter((b) => b.status !== 'active');
  const nextBooking = activeBookings[0] ?? null;

  const requestCancel = (booking: Booking) => {
    const free = isFreeCancellation(booking);
    const courtName = state.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';
    const msg = free
      ? `Biztosan lemondod a(z) ${courtName} (${booking.date} ${formatHourRange(booking.hour)}) foglalást? 24 órán kívül pontlevonás nélkül lemondható.`
      : `Figyelem! A kezdésig kevesebb mint 24 óra van hátra. Késői lemondás esetén −10 megbízhatósági pont levonásra kerül.`;

    const runCancel = async () => {
      const res = await cancelBooking(booking.id);
      if (res.ok) {
        setFeedback(
          res.data?.penalized
            ? 'Foglalás lemondva (−10 megbízhatósági pont).'
            : 'Foglalás díjmentesen lemondva.'
        );
      } else if (res.error) {
        setFeedback(res.error);
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) {
        runCancel();
      }
      return;
    }

    Alert.alert('Foglalás lemondása', msg, [
      { text: 'Mégsem', style: 'cancel' },
      { text: 'Lemondás', style: 'destructive', onPress: runCancel },
    ]);
  };

  const renderCard = (booking: Booking, index: number) => {
    const court = state.courts.find((c) => c.id === booking.courtId);
    const sport = court?.sport ?? 'egyeb';
    const free = isFreeCancellation(booking);
    const isUpcoming = getBookingStartDate(booking).getTime() >= Date.now() - 60 * 60 * 1000;
    const perPerson = Math.round(booking.totalPrice / Math.max(1, booking.participantsCount));

    let statusText = 'Aktív';
    let statusBg: string = palette.accent;
    let statusFg: string = palette.accentText;

    if (booking.status === 'cancelled') {
      statusText = 'Lemondva';
      statusBg = palette.darkGlassBg;
      statusFg = '#FFFFFF';
    } else if (booking.status === 'cancelled_by_closure') {
      statusText = 'Pályalezárás';
      statusBg = palette.warning;
      statusFg = '#FFFFFF';
    }

    return (
      <FadeSlideIn
        key={`${segment}-${booking.id}`}
        delay={Math.min(index * 55, 280)}
        duration={330}
        distance={16}>
        <IOSGroupedCard style={styles.card}>
          {/* Photo Banner Header */}
          <View style={styles.ticketPhotoBanner}>
            <Image
              source={SPORT_IMAGES[sport]}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={260}
            />
            <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

            <View style={styles.bannerTop}>
              <View
                style={[
                  styles.sportPill,
                  {
                    backgroundColor: palette.darkGlassBg,
                    borderColor: palette.darkGlassBorder,
                  },
                  getWebBlurStyle(12),
                ]}>
                <SportIcon sport={sport} size={13} color={palette.accent} />
                <Text style={styles.sportPillText}>{SPORT_META[sport].label}</Text>
              </View>

              <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
                <Text style={[styles.statusText, { color: statusFg }]}>{statusText}</Text>
              </View>
            </View>

            <Text style={styles.ticketCourtTitle} numberOfLines={1}>
              {court?.name ?? 'Törölt pálya'}
            </Text>
          </View>

          <View style={styles.cardDetails}>
            {/* Highlighted Date & Time Callout */}
            <View
              style={[
                styles.dateTimeBox,
                {
                  backgroundColor: palette.primarySoft,
                  borderColor: palette.freeBorder,
                },
              ]}>
              <Ionicons name="time-outline" size={16} color={palette.primaryText} />
              <Text style={[styles.dateTimeText, IOSType.tabular, { color: palette.primaryText }]}>
                {booking.date} • {formatHourRange(booking.hour)}
              </Text>
            </View>

            {isReceptionist ? (
              <View style={styles.metaRow}>
                <Ionicons name="person-outline" size={15} color={palette.textMuted} />
                <Text style={[IOSType.subhead, { color: palette.textSecondary }]}>
                  Foglaló: <Text style={{ fontWeight: '700', color: palette.text }}>{booking.userName}</Text>
                </Text>
              </View>
            ) : null}

            <View style={styles.priceBlock}>
              <View style={styles.priceLeft}>
                <Text style={[styles.priceMain, IOSType.tabular, { color: palette.text }]}>
                  {formatCurrency(booking.totalPrice)}
                </Text>
                <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
                  {booking.participantsCount} fő • ~{formatCurrency(perPerson)}/fő
                </Text>
              </View>
              <View
                style={[
                  styles.cashPill,
                  { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                ]}>
                <Ionicons name="cash-outline" size={14} color={palette.primaryText} />
                <Text style={[styles.cashPillText, { color: palette.primaryText }]}>
                  Fizetés a helyszínen
                </Text>
              </View>
            </View>
          </View>

          {booking.status === 'active' && isUpcoming && !isReceptionist ? (
            <>
              <IOSSeparator inset={Space.lg} />
              <View style={[styles.cardActions, isCompact && styles.cardActionsCompact]}>
                <View style={styles.cancelHintRow}>
                  <Ionicons
                    name={free ? 'checkmark-circle-outline' : 'warning-outline'}
                    size={15}
                    color={free ? palette.freeText : palette.closedText}
                  />
                  <Text
                    style={[
                      styles.cancelHint,
                      { color: free ? palette.freeText : palette.closedText },
                    ]}>
                    {free
                      ? 'Díjmentes lemondás (24 órán kívül)'
                      : '24 órán belül: lemondás −10 pont'}
                  </Text>
                </View>
                <IOSButton
                  label="Lemondás"
                  compact
                  fullWidth={isCompact}
                  variant={free ? 'secondary' : 'destructive'}
                  onPress={() => requestCancel(booking)}
                />
              </View>
            </>
          ) : null}
        </IOSGroupedCard>
      </FadeSlideIn>
    );
  };

  const visibleList = isReceptionist
    ? activeBookings
    : segment === 'active'
      ? activeBookings
      : pastOrCancelled;

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <AmbientBackdrop />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: isCompact ? 12 : Space.lg },
        ]}>
        <View style={styles.container}>
          <View style={styles.headerRow}>
            <Text style={[IOSType.largeTitle, { color: palette.text }]}>
              {isReceptionist ? 'Napi nézet' : 'Foglalásaim'}
            </Text>
            {isReceptionist ? (
              <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                Sportközpont foglalások • Az élő GPS jelenlét és telefonos rögzítés a Sprint 2–3-ban érkezik.
              </Text>
            ) : null}
          </View>

          {/* 2-Tile Glass KPI Strip */}
          <View style={styles.kpiRow}>
            <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
              <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                {isReceptionist ? 'Mai & jövőbeli aktív' : 'Aktív foglalások'}
              </Text>
              <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.primaryText }]}>
                {activeBookings.length} db
              </Text>
            </View>
            <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
              <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                Következő alkalom
              </Text>
              <Text
                style={[styles.kpiValueSmall, IOSType.tabular, { color: palette.text }]}
                numberOfLines={1}>
                {nextBooking
                  ? `${nextBooking.date.slice(5)} • ${String(nextBooking.hour).padStart(2, '0')}:00`
                  : 'Nincs közelgő'}
              </Text>
            </View>
          </View>

          {feedback ? <IOSBanner tone="info" text={feedback} /> : null}

          {!isReceptionist ? (
            <IOSSegmentedControl
              value={segment}
              onChange={setSegment}
              options={[
                { value: 'active', label: `Aktív (${activeBookings.length})` },
                { value: 'history', label: `Előzmények (${pastOrCancelled.length})` },
              ]}
            />
          ) : null}

          {visibleList.length === 0 ? (
            <IOSGroupedCard style={styles.emptyCard}>
              <View style={[styles.emptyIconCircle, { backgroundColor: palette.primarySoft }]}>
                <Ionicons name="calendar-clear-outline" size={28} color={palette.primaryText} />
              </View>
              <Text style={[IOSType.headline, { color: palette.text }]}>
                {segment === 'history' && !isReceptionist
                  ? 'Nincs lemondott foglalás'
                  : 'Nincs aktív foglalás'}
              </Text>
              <Text style={[styles.emptyBody, { color: palette.textMuted }]}>
                {segment === 'history' && !isReceptionist
                  ? 'A korábban lemondott vagy törölt foglalásaid itt jelennek meg.'
                  : 'Az Időpontok fülön válassz szabad órát és foglalj pályát online.'}
              </Text>
            </IOSGroupedCard>
          ) : (
            <View style={styles.list}>{visibleList.map(renderCard)}</View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: Space.lg,
    paddingBottom: Space.xxl,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.md,
  },
  headerRow: {
    gap: 4,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
  kpiTile: {
    flex: 1,
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    borderRadius: Radius.md,
    gap: 2,
  },
  kpiValue: {
    fontSize: 21,
    fontWeight: '800',
  },
  kpiValueSmall: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 3,
  },
  list: {
    gap: Space.md,
  },
  card: {
    overflow: 'hidden',
  },
  ticketPhotoBanner: {
    height: 92,
    padding: Space.md,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  sportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sportPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  ticketCourtTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  cardDetails: {
    paddingHorizontal: Space.md,
    paddingVertical: 13,
    gap: Space.sm,
  },
  dateTimeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dateTimeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  priceBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  priceLeft: {
    gap: 2,
  },
  priceMain: {
    fontSize: 18,
    fontWeight: '800',
  },
  cashPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  cashPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    gap: Space.sm,
  },
  cardActionsCompact: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
  },
  cancelHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  cancelHint: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  emptyCard: {
    padding: Space.xxl,
    alignItems: 'center',
    gap: Space.sm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Space.xs,
  },
  emptyBody: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
  },
});
