import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSegmentedControl,
  IOSSeparator,
  SplitTitle,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import { FLOATING_TAB_BAR_SPACE, IOSType, Radius, Space } from '@/constants/designSystem';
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
  const { palette } = useAppPalette();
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

  const renderCard = (booking: Booking) => {
    const court = state.courts.find((c) => c.id === booking.courtId);
    const free = isFreeCancellation(booking);
    const isUpcoming = getBookingStartDate(booking).getTime() >= Date.now() - 60 * 60 * 1000;
    const perPerson = Math.round(booking.totalPrice / Math.max(1, booking.participantsCount));

    let statusText = 'Aktív';
    let statusBg: string = palette.freeBg;
    let statusFg: string = palette.freeText;

    if (booking.status === 'cancelled') {
      statusText = 'Lemondva';
      statusBg = palette.bookedBg;
      statusFg = palette.bookedText;
    } else if (booking.status === 'cancelled_by_closure') {
      statusText = 'Pályalezárás';
      statusBg = palette.closedBg;
      statusFg = palette.closedText;
    }

    return (
      <IOSGroupedCard key={booking.id} style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.courtRow}>
            <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
              {court ? (
                <SportIcon sport={court.sport} size={18} color={palette.primary} />
              ) : (
                <Ionicons name="help-circle-outline" size={18} color={palette.textMuted} />
              )}
            </View>
            <View style={styles.courtTitleWrap}>
              <Text style={[IOSType.headline, { color: palette.text }]} numberOfLines={1}>
                {court?.name ?? 'Törölt pálya'}
              </Text>
              <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
                {booking.date} • {formatHourRange(booking.hour)}
              </Text>
            </View>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
            <Text style={[styles.statusText, { color: statusFg }]}>{statusText}</Text>
          </View>
        </View>

        <IOSSeparator inset={Space.lg} />

        <View style={styles.cardDetails}>
          {isReceptionist ? (
            <View style={styles.metaRow}>
              <Ionicons name="person-outline" size={15} color={palette.textMuted} />
              <Text style={[IOSType.subhead, { color: palette.textSecondary }]}>
                Foglaló: <Text style={{ fontWeight: '600', color: palette.text }}>{booking.userName}</Text>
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
            <View style={[styles.cashPill, { backgroundColor: palette.primarySoft }]}>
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
            <View style={styles.cardActions}>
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
                variant={free ? 'secondary' : 'destructive'}
                onPress={() => requestCancel(booking)}
              />
            </View>
          </>
        ) : null}
      </IOSGroupedCard>
    );
  };

  const visibleList = isReceptionist
    ? activeBookings
    : segment === 'active'
      ? activeBookings
      : pastOrCancelled;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.canvas }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <SplitTitle
            size={32}
            parts={isReceptionist ? ['Napi ', { bold: 'nézet' }] : ['Saját ', { bold: 'foglalásaim' }]}
          />
          {isReceptionist ? (
            <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
              Sportközpont foglalások • Az élő GPS jelenlét és telefonos rögzítés a Sprint 2–3-ban érkezik.
            </Text>
          ) : null}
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
            <View style={[styles.emptyIconCircle, { backgroundColor: palette.surfaceSubtle }]}>
              <Ionicons name="calendar-clear-outline" size={28} color={palette.textMuted} />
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
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Space.lg,
    paddingBottom: FLOATING_TAB_BAR_SPACE,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  headerRow: {
    gap: 4,
  },
  list: {
    gap: Space.md,
  },
  card: {
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: 14,
    gap: Space.sm,
  },
  courtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    flex: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courtTitleWrap: {
    flex: 1,
    gap: 2,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDetails: {
    paddingHorizontal: Space.lg,
    paddingVertical: 12,
    gap: Space.sm,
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
    fontSize: 17,
    fontWeight: '700',
  },
  cashPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  cashPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: 10,
    gap: Space.sm,
  },
  cancelHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
