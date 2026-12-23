import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { FadeSlideIn } from '@/components/glass/GlassPrimitives';
import { GpsCheckInModal } from '@/components/GpsCheckInModal';
import { NightBackground } from '@/components/night/NightBackground';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSegmentedControl,
} from '@/components/ios/IOSPrimitives';
import { ParticipantsLivePanel } from '@/components/ParticipantsLivePanel';
import { PhoneBookingForm } from '@/components/PhoneBookingForm';
import { RevertNoShowModal } from '@/components/RevertNoShowModal';
import { SportIcon } from '@/components/SportIcon';
import {
  getGlassStyle,
  getSportAccent,
  getWebBlurStyle,
  IOSType,
  Radius,
  Space,
} from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Booking, BookingParticipant } from '@/types/domain';
import {
  canRevertNoShow,
  getCheckInWindowState,
  isBookingLiveNow,
} from '@/utils/attendanceRules';
import {
  formatCurrency,
  formatHourRange,
  getBookingStartDate,
  isFreeCancellation,
  toDateKey,
} from '@/utils/bookingRules';
import { buildInviteShareUrl, copyTextToClipboard } from '@/utils/locationService';

function getReceptionDateOptions(): Array<{ dateKey: string; label: string }> {
  const base = new Date();
  const offsets = Array.from({ length: 15 }, (_, i) => i - 1);
  return offsets.map((off) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off);
    const key = toDateKey(d);
    const label =
      off === -1 ? 'Tegnap' : off === 0 ? 'Ma' : off === 1 ? 'Holnap' : key.slice(5);
    return { dateKey: key, label };
  });
}

