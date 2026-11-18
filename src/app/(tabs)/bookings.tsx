import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SportIcon } from '@/components/SportIcon';
import { Radius, Space } from '@/constants/designSystem';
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

    let statusText = 'Aktív foglalás';
    let statusBg: string = palette.freeBg;
    let statusFg: string = palette.freeText;

    if (booking.status === 'cancelled') {
      statusText = 'Lemondva';
      statusBg = palette.bookedBg;
      statusFg = palette.bookedText;
    } else if (booking.status === 'cancelled_by_closure') {
      statusText = 'Törölve (pályalezárás)';
      statusBg = palette.closedBg;
      statusFg = palette.closedText;
    }

    return (
      <View
        key={booking.id}
        style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        <View style={styles.cardTop}>
          <View style={styles.courtRow}>
            {court && <SportIcon sport={court.sport} size={18} color={palette.primaryText} />}
            <Text style={[styles.courtName, { color: palette.text }]}>
              {court?.name ?? 'Törölt pálya'}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
            <Text style={[styles.statusText, { color: statusFg }]}>{statusText}</Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <Ionicons name="calendar-outline" size={15} color={palette.textMuted} />
          <Text style={[styles.metaText, { color: palette.textSecondary }]}>
            {booking.date} • {formatHourRange(booking.hour)}
          </Text>
        </View>

        {isReceptionist && (
          <View style={styles.metaRow}>
            <Ionicons name="person-outline" size={15} color={palette.textMuted} />
            <Text style={[styles.metaText, { color: palette.textSecondary }]}>
              Foglaló: {booking.userName}
            </Text>
          </View>
        )}

        <View
          style={[
            styles.priceRow,
            { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
          ]}>
          <View>
            <Text style={[styles.priceMain, { color: palette.text }]}>
              {formatCurrency(booking.totalPrice)} ({booking.participantsCount} fő • ~
              {formatCurrency(perPerson)}/fő)
            </Text>
            <Text style={[styles.payHint, { color: palette.primaryText }]}>
              Fizetés a helyszínen
            </Text>
          </View>
        </View>

        {booking.status === 'active' && isUpcoming && !isReceptionist && (
          <View style={styles.cardActions}>
            <Text style={[styles.cancelHint, { color: free ? palette.freeText : palette.warning }]}>
              {free
                ? 'Ingyenes lemondás (24 órán kívül)'
                : '24 órán belül: lemondás −10 pont'}
            </Text>
            <Pressable
              onPress={() => requestCancel(booking)}
              style={({ pressed }) => [
                styles.cancelBtn,
                {
                  borderColor: free ? palette.borderStrong : palette.danger,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}>
              <Text
                style={[
                  styles.cancelBtnText,
                  { color: free ? palette.text : palette.danger },
                ]}>
                Lemondás
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.canvas }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <Text style={[styles.pageTitle, { color: palette.text }]}>
            {isReceptionist ? 'Sportközpont foglalások (Napi áttekintő)' : 'Foglalásaim'}
          </Text>
          {isReceptionist && (
            <Text style={[styles.subHint, { color: palette.textMuted }]}>
              Az élő GPS jelenlét és telefonos rögzítés a Sprint 2–3-ban érkezik.
            </Text>
          )}
        </View>

        {feedback && (
          <View style={[styles.feedbackBanner, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="information-circle" size={18} color={palette.primaryText} />
            <Text style={[styles.feedbackText, { color: palette.primaryText }]}>{feedback}</Text>
          </View>
        )}

        {activeBookings.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <Ionicons name="calendar-clear-outline" size={36} color={palette.textMuted} />
            <Text style={[styles.emptyTitle, { color: palette.text }]}>
              Nincs aktív foglalás
            </Text>
            <Text style={[styles.emptyBody, { color: palette.textMuted }]}>
              Az Időpontok fülön válassz szabad órát és foglalj pályát online!
            </Text>
          </View>
        ) : (
          <View style={styles.list}>{activeBookings.map(renderCard)}</View>
        )}

        {pastOrCancelled.length > 0 && (
          <View style={styles.historySection}>
            <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>
              Lemondott / Törölt foglalások
            </Text>
            <View style={styles.list}>{pastOrCancelled.map(renderCard)}</View>
          </View>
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
    paddingBottom: Space.xxl,
  },
  container: {
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    gap: Space.md,
  },
  headerRow: {
    gap: 4,
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subHint: {
    fontSize: 13,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  list: {
    gap: Space.md,
  },
  card: {
    padding: Space.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Space.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  courtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    flex: 1,
  },
  courtName: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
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
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '500',
  },
  priceRow: {
    padding: Space.md,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  priceMain: {
    fontSize: 14,
    fontWeight: '700',
  },
  payHint: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
    marginTop: 4,
  },
  cancelHint: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  cancelBtn: {
    paddingHorizontal: Space.md,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
    minHeight: 38,
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyCard: {
    padding: Space.xxl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: Space.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
  },
  historySection: {
    marginTop: Space.md,
    gap: Space.sm,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
});
