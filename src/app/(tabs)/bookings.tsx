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
  View,
} from 'react-native';

import { FadeSlideIn } from '@/components/glass/GlassPrimitives';
import { GpsCheckInModal } from '@/components/GpsCheckInModal';
import { NightBackground } from '@/components/night/NightBackground';
import { SwipeToConfirm } from '@/components/night/SwipeToConfirm';
import { ParticipantsLivePanel } from '@/components/ParticipantsLivePanel';
import { RevertNoShowModal } from '@/components/RevertNoShowModal';
import {
  Fonts,
  getGlassStyle,
  getHeroScrimStyle,
  getWebBlurStyle,
  Glow,
  Radius,
  Space,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Booking, BookingParticipant } from '@/types/domain';
import {
  canRevertNoShow,
  getCheckInWindowState,
  isBookingLiveNow,
  summarizeBookingParticipants,
} from '@/utils/attendanceRules';
import {
  formatCurrency,
  getBookingStartDate,
  isFreeCancellation,
  toDateKey,
} from '@/utils/bookingRules';
import { formatCountdown, formatDayLabel, pad2, shortWeekday } from '@/utils/dateLabels';
import { buildInviteShareUrl, copyTextToClipboard } from '@/utils/locationService';

function getReceptionDateOptions(): Array<{ dateKey: string; top: string; day: number }> {
  const base = new Date();
  return [-1, 0, 1, 2, 3].map((off) => {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + off);
    const top = off === -1 ? 'Tegnap' : off === 0 ? 'Ma' : off === 1 ? 'Holnap' : shortWeekday(d);
    return { dateKey: toDateKey(d), top, day: d.getDate() };
  });
}

