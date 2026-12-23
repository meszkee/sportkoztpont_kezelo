import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { ParticipantsLivePanel } from '@/components/ParticipantsLivePanel';
import { PhoneBookingForm } from '@/components/PhoneBookingForm';
import { RevertNoShowModal } from '@/components/RevertNoShowModal';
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
      return { text: 'Lemondva', bg: palette.darkGlassBg, fg: '#FFFFFF' };
    }
    if (booking.status === 'cancelled_by_closure') {
      return { text: 'Pályalezárás', bg: palette.warning, fg: '#FFFFFF' };
    }
    if (booking.status === 'no_show') {
      return { text: 'No-show', bg: palette.danger, fg: '#FFFFFF' };
    }
    if (booking.status === 'completed') {
      return { text: 'Teljesítve', bg: palette.primary, fg: '#FFFFFF' };
    }
    if (isBookingLiveNow(booking)) {
      return { text: 'Élő / Check-in nyitva', bg: palette.accent, fg: palette.accentText };
    }
    return { text: 'Aktív', bg: palette.accent, fg: palette.accentText };
  };

  const renderCard = (booking: Booking, index: number, mode: 'player' | 'reception') => {
    const court = state.courts.find((c) => c.id === booking.courtId);
    const sport = court?.sport ?? 'egyeb';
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

    return (
      <FadeSlideIn
        key={`${mode}-${segment}-${booking.id}`}
        delay={Math.min(index * 45, 240)}
        duration={300}
        distance={14}>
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

              <View style={[styles.statusBadge, { backgroundColor: statusBadge.bg }]}>
                <Text style={[styles.statusText, { color: statusBadge.fg }]}>
                  {statusBadge.text}
                </Text>
              </View>
            </View>

            <Text style={styles.ticketCourtTitle} numberOfLines={1}>
              {court?.name ?? 'Törölt pálya'}
            </Text>
          </View>

          <View style={styles.cardDetails}>
            <View style={styles.topMetaRow}>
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

              {alreadyCheckedIn ? (
                <View style={[styles.checkedInPill, { backgroundColor: palette.freeBg }]}>
                  <Ionicons name="checkmark-circle" size={14} color={palette.freeText} />
                  <Text style={[styles.checkedInPillText, { color: palette.freeText }]}>
                    Bejelentkezve
                  </Text>
                </View>
              ) : null}
            </View>

            {mode === 'reception' || !isOwnBooking ? (
              <View style={styles.metaRow}>
                <Ionicons name="person-outline" size={15} color={palette.textMuted} />
                <Text style={[IOSType.subhead, { color: palette.textSecondary }]}>
                  Foglaló: <Text style={{ fontWeight: '700', color: palette.text }}>{booking.userName}</Text>
                </Text>
              </View>
            ) : null}

            {mode === 'reception' && booking.recordedBy && (
              <View style={styles.metaRow}>
                <Ionicons name="call-outline" size={15} color={palette.textMuted} />
                <Text style={[IOSType.subhead, { color: palette.textSecondary }]}>
                  {booking.guestPhone ? 'Vendég • +' + booking.guestPhone : 'Telefonos foglalás • Játékos'}
                </Text>
              </View>
            )}

            {booking.noShowRevertReason ? (
              <IOSBanner
                tone="success"
                icon="arrow-undo-outline"
                text={`No-show visszavonva: ${booking.noShowRevertReason}`}
              />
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

            {/* US-06: Live Participants Panel */}
            <ParticipantsLivePanel
              bookingId={booking.id}
              plannedCount={booking.participantsCount}
              participants={state.participants}
              isBookingActive={booking.status === 'active'}
              receptionistMode={mode === 'reception'}
              onManualCheckInParticipant={(p) => handleManualCheckIn(booking, p)}
            />

            {/* US-05 Player GPS Check-in & US-03 Invite Link Actions */}
            {mode === 'player' && booking.status === 'active' ? (
              <View style={styles.playerActionsGrid}>
                {!alreadyCheckedIn ? (
                  checkInWindow.kind === 'open' ? (
                    <IOSButton
                      label="Megérkeztem (GPS check-in)"
                      icon="navigate"
                      variant="accent"
                      fullWidth
                      onPress={() => setGpsTarget(booking)}
                    />
                  ) : checkInWindow.kind === 'too_early' ? (
                    <View
                      style={[
                        styles.windowHint,
                        { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                      ]}>
                      <Ionicons name="locate-outline" size={15} color={palette.textMuted} />
                      <Text style={[IOSType.footnote, { color: palette.textMuted, flex: 1 }]}>
                        A „Megérkeztem” gomb kezdés előtt 15 perccel aktiválódik.
                      </Text>
                    </View>
                  ) : null
                ) : null}

                {booking.inviteToken ? (
                  <View
                    style={[
                      styles.inviteBox,
                      {
                        backgroundColor: palette.glassBgSubtle,
                        borderColor:
                          copiedBookingId === booking.id ? palette.freeBorder : palette.glassStroke,
                      },
                    ]}>
                    <View style={styles.inviteHeaderRow}>
                      <View style={styles.inviteLabelRow}>
                        <Ionicons name="link-outline" size={14} color={palette.primaryText} />
                        <Text style={[IOSType.caption, { color: palette.textSecondary, fontWeight: '700' }]}>
                          Meghívó link (fiók nélkül is működik)
                        </Text>
                      </View>
                      {copiedBookingId === booking.id ? (
                        <View style={[styles.copiedInlinePill, { backgroundColor: palette.freeBg }]}>
                          <Ionicons name="checkmark-circle" size={12} color={palette.freeText} />
                          <Text style={[styles.copiedInlineText, { color: palette.freeText }]}>
                            Vágólapra másolva!
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Text
                      style={[styles.inviteUrlText, IOSType.tabular, { color: palette.textMuted }]}
                      numberOfLines={1}
                      ellipsizeMode="middle">
                      {buildInviteShareUrl(booking.inviteToken)}
                    </Text>

                    <View style={styles.inviteBtnRow}>
                      <IOSButton
                        label={copiedBookingId === booking.id ? 'Másolva ✓' : 'Link másolása'}
                        icon={copiedBookingId === booking.id ? 'checkmark-outline' : 'copy-outline'}
                        variant={copiedBookingId === booking.id ? 'primary' : 'secondary'}
                        compact
                        style={{ flex: 1 }}
                        onPress={() => handleShareInvite(booking)}
                      />
                      <IOSButton
                        label="Megnyitás"
                        icon="open-outline"
                        variant="secondary"
                        compact
                        style={{ flex: 1 }}
                        onPress={() => {
                          if (!booking.inviteToken) return;
                          router.push({
                            pathname: '/invite/[token]',
                            params: { token: booking.inviteToken },
                          });
                        }}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* US-09 & US-10 Receptionist Actions */}
            {mode === 'reception' && booking.status === 'active' ? (
              <View style={styles.recActionsBox}>
                <View style={styles.inviteBtnRow}>
                  <IOSButton
                    label="Kézi check-in (GPS nélkül)"
                    icon="checkmark-done-outline"
                    variant="primary"
                    compact
                    style={{ flex: 1 }}
                    onPress={() => handleManualCheckIn(booking)}
                  />
                  <IOSButton
                    label={walkInBookingId === booking.id ? 'Mégse' : '+ Helyszíni vendég'}
                    icon="person-add-outline"
                    variant="secondary"
                    compact
                    onPress={() => {
                      setWalkInBookingId((cur) => (cur === booking.id ? null : booking.id));
                      setWalkInName('');
                    }}
                  />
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
                          backgroundColor: palette.glassBgSubtle,
                          borderColor: palette.glassStroke,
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
                {canCancelBeforeStart ? (
                  <IOSButton
                    label="Lemondás"
                    icon="close-circle-outline"
                    variant="destructive"
                    compact
                    fullWidth
                    onPress={() => requestCancel(booking)}
                  />
                ) : null}
              </View>
            ) : null}

            {mode === 'reception' && canRevertNoShow(booking) ? (
              <IOSButton
                label="Aznapi no-show visszavonása indoklással"
                icon="arrow-undo-outline"
                variant="secondary"
                fullWidth
                onPress={() => setRevertTarget(booking)}
              />
            ) : null}
          </View>

          {mode === 'player' && canCancelBeforeStart && isOwnBooking ? (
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
                    {free ? 'Díjmentes lemondás' : `Késői lemondás (−${lateCancelPenalty} pt)`}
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
          <View style={styles.headerRow}>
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
                <IOSButton label="Telefonos foglalás" icon="call-outline" onPress={() => setPhoneOpen(true)} />
              )}
              {/* Receptionist KPIs */}
              <View style={styles.kpiRow}>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Élő pályák most
                  </Text>
                  <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.primaryText }]}>
                    {liveBookings.length} db
                  </Text>
                </View>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Napi foglalások ({selectedRecDate.slice(5)})
                  </Text>
                  <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.text }]}>
                    {receptionistDayBookings.length} db
                  </Text>
                </View>
              </View>

              {/* US-07: Live Presence Section */}
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Élő jelenlét (folyamatban)" />
                {liveBookings.length === 0 ? (
                  <IOSGroupedCard style={styles.emptySmall}>
                    <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                      Jelenleg nincs folyamatban lévő vagy 15 perces check-in ablakban lévő foglalás.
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
                <ScrollView horizontal contentContainerStyle={styles.datePillsRow}>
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
                            borderColor: active ? palette.primary : palette.glassStroke,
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
                      Ezen a napon nincs rögzített foglalás.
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
              {/* Player & Manager KPI Strip */}
              <View style={styles.kpiRow}>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    Aktív foglalások
                  </Text>
                  <Text style={[styles.kpiValue, IOSType.tabular, { color: palette.primaryText }]}>
                    {activePlayerBookings.length} db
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
                    <Ionicons name="calendar-clear-outline" size={28} color={palette.primaryText} />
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
              revertTarget?.guestPhone ? 'A vendég távolmaradását visszavontuk.'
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
            <Ionicons name="checkmark-circle" size={20} color={palette.accent} />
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
  sectionBlock: {
    gap: Space.sm,
  },
  datePillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  datePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  datePillText: {
    fontSize: 13,
    fontWeight: '700',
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
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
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
  checkedInPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  checkedInPillText: {
    fontSize: 12,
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
  playerActionsGrid: {
    gap: 8,
  },
  windowHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  inviteBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  inviteBox: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: Space.sm,
    gap: 6,
  },
  inviteHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  inviteLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  copiedInlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  copiedInlineText: {
    fontSize: 11,
    fontWeight: '800',
  },
  inviteUrlText: {
    fontSize: 12,
    fontWeight: '500',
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
    paddingVertical: 12,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
  },
  toastText: {
    flex: 1,
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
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
  emptySmall: {
    padding: Space.lg,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Space.xs,
  },
});