export default function BookingsScreen() {
  const { palette, isDark } = useAppPalette();
  const { width } = useWindowDimensions();
  const isCompact = width < 440;
  const router = useRouter();
  const {
    state,
    currentUser,
    cancelBooking,
    receptionistManualCheckIn,
    revertNoShow,
    runAttendanceJobs,
  } = useAppStore();

  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedBookingId, setCopiedBookingId] = useState<string | null>(null);
  const [segment, setSegment] = useState<'active' | 'history'>('active');
  const [selectedRecDate, setSelectedRecDate] = useState<string>(toDateKey(new Date()));
  const [gpsTarget, setGpsTarget] = useState<Booking | null>(null);
  const [revertTarget, setRevertTarget] = useState<Booking | null>(null);
  const [walkInBookingId, setWalkInBookingId] = useState<string | null>(null);
  const [walkInName, setWalkInName] = useState('');
  const [phoneOpen, setPhoneOpen] = useState(false);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4500);
    return () => clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (!copiedBookingId) return;
    const t = setTimeout(() => setCopiedBookingId(null), 3500);
    return () => clearTimeout(t);
  }, [copiedBookingId]);

  const isReceptionist =
    currentUser?.role === 'receptionist' || currentUser?.role === 'manager';
  const todayKey = toDateKey(new Date());
  const recDates = useMemo(() => getReceptionDateOptions(), []);
  const lateCancelPenalty = state.scoringRules?.lateCancelPenalty ?? 10;

  // Live bookings currently inside [start - 15m, end] window (US-07)
  const liveBookings = useMemo(() => {
    const now = new Date();
    return state.bookings
      .filter((b) => isBookingLiveNow(b, now))
      .sort((a, b) => a.hour - b.hour);
  }, [state.bookings]);

  // Receptionist daily schedule sorted chronologically
  const receptionistDayBookings = useMemo(() => {
    return state.bookings
      .filter((b) => b.date === selectedRecDate && b.userId !== '__other_player__')
      .sort((a, b) => a.hour - b.hour);
  }, [state.bookings, selectedRecDate]);

  // Player bookings (own + participated via invite link)
  const playerBookings = useMemo(() => {
    if (!currentUser) return [];
    const participatedIds = new Set(
      state.participants
        .filter((p) => p.userId === currentUser.id && p.rsvpStatus === 'going')
        .map((p) => p.bookingId)
    );

    return state.bookings
      .filter((b) => b.userId === currentUser.id || participatedIds.has(b.id))
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.hour - b.hour;
      });
  }, [state.bookings, state.participants, currentUser]);

  const activePlayerBookings = playerBookings.filter((b) => b.status === 'active');
  const historyPlayerBookings = playerBookings.filter((b) => b.status !== 'active');
  const nextBooking = activePlayerBookings[0] ?? null;

  const handleShareInvite = async (booking: Booking) => {
    const token = booking.inviteToken ?? booking.id;
    const url = buildInviteShareUrl(token);
    const courtName = state.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';

    const copied = await copyTextToClipboard(url);
    if (copied) {
      setCopiedBookingId(booking.id);
      setFeedback('Meghívó link a vágólapra másolva!');
    } else {
      setFeedback('Nem sikerült a másolás — nyisd meg a meghívó oldalt.');
    }

    if (Platform.OS !== 'web') {
      try {
        await Share.share({
          message: `Gyere játszani! ${courtName} • ${booking.date} ${formatHourRange(booking.hour)}\nMeghívó link: ${url}`,
        });
      } catch {
        // User dismissed share sheet; clipboard feedback remains visible
      }
    }
  };

  const requestCancel = (booking: Booking) => {
    const free = isFreeCancellation(booking);
    const courtName = state.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';
    const isStaffCancel = isReceptionist && booking.userId !== currentUser?.id;
    const msg = isStaffCancel
      ? `Biztosan lemondod ${booking.userName} foglalását (${courtName}, ${booking.date} ${formatHourRange(booking.hour)})? (Pontlevonás nem történik.)`
      : free
        ? `Biztosan lemondod a(z) ${courtName} (${booking.date} ${formatHourRange(booking.hour)}) foglalást? 24 órán kívül pontlevonás nélkül lemondható.`
        : `Figyelem! A kezdésig kevesebb mint 24 óra van hátra. Késői lemondás esetén −${lateCancelPenalty} megbízhatósági pont levonásra kerül.`;

    const runCancel = async () => {
      const res = await cancelBooking(booking.id);
      if (res.ok) {
        setFeedback(
          res.data?.penalized
            ? `Foglalás lemondva (−${lateCancelPenalty} megbízhatósági pont).`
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

  const handleManualCheckIn = async (
    booking: Booking,
    participant?: BookingParticipant,
    guestName?: string
  ) => {
    const res = await receptionistManualCheckIn(
      booking.id,
      participant?.id ?? null,
      guestName
    );
    if (!res.ok) {
      setFeedback(res.error ?? 'Kézi check-in sikertelen.');
      return;
    }
    const bonusText =
      res.data && res.data.bonusAwarded > 0
        ? ` (+${res.data.bonusAwarded} pont jóváírva)`
        : '';
    setFeedback(
      `Kézi check-in rögzítve (${participant?.displayName ?? guestName ?? booking.userName})${bonusText}.`
    );
    setWalkInBookingId(null);
    setWalkInName('');
  };

  const getStatusPresentation = (booking: Booking) => {
    if (booking.status === 'cancelled') {
      return { text: 'Lemondva', bg: palette.bookedBg, fg: palette.bookedText };
    }
    if (booking.status === 'cancelled_by_closure') {
      return { text: 'Lezárva', bg: palette.closedBg, fg: palette.closedText };
    }
    if (booking.status === 'no_show') {
      return { text: 'No-show', bg: palette.dangerSoft, fg: palette.dangerText };
    }
    if (booking.status === 'completed') {
      return { text: 'Teljesítve', bg: palette.ownBg, fg: palette.ownText };
    }
    if (isBookingLiveNow(booking)) {
      return {
        text: 'Élő',
        bg: palette.accentSoft,
        fg: isDark ? palette.accent : '#9A4D00',
      };
    }
    return { text: 'Aktív', bg: palette.freeBg, fg: palette.freeText };
  };

  const renderCard = (booking: Booking, index: number, mode: 'player' | 'reception') => {
    const court = state.courts.find((c) => c.id === booking.courtId);
    const sport = court?.sport ?? 'egyeb';
    const sportAccent = getSportAccent(sport, isDark);
    const free = isFreeCancellation(booking);
    const canCancelBeforeStart =
      booking.status === 'active' &&
      (booking.checkedInCount ?? 0) === 0 &&
      getBookingStartDate(booking).getTime() > Date.now();
    const perPerson = Math.round(booking.totalPrice / Math.max(1, booking.participantsCount));
    const statusBadge = getStatusPresentation(booking);

    const checkInWindow = getCheckInWindowState(booking);
    const myParticipant = currentUser
      ? state.participants.find(
          (p) => p.bookingId === booking.id && p.userId === currentUser.id
        )
      : undefined;
    const alreadyCheckedIn = Boolean(myParticipant?.checkedInAt);
    const isOwnBooking = currentUser?.id === booking.userId;
    const showOrganizerLine = mode === 'reception' || !isOwnBooking;

    return (
      <FadeSlideIn
        key={`${mode}-${segment}-${booking.id}`}
        delay={Math.min(index * 35, 210)}
        duration={260}
        distance={10}>
        <IOSGroupedCard style={styles.card}>
          <View style={styles.cardDetails}>
            {/* Header Row */}
            <View style={styles.cardTopRow}>
              <View style={[styles.sportIconBadge, { backgroundColor: sportAccent.softBg }]}>
                <SportIcon sport={sport} size={16} color={sportAccent.color} />
              </View>
              <View style={styles.cardTitleWrap}>
                <Text
                  style={[IOSType.headline, { color: palette.text }]}
                  numberOfLines={1}>
                  {court?.name ?? 'Törölt pálya'}
                </Text>
                <Text
                  style={[IOSType.caption, IOSType.tabular, { color: palette.textMuted }]}
                  numberOfLines={1}>
                  {booking.date} · {formatHourRange(booking.hour)}
                </Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: statusBadge.bg }]}>
                <Text style={[styles.statusText, { color: statusBadge.fg }]}>
                  {statusBadge.text}
                </Text>
              </View>
            </View>

            {/* Concise Single-Line Price & Meta */}
            <View style={styles.metaStack}>
              <View style={styles.metaInlineRow}>
                <Text
                  style={[
                    IOSType.footnote,
                    IOSType.tabular,
                    styles.metaFlex,
                    { color: palette.textSecondary },
                  ]}
                  numberOfLines={1}>
                  {formatCurrency(booking.totalPrice)} · {booking.participantsCount} fő (~
                  {formatCurrency(perPerson)}/fő) · helyszíni fizetés
                </Text>
                {alreadyCheckedIn ? (
                  <View style={styles.inlineChecked}>
                    <Ionicons name="checkmark-circle" size={13} color={palette.freeText} />
                    <Text style={[styles.inlineCheckedText, { color: palette.freeText }]}>
                      Bejelentkezve
                    </Text>
                  </View>
                ) : null}
              </View>

              {showOrganizerLine ? (
                <Text
                  style={[IOSType.caption, { color: palette.textMuted }]}
                  numberOfLines={1}>
                  Foglaló: <Text style={{ color: palette.text, fontWeight: '600' }}>{booking.userName}</Text>
                  {mode === 'reception' && booking.recordedBy
                    ? booking.guestPhone
                      ? ` · Tel. +${booking.guestPhone}`
                      : ' · Telefonos'
                    : ''}
                </Text>
              ) : null}
            </View>

            {booking.noShowRevertReason ? (
              <IOSBanner
                tone="success"
                icon="arrow-undo-outline"
                text={`No-show visszavonva: ${booking.noShowRevertReason}`}
              />
            ) : null}

            {/* Collapsible Participants Panel (collapsed by default) */}
            <ParticipantsLivePanel
              bookingId={booking.id}
              plannedCount={booking.participantsCount}
              participants={state.participants}
              isBookingActive={booking.status === 'active'}
              receptionistMode={mode === 'reception'}
              onManualCheckInParticipant={(p) => handleManualCheckIn(booking, p)}
            />

            {/* Player Actions */}
            {mode === 'player' && booking.status === 'active' ? (
              <View style={styles.playerActions}>
                {!alreadyCheckedIn && checkInWindow.kind === 'open' ? (
                  <IOSButton
                    label="Megérkeztem"
                    icon="navigate"
                    variant="accent"
                    compact
                    fullWidth
                    onPress={() => setGpsTarget(booking)}
                  />
                ) : null}

                {booking.inviteToken || (canCancelBeforeStart && isOwnBooking) ? (
                  <View style={styles.actionRow}>
                    {booking.inviteToken ? (
                      <>
                        <IOSButton
                          label={copiedBookingId === booking.id ? 'Link másolva' : 'Meghívó'}
                          icon={
                            copiedBookingId === booking.id ? 'checkmark-outline' : 'share-outline'
                          }
                          variant={copiedBookingId === booking.id ? 'tinted' : 'secondary'}
                          compact
                          style={styles.flexBtn}
                          onPress={() => handleShareInvite(booking)}
                        />
                        <Pressable
                          onPress={() => {
                            if (!booking.inviteToken) return;
                            router.push({
                              pathname: '/invite/[token]',
                              params: { token: booking.inviteToken },
                            });
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Meghívó oldal megnyitása"
                          style={({ pressed }) => [
                            styles.squareIconBtn,
                            {
                              backgroundColor: palette.glassBgSubtle,
                              borderColor: palette.glassStroke,
                              opacity: pressed ? 0.7 : 1,
                            },
                          ]}>
                          <Ionicons name="open-outline" size={16} color={palette.text} />
                        </Pressable>
                      </>
                    ) : null}

                    {canCancelBeforeStart && isOwnBooking ? (
                      <IOSButton
                        label={free ? 'Lemondás' : `Lemondás (−${lateCancelPenalty} pt)`}
                        compact
                        variant={free ? 'secondary' : 'destructive'}
                        style={booking.inviteToken ? undefined : styles.flexBtn}
                        onPress={() => requestCancel(booking)}
                      />
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Receptionist Actions */}
            {mode === 'reception' && booking.status === 'active' ? (
              <View style={styles.recActionsBox}>
                <View style={styles.actionRow}>
                  <IOSButton
                    label="Check-in"
                    icon="checkmark-done-outline"
                    variant="primary"
                    compact
                    style={styles.flexBtn}
                    onPress={() => handleManualCheckIn(booking)}
                  />
                  <IOSButton
                    label={walkInBookingId === booking.id ? 'Mégse' : '+ Vendég'}
                    variant="secondary"
                    compact
                    onPress={() => {
                      setWalkInBookingId((cur) => (cur === booking.id ? null : booking.id));
                      setWalkInName('');
                    }}
                  />
                  {canCancelBeforeStart ? (
                    <IOSButton
                      label="Lemondás"
                      variant="destructive"
                      compact
                      onPress={() => requestCancel(booking)}
                    />
                  ) : null}
                </View>

                {walkInBookingId === booking.id ? (
                  <View style={styles.walkInRow}>
                    <TextInput
                      value={walkInName}
                      onChangeText={setWalkInName}
                      placeholder="Vendég neve (pl. Kiss Tamás)"
                      placeholderTextColor={palette.textMuted}
                      style={[
                        styles.walkInInput,
                        {
                          color: palette.text,
                          backgroundColor: palette.surfaceSubtle,
                          borderColor: palette.separator,
                        },
                      ]}
                    />
                    <IOSButton
                      label="Felvétel"
                      compact
                      variant="accent"
                      onPress={() => {
                        if (walkInName.trim().length < 2) {
                          setFeedback('Add meg a helyszíni vendég nevét.');
                          return;
                        }
                        handleManualCheckIn(booking, undefined, walkInName.trim());
                      }}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            {mode === 'reception' && canRevertNoShow(booking) ? (
              <IOSButton
                label="No-show visszavonása"
                icon="arrow-undo-outline"
                variant="secondary"
                compact
                fullWidth
                onPress={() => setRevertTarget(booking)}
              />
            ) : null}
          </View>
        </IOSGroupedCard>
      </FadeSlideIn>
    );
  };

  const showReceptionView = isReceptionist;
  const visibleList = segment === 'active' ? activePlayerBookings : historyPlayerBookings;

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark ? <NightBackground /> : null}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: isCompact ? 12 : Space.lg },
        ]}>
        <View style={styles.container}>
          <View style={styles.headerTitleLine}>
            <Text style={[IOSType.largeTitle, { color: palette.text }]}>
              {showReceptionView ? 'Napi nézet' : 'Foglalásaim'}
            </Text>
            <IOSButton
              label="Frissítés"
              icon="refresh-outline"
              variant="secondary"
              compact
              onPress={async () => {
                const res = await runAttendanceJobs();
                if (res.ok && res.data) {
                  setFeedback(
                    `Jelenlét frissítve (no-show: ${res.data.noShowCount}, lezárt: ${res.data.completedCount}).`
                  );
                }
              }}
            />
          </View>

          {showReceptionView ? (
            <>
              {phoneOpen ? (
                <PhoneBookingForm
                  selectedDate={selectedRecDate}
                  onClose={() => setPhoneOpen(false)}
                  onBooked={(date, message) => {
                    setSelectedRecDate(date);
                    setPhoneOpen(false);
                    setFeedback(message);
                  }}
                />
              ) : (
                <IOSButton
                  label="Telefonos foglalás"
                  icon="call-outline"
                  compact
                  onPress={() => setPhoneOpen(true)}
                />
              )}

              {/* Receptionist KPIs */}
              <View style={styles.kpiRow}>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Élő most
                  </Text>
                  <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.primaryText }]}>
                    {liveBookings.length}
                  </Text>
                </View>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Napi ({selectedRecDate.slice(5)})
                  </Text>
                  <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.text }]}>
                    {receptionistDayBookings.length}
                  </Text>
                </View>
              </View>

              {/* US-07: Live Presence Section */}
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Élő jelenlét" />
                {liveBookings.length === 0 ? (
                  <IOSGroupedCard style={styles.emptySmall}>
                    <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                      Jelenleg nincs folyamatban lévő foglalás.
                    </Text>
                  </IOSGroupedCard>
                ) : (
                  <View style={styles.list}>
                    {liveBookings.map((b, i) => renderCard(b, i, 'reception'))}
                  </View>
                )}
              </View>

              {/* US-07: Chronological Daily Schedule */}
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Napi időrend" />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.datePillsRow}>
                  {recDates.map((d) => {
                    const active = d.dateKey === selectedRecDate;
                    return (
                      <Pressable
                        key={d.dateKey}
                        onPress={() => setSelectedRecDate(d.dateKey)}
                        style={[
                          styles.datePill,
                          {
                            backgroundColor: active ? palette.primary : palette.glassBgSubtle,
                            borderColor: active ? palette.primary : palette.separator,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.datePillText,
                            { color: active ? palette.onPrimary : palette.text },
                          ]}>
                          {d.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {receptionistDayBookings.length === 0 ? (
                  <IOSGroupedCard style={styles.emptySmall}>
                    <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                      Ezen a napon nincs foglalás.
                    </Text>
                  </IOSGroupedCard>
                ) : (
                  <View style={styles.list}>
                    {receptionistDayBookings.map((b, i) => renderCard(b, i, 'reception'))}
                  </View>
                )}
              </View>
            </>
          ) : (
            <>
              {/* Player KPI Strip */}
              <View style={styles.kpiRow}>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Aktív
                  </Text>
                  <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.primaryText }]}>
                    {activePlayerBookings.length}
                  </Text>
                </View>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Következő
                  </Text>
                  <Text
                    style={[styles.kpiValueSmall, IOSType.tabular, { color: palette.text }]}
                    numberOfLines={1}>
                    {nextBooking
                      ? `${nextBooking.date.slice(5)} · ${String(nextBooking.hour).padStart(2, '0')}:00`
                      : '–'}
                  </Text>
                </View>
              </View>

              <IOSSegmentedControl
                value={segment}
                onChange={setSegment}
                options={[
                  { value: 'active', label: `Aktív (${activePlayerBookings.length})` },
                  { value: 'history', label: `Előzmények (${historyPlayerBookings.length})` },
                ]}
              />

              {visibleList.length === 0 ? (
                <IOSGroupedCard style={styles.emptyCard}>
                  <View style={[styles.emptyIconCircle, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons name="calendar-clear-outline" size={26} color={palette.primaryText} />
                  </View>
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    {segment === 'history'
                      ? 'Nincs lezárt vagy lemondott foglalás'
                      : 'Nincs aktív foglalás'}
                  </Text>
                </IOSGroupedCard>
              ) : (
                <View style={styles.list}>
                  {visibleList.map((b, i) => renderCard(b, i, 'player'))}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <GpsCheckInModal
        visible={gpsTarget !== null}
        courtName={
          gpsTarget
            ? state.courts.find((c) => c.id === gpsTarget.courtId)?.name ?? 'Pálya'
            : ''
        }
        dateKey={gpsTarget?.date ?? todayKey}
        hour={gpsTarget?.hour ?? 12}
        bookingId={gpsTarget?.id}
        onClose={() => setGpsTarget(null)}
        onSuccess={(msg) => setFeedback(msg)}
      />

      <RevertNoShowModal
        visible={revertTarget !== null}
        booking={revertTarget}
        courtName={
          revertTarget
            ? state.courts.find((c) => c.id === revertTarget.courtId)?.name ?? 'Pálya'
            : ''
        }
        onClose={() => setRevertTarget(null)}
        onConfirm={async (bookingId, reason) => {
          const res = await revertNoShow(bookingId, reason);
          if (res.ok && res.data) {
            setFeedback(
              revertTarget?.guestPhone
                ? 'A vendég távolmaradását visszavontuk.'
                : `No-show visszavonva (+${res.data.restoredPoints} pont visszaírva).`
            );
          }
          return res;
        }}
      />

      {feedback ? (
        <View pointerEvents="box-none" style={styles.toastAnchor}>
          <View
            style={[
              styles.toastCard,
              {
                backgroundColor: palette.heroBg,
                borderColor: palette.accent,
              },
              getWebBlurStyle(18),
            ]}>
            <Ionicons name="checkmark-circle" size={18} color={palette.accent} />
            <Text style={styles.toastText} numberOfLines={2}>
              {feedback}
            </Text>
            <Pressable
              onPress={() => setFeedback(null)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Értesítés bezárása">
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: Space.lg,
    paddingBottom: 120,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.md,
  },
  headerTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
  kpiTile: {
    flex: 1,
    paddingHorizontal: Space.md,
    paddingVertical: 10,
    borderRadius: Radius.md,
    gap: 2,
  },
  kpiValue: {
    fontSize: 21,
    fontWeight: '800',
  },
  kpiValueSmall: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  sectionBlock: {
    gap: Space.sm,
  },
  datePillsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  datePill: {
    minHeight: 34,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  datePillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  list: {
    gap: Space.sm + 2,
  },
  card: {
    overflow: 'hidden',
  },
  cardDetails: {
    padding: Space.md,
    gap: 10,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sportIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metaStack: {
    gap: 3,
  },
  metaInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  metaFlex: {
    flex: 1,
    minWidth: 0,
  },
  inlineChecked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  inlineCheckedText: {
    fontSize: 11,
    fontWeight: '700',
  },
  playerActions: {
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flexBtn: {
    flex: 1,
  },
  squareIconBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  recActionsBox: {
    gap: 8,
  },
  walkInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  walkInInput: {
    flex: 1,
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    minHeight: 38,
    fontSize: 14,
  },
  toastAnchor: {
    position: 'absolute',
    left: Space.md,
    right: Space.md,
    top: Space.sm,
    alignItems: 'center',
    zIndex: 50,
  },
  toastCard: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  toastText: {
    flex: 1,
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyCard: {
    padding: Space.xl,
    alignItems: 'center',
    gap: Space.sm,
  },
  emptySmall: {
    padding: Space.md,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Space.xs,
  },
});