export default function BookingsScreen() {
  const { palette, isDark } = useAppPalette();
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
  const [swipeNonce, setSwipeNonce] = useState(0);
  const [revertTarget, setRevertTarget] = useState<Booking | null>(null);
  const [walkInBookingId, setWalkInBookingId] = useState<string | null>(null);
  const [walkInName, setWalkInName] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [heroParticipantsOpen, setHeroParticipantsOpen] = useState(false);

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
  const historyPlayerBookings = playerBookings
    .filter((b) => b.status !== 'active')
    .reverse();
  const nextBooking = activePlayerBookings[0] ?? null;
  const restActive = activePlayerBookings.slice(1);

  const courtOf = (booking: Booking) => state.courts.find((c) => c.id === booking.courtId);

  const handleShareInvite = async (booking: Booking) => {
    const token = booking.inviteToken ?? booking.id;
    const url = buildInviteShareUrl(token);
    const courtName = courtOf(booking)?.name ?? 'Pálya';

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
          message: `Gyere játszani! ${courtName} • ${booking.date} ${pad2(booking.hour)}:00–${pad2(booking.hour + 1)}:00\nMeghívó link: ${url}`,
        });
      } catch {
        // User dismissed share sheet; clipboard feedback remains visible
      }
    }
  };

  const requestCancel = (booking: Booking) => {
    const free = isFreeCancellation(booking);
    const courtName = courtOf(booking)?.name ?? 'Pálya';
    const msg = free
      ? `Biztosan lemondod a(z) ${courtName} (${booking.date} ${pad2(booking.hour)}:00) foglalást? 24 órán kívül pontlevonás nélkül lemondható.`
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

  const getStatus = (booking: Booking, mode: 'player' | 'reception'): { text: string; color: string } => {
    switch (booking.status) {
      case 'cancelled':
        return { text: 'Lemondva', color: palette.textMuted };
      case 'cancelled_by_closure':
        return { text: 'Pályalezárás miatt törölve', color: palette.closedText };
      case 'no_show':
        return { text: 'Nem jelent meg', color: palette.dangerText };
      case 'completed':
        return { text: 'Teljesítve', color: palette.ownText };
      default:
        if (isBookingLiveNow(booking)) return { text: 'Élő most', color: palette.freeText };
        if (mode === 'reception') return { text: 'Aktív', color: palette.textMuted };
        return isFreeCancellation(booking)
          ? { text: 'Díjmentesen lemondható', color: palette.textMuted }
          : { text: `Lemondás: −${lateCancelPenalty} pont`, color: palette.closedText };
    }
  };

  const myParticipantOf = (booking: Booking) =>
    currentUser
      ? state.participants.find((p) => p.bookingId === booking.id && p.userId === currentUser.id)
      : undefined;

  /* ---------------------------------------------------------------- */
  /* Közös akciók: GPS check-in csúszka, meghívó, lemondás             */
  /* ---------------------------------------------------------------- */

  const renderCheckIn = (booking: Booking, onlyWhenOpen = false) => {
    if (booking.status !== 'active') return null;
    const alreadyCheckedIn = Boolean(myParticipantOf(booking)?.checkedInAt);
    if (alreadyCheckedIn) {
      return (
        <View style={[styles.checkedIn, { backgroundColor: palette.freeBg, borderColor: palette.freeBorder }]}>
          <Ionicons name="checkmark-circle" size={18} color={palette.freeText} />
          <Text style={[styles.checkedInText, { color: palette.freeText }]}>
            Megérkeztél — jó játékot!
          </Text>
        </View>
      );
    }
    const win = getCheckInWindowState(booking);
    if (win.kind === 'expired') return null;
    const open = win.kind === 'open';
    if (!open && onlyWhenOpen) return null;
    return (
      <View style={styles.checkInBlock}>
        <SwipeToConfirm
          key={`swipe-${booking.id}-${swipeNonce}`}
          label="Húzd, ha megérkeztél"
          doneLabel="Helyzet ellenőrzése…"
          disabled={!open}
          onConfirm={() => setGpsTarget(booking)}
        />
        {!open ? (
          <Text style={[styles.hint, { color: palette.textMuted }]}>
            A check-in kezdés előtt 15 perccel nyílik.
          </Text>
        ) : null}
      </View>
    );
  };

  const renderPlayerActions = (booking: Booking) => {
    if (booking.status !== 'active') return null;
    const isOwn = currentUser?.id === booking.userId;
    const isUpcoming = getBookingStartDate(booking).getTime() >= Date.now() - 60 * 60 * 1000;
    const copied = copiedBookingId === booking.id;
    const free = isFreeCancellation(booking);

    return (
      <View style={styles.actionsBlock}>
        {booking.inviteToken ? (
          <View style={styles.pillRow}>
            <PillButton
              icon={copied ? 'checkmark' : 'link-outline'}
              label={copied ? 'Link másolva' : 'Meghívó link'}
              tone={copied ? 'success' : 'default'}
              onPress={() => handleShareInvite(booking)}
              style={{ flex: 1 }}
            />
            <PillButton
              icon="open-outline"
              label="Megnyitás"
              onPress={() => {
                if (!booking.inviteToken) return;
                router.push({ pathname: '/invite/[token]', params: { token: booking.inviteToken } });
              }}
            />
          </View>
        ) : null}
        {isOwn && isUpcoming && !myParticipantOf(booking)?.checkedInAt ? (
          <Pressable
            onPress={() => requestCancel(booking)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cancelLink, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.cancelText, { color: free ? palette.textMuted : palette.dangerText }]}>
              {free ? 'Lemondás (díjmentes)' : `Lemondás (24 órán belül: −${lateCancelPenalty} pont)`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderReceptionActions = (booking: Booking) => (
    <View style={styles.actionsBlock}>
      {booking.status === 'active' ? (
        <>
          <View style={styles.pillRow}>
            <PillButton
              icon="checkmark-done-outline"
              label="Kézi check-in"
              tone="primary"
              onPress={() => handleManualCheckIn(booking)}
              style={{ flex: 1 }}
            />
            <PillButton
              icon={walkInBookingId === booking.id ? 'close' : 'person-add-outline'}
              label={walkInBookingId === booking.id ? 'Mégse' : 'Helyszíni vendég'}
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
                placeholder="Vendég neve"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.walkInInput,
                  { color: palette.text, backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                ]}
              />
              <PillButton
                label="Felvétel"
                tone="primary"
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
        </>
      ) : null}
      {canRevertNoShow(booking) ? (
        <PillButton
          icon="arrow-undo-outline"
          label="No-show visszavonása"
          tone="danger"
          onPress={() => setRevertTarget(booking)}
        />
      ) : null}
    </View>
  );

  const renderParticipants = (booking: Booking, reception: boolean) => (
    <ParticipantsLivePanel
      bookingId={booking.id}
      plannedCount={booking.participantsCount}
      participants={state.participants}
      isBookingActive={booking.status === 'active'}
      receptionistMode={reception}
      onManualCheckInParticipant={(p) => handleManualCheckIn(booking, p)}
    />
  );

  /* ---------------------------------------------------------------- */
  /* Kiemelt (következő) foglalás                                      */
  /* ---------------------------------------------------------------- */

  const renderHero = (booking: Booking) => {
    const court = courtOf(booking);
    const sport = court?.sport ?? 'egyeb';
    const live = isBookingLiveNow(booking);
    const summary = summarizeBookingParticipants(booking.id, state.participants, booking.participantsCount);

    return (
      <FadeSlideIn key={`hero-${booking.id}`} duration={320} distance={14}>
        <View style={[styles.heroCard, { borderColor: palette.glassBorder }]}>
          <View style={styles.heroPhoto}>
            <Image source={SPORT_IMAGES[sport]} style={StyleSheet.absoluteFill} contentFit="cover" transition={260} />
            <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

            <View style={styles.heroTop}>
              <View style={[styles.glassChip, getWebBlurStyle(12)]}>
                <Text style={styles.glassChipText}>{formatDayLabel(booking.date)}</Text>
              </View>
              <View style={[styles.glassChip, getWebBlurStyle(12)]}>
                <View style={[styles.dot, { backgroundColor: live ? '#4ADE80' : '#FF8A2A' }]} />
                <Text style={styles.glassChipText}>{live ? 'Élő most' : formatCountdown(getBookingStartDate(booking))}</Text>
              </View>
            </View>

            <View style={styles.heroBottom}>
              <View style={styles.heroTimeRow}>
                <Text style={styles.heroTime}>{pad2(booking.hour)}:00</Text>
                <Text style={styles.heroTimeEnd}>–{pad2(booking.hour + 1)}:00</Text>
              </View>
              <Text style={styles.heroCourt} numberOfLines={1}>
                {court?.name ?? 'Törölt pálya'}
              </Text>
              <Text style={styles.heroMeta} numberOfLines={1}>
                {formatCurrency(booking.totalPrice)}, fizetés a helyszínen · {booking.participantsCount} fő
              </Text>
            </View>
          </View>

          <View style={[styles.heroBody, { backgroundColor: palette.surfaceElevated }]}>
            <Pressable
              onPress={() => setHeroParticipantsOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: heroParticipantsOpen }}
              style={({ pressed }) => [styles.summaryRow, pressed && { opacity: 0.7 }]}>
              <Ionicons name="people-outline" size={17} color={palette.textSecondary} />
              <Text style={[styles.summaryText, { color: palette.textSecondary }]}>
                <Text style={{ color: palette.text, fontFamily: Fonts.semibold }}>
                  {summary.goingCount}/{booking.participantsCount}
                </Text>{' '}
                visszaigazolt
                {summary.checkedInCount > 0 ? ` · ${summary.checkedInCount} megérkezett` : ''}
              </Text>
              <Ionicons
                name={heroParticipantsOpen ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={palette.textMuted}
              />
            </Pressable>
            {heroParticipantsOpen ? renderParticipants(booking, false) : null}
            {renderCheckIn(booking)}
            {renderPlayerActions(booking)}
          </View>
        </View>
      </FadeSlideIn>
    );
  };

  /* ---------------------------------------------------------------- */
  /* Kompakt sor (lista)                                               */
  /* ---------------------------------------------------------------- */

  const renderRow = (booking: Booking, index: number, mode: 'player' | 'reception', alwaysOpen = false) => {
    const court = courtOf(booking);
    const sport = court?.sport ?? 'egyeb';
    const status = getStatus(booking, mode);
    const open = alwaysOpen || expandedId === booking.id;
    const inactive = booking.status !== 'active';
    const showBooker = mode === 'reception' || currentUser?.id !== booking.userId;

    return (
      <FadeSlideIn key={`${mode}-${segment}-${booking.id}`} delay={Math.min(index * 45, 240)} duration={280} distance={12}>
        <View style={[styles.rowCard, getGlassStyle(isDark, 'regular')]}>
          <Pressable
            disabled={alwaysOpen}
            onPress={() => setExpandedId((cur) => (cur === booking.id ? null : booking.id))}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}>
            <Image
              source={SPORT_IMAGES[sport]}
              style={[styles.thumb, inactive && { opacity: 0.45 }]}
              contentFit="cover"
            />
            <View style={styles.rowMid}>
              <Text style={[styles.rowDate, { color: palette.textMuted }]} numberOfLines={1}>
                {formatDayLabel(booking.date)}
              </Text>
              <Text style={[styles.rowName, { color: palette.text }]} numberOfLines={1}>
                {court?.name ?? 'Törölt pálya'}
              </Text>
              <Text style={[styles.rowStatus, { color: status.color }]} numberOfLines={1}>
                {showBooker ? `${booking.userName} · ` : ''}
                {status.text}
              </Text>
            </View>
            <Text
              style={[
                styles.rowTime,
                { color: inactive ? palette.textMuted : palette.text },
                booking.status === 'cancelled' && styles.struck,
              ]}>
              {pad2(booking.hour)}:00
            </Text>
          </Pressable>

          {open ? (
            <View style={[styles.rowDetails, { borderTopColor: palette.separator }]}>
              {booking.noShowRevertReason ? (
                <Text style={[styles.hint, { color: palette.freeText, textAlign: 'left' }]}>
                  No-show visszavonva: {booking.noShowRevertReason}
                </Text>
              ) : null}
              <Text style={[styles.detailMeta, { color: palette.textSecondary }]}>
                {formatCurrency(booking.totalPrice)} · {booking.participantsCount} fő · ~
                {formatCurrency(Math.round(booking.totalPrice / Math.max(1, booking.participantsCount)))}/fő
              </Text>
              {renderParticipants(booking, mode === 'reception')}
              {mode === 'player' ? (
                <>
                  {renderCheckIn(booking, true)}
                  {renderPlayerActions(booking)}
                </>
              ) : (
                renderReceptionActions(booking)
              )}
            </View>
          ) : null}
        </View>
      </FadeSlideIn>
    );
  };

  const emptyState = (text: string, icon: keyof typeof Ionicons.glyphMap = 'calendar-clear-outline') => (
    <View style={[styles.empty, getGlassStyle(isDark, 'subtle')]}>
      <Ionicons name={icon} size={26} color={palette.textMuted} />
      <Text style={[styles.emptyText, { color: palette.textMuted }]}>{text}</Text>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark ? <NightBackground /> : null}
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.container}>
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.text }]}>
              {isReceptionist ? 'Napi nézet' : 'Foglalásaim'}
            </Text>
            <Pressable
              onPress={async () => {
                const res = await runAttendanceJobs();
                if (res.ok && res.data) {
                  setFeedback(
                    `Jelenlét frissítve (no-show: ${res.data.noShowCount}, lezárt: ${res.data.completedCount}).`
                  );
                }
              }}
              accessibilityRole="button"
              accessibilityLabel="Jelenlét frissítése"
              style={({ pressed }) => [
                styles.iconBtn,
                { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassBorder },
                pressed && { opacity: 0.7 },
              ]}>
              <Ionicons name="refresh" size={18} color={palette.text} />
            </Pressable>
          </View>

          {isReceptionist ? (
            <>
              <View style={styles.kpiRow}>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[styles.kpiValue, { color: palette.text }]}>{liveBookings.length}</Text>
                  <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>élő pálya most</Text>
                </View>
                <View style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[styles.kpiValue, { color: palette.text }]}>{receptionistDayBookings.length}</Text>
                  <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>foglalás a napon</Text>
                </View>
              </View>

              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>Élő jelenlét</Text>
                {liveBookings.length === 0
                  ? emptyState('Most nincs folyamatban lévő foglalás.', 'radio-outline')
                  : liveBookings.map((b, i) => renderRow(b, i, 'reception', true))}
              </View>

              <View style={styles.section}>
                <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>Napi időrend</Text>
                <View style={styles.dayStrip}>
                  {recDates.map((d) => {
                    const active = d.dateKey === selectedRecDate;
                    return (
                      <Pressable
                        key={d.dateKey}
                        onPress={() => setSelectedRecDate(d.dateKey)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={[
                          styles.dayChip,
                          { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassBorder },
                          active && styles.dayChipActive,
                        ]}>
                        <Text style={[styles.dayChipTop, { color: active ? '#DDE5FF' : palette.textMuted }]}>
                          {d.top}
                        </Text>
                        <Text style={[styles.dayChipNum, { color: active ? '#FFFFFF' : palette.text }]}>
                          {d.day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {receptionistDayBookings.length === 0
                  ? emptyState('Ezen a napon nincs foglalás.')
                  : receptionistDayBookings.map((b, i) => renderRow(b, i, 'reception'))}
              </View>
            </>
          ) : (
            <>
              <View style={[styles.tabs, { borderBottomColor: palette.separator }]}>
                {(
                  [
                    { value: 'active', label: `Aktív (${activePlayerBookings.length})` },
                    { value: 'history', label: `Előzmények (${historyPlayerBookings.length})` },
                  ] as const
                ).map((t) => {
                  const active = segment === t.value;
                  return (
                    <Pressable
                      key={t.value}
                      onPress={() => {
                        setSegment(t.value);
                        setExpandedId(null);
                      }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      style={[styles.tab, active && { borderBottomColor: palette.text }]}>
                      <Text
                        style={[
                          styles.tabText,
                          { color: active ? palette.text : palette.textMuted },
                          active && { fontFamily: Fonts.semibold },
                        ]}>
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {segment === 'active' ? (
                nextBooking ? (
                  <>
                    {renderHero(nextBooking)}
                    {restActive.length > 0 ? (
                      <View style={styles.section}>
                        <Text style={[styles.sectionTitle, { color: palette.textSecondary }]}>Később</Text>
                        {restActive.map((b, i) => renderRow(b, i, 'player'))}
                      </View>
                    ) : null}
                  </>
                ) : (
                  emptyState('Nincs aktív foglalásod. Válassz pályát az Időpontok fülön.')
                )
              ) : historyPlayerBookings.length === 0 ? (
                emptyState('Még nincs lezárt vagy lemondott foglalásod.', 'time-outline')
              ) : (
                <View style={styles.section}>
                  {historyPlayerBookings.map((b, i) => renderRow(b, i, 'player'))}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <GpsCheckInModal
        visible={gpsTarget !== null}
        courtName={gpsTarget ? courtOf(gpsTarget)?.name ?? 'Pálya' : ''}
        dateKey={gpsTarget?.date ?? todayKey}
        hour={gpsTarget?.hour ?? 12}
        bookingId={gpsTarget?.id}
        onClose={() => {
          setGpsTarget(null);
          setSwipeNonce((n) => n + 1);
        }}
        onSuccess={(msg) => setFeedback(msg)}
      />

      <RevertNoShowModal
        visible={revertTarget !== null}
        booking={revertTarget}
        courtName={revertTarget ? courtOf(revertTarget)?.name ?? 'Pálya' : ''}
        onClose={() => setRevertTarget(null)}
        onConfirm={async (bookingId, reason) => {
          const res = await revertNoShow(bookingId, reason);
          if (res.ok && res.data) {
            setFeedback(`No-show visszavonva (+${res.data.restoredPoints} pont visszaírva).`);
          }
          return res;
        }}
      />

      {feedback ? (
        <View pointerEvents="box-none" style={styles.toastAnchor}>
          <View style={[styles.toastCard, getWebBlurStyle(18)]}>
            <Ionicons name="checkmark-circle" size={20} color={Glow.icon} />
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

/* ------------------------------------------------------------------ */
/* Kis kerek gomb                                                      */
/* ------------------------------------------------------------------ */

function PillButton({
  label,
  icon,
  onPress,
  tone = 'default',
  style,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  tone?: 'default' | 'primary' | 'success' | 'danger';
  style?: object;
}) {
  const { palette } = useAppPalette();
  const colors = {
    default: { bg: palette.glassBgSubtle, border: palette.glassBorder, fg: palette.text, icon: palette.textSecondary },
    primary: { bg: Glow.fill, border: Glow.border, fg: '#FFFFFF', icon: Glow.icon },
    success: { bg: palette.freeBg, border: palette.freeBorder, fg: palette.freeText, icon: palette.freeText },
    danger: { bg: palette.dangerSoft, border: palette.conflictBorder, fg: palette.dangerText, icon: palette.dangerText },
  }[tone];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: colors.bg, borderColor: colors.border },
        pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] },
        style,
      ]}>
      {icon ? <Ionicons name={icon} size={16} color={colors.icon} /> : null}
      <Text style={[styles.pillText, { color: colors.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: {
    paddingHorizontal: Space.lg,
    paddingTop: Space.lg,
    paddingBottom: 120,
  },
  container: {
    maxWidth: 620,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: Fonts.light,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Tabs
  tabs: {
    flexDirection: 'row',
    gap: Space.xl,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginTop: -Space.xs,
  },
  tab: {
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    marginBottom: -StyleSheet.hairlineWidth,
  },
  tabText: { fontFamily: Fonts.medium, fontSize: 15 },

  // Hero
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  heroPhoto: {
    height: 260,
    padding: Space.lg,
    justifyContent: 'space-between',
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Space.sm,
  },
  glassChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(7, 11, 20, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  glassChipText: { fontFamily: Fonts.medium, fontSize: 12, color: '#FFFFFF' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  heroBottom: { gap: 2 },
  heroTimeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  heroTime: {
    fontFamily: Fonts.serif,
    fontSize: 72,
    lineHeight: 74,
    color: '#FFFFFF',
    letterSpacing: -1.5,
  },
  heroTimeEnd: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    color: 'rgba(238, 242, 255, 0.7)',
    marginBottom: 12,
  },
  heroCourt: { fontFamily: Fonts.semibold, fontSize: 18, color: '#FFFFFF' },
  heroMeta: { fontFamily: Fonts.regular, fontSize: 13, color: 'rgba(238, 242, 255, 0.72)' },
  heroBody: {
    padding: Space.lg,
    gap: Space.md,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  summaryText: { flex: 1, fontFamily: Fonts.regular, fontSize: 14 },

  // Check-in & actions
  checkInBlock: { gap: 8 },
  checkedIn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
  },
  checkedInText: { fontFamily: Fonts.semibold, fontSize: 15 },
  hint: { fontFamily: Fonts.regular, fontSize: 12, textAlign: 'center' },
  actionsBlock: { gap: 10 },
  pillRow: { flexDirection: 'row', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
  },
  pillText: { fontFamily: Fonts.medium, fontSize: 14 },
  cancelLink: { alignSelf: 'center', paddingVertical: 4 },
  cancelText: { fontFamily: Fonts.medium, fontSize: 13 },

  // Rows
  section: { gap: 10 },
  sectionTitle: {
    fontFamily: Fonts.semibold,
    fontSize: 13,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  rowCard: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    paddingRight: Space.lg,
  },
  thumb: { width: 56, height: 56, borderRadius: 14 },
  rowMid: { flex: 1, gap: 1 },
  rowDate: { fontFamily: Fonts.regular, fontSize: 12 },
  rowName: { fontFamily: Fonts.semibold, fontSize: 15 },
  rowStatus: { fontFamily: Fonts.regular, fontSize: 12 },
  rowTime: { fontFamily: Fonts.serif, fontSize: 30 },
  struck: { textDecorationLine: 'line-through' },
  rowDetails: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: Space.md,
    gap: Space.md,
  },
  detailMeta: { fontFamily: Fonts.regular, fontSize: 13 },

  // Reception
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiTile: {
    flex: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
  },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 44, lineHeight: 48 },
  kpiLabel: { fontFamily: Fonts.regular, fontSize: 13 },
  dayStrip: { flexDirection: 'row', gap: 8 },
  dayChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  dayChipActive: {
    backgroundColor: '#3D6BFF',
    borderColor: 'rgba(160, 190, 255, 0.7)',
  },
  dayChipTop: { fontFamily: Fonts.medium, fontSize: 11 },
  dayChipNum: { fontFamily: Fonts.serif, fontSize: 24, lineHeight: 28 },
  walkInRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walkInInput: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    fontFamily: Fonts.regular,
    fontSize: 14,
  },

  // Empty & toast
  empty: {
    borderRadius: Radius.lg,
    padding: Space.xl,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: { fontFamily: Fonts.regular, fontSize: 14, textAlign: 'center' },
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
    borderWidth: 1,
    borderColor: Glow.border,
    backgroundColor: 'rgba(10, 17, 34, 0.94)',
  },
  toastText: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
});
