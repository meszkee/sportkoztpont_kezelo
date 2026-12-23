import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { calendarBookings } from '@/utils/waitlist';
import { useWaitlist } from '@/hooks/useWaitlist';
import { BookingModal } from '@/components/BookingModal';
import { CourtBrowser } from '@/components/night/CourtBrowser';
import { NightBackground } from '@/components/night/NightBackground';
import { CourtCalendarGrid, CourtWeekMatrix } from '@/components/DirectCalendarView';
import {
  AnimatedPressable,
  FadeSlideIn,
} from '@/components/glass/GlassPrimitives';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSegmentedControl,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  getCardShadow,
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
import { Court, SlotState, SportType } from '@/types/domain';
import {
  checkUserBookingLimit,
  formatCurrency,
  formatHourRange,
  getSlotState,
  getUpcomingDates,
} from '@/utils/bookingRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

type PeriodFilter = 'all' | 'morning' | 'afternoon' | 'evening';

const SPORT_FILTERS: Array<{ id: 'all' | SportType; label: string }> = [
  { id: 'all', label: 'Összes' },
  { id: 'foci', label: 'Foci' },
  { id: 'kosarlabda', label: 'Kosárlabda' },
  { id: 'kezilabda', label: 'Kézilabda' },
  { id: 'vizilabda', label: 'Vízilabda' },
  { id: 'egyeb', label: 'Egyéb' },
];

const PERIOD_FILTERS: Array<{ id: PeriodFilter; label: string }> = [
  { id: 'all', label: 'Mind' },
  { id: 'morning', label: 'Délelőtt' },
  { id: 'afternoon', label: 'Délután' },
  { id: 'evening', label: 'Este' },
];

export default function CalendarBookingScreen() {
  const { palette, isDark } = useAppPalette();
  const { state, currentUser } = useAppStore();
  const { width } = useWindowDimensions();
  const router = useRouter();

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const dates = useMemo(() => getUpcomingDates(14), []);
  const [viewMode, setViewMode] = useState<'browse' | 'book'>('browse');
  const [bookViewMode, setBookViewMode] = useState<'calendar' | 'grid'>('calendar');
  const activeCourts = useMemo(() => state.courts.filter((c) => !c.isArchived), [state.courts]);
  const [selectedDate, setSelectedDate] = useState(dates[0].dateKey);
  const [sportFilter, setSportFilter] = useState<'all' | SportType>('all');
  const [selectedCourtId, setSelectedCourtId] = useState<string>(activeCourts[0]?.id ?? '');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [onlyFree, setOnlyFree] = useState(false);
  const [modalTarget, setModalTarget] = useState<{
    court: Court;
    dateKey: string;
    hour: number;
  } | null>(null);
  const { waitlistAction, waitlistError, now: calendarTime } = useWaitlist();
  const visibleBookings = useMemo(() => calendarBookings(state, calendarTime), [state, calendarTime]);
  const [toast, setToast] = useState<string | null>(null);

  const stageAnim = useRef(new Animated.Value(1)).current;
  const heroZoom = useRef(new Animated.Value(1)).current;
  const dockSlide = useRef(new Animated.Value(0)).current;

  const filteredCourts = useMemo(() => {
    if (sportFilter === 'all') return activeCourts;
    return activeCourts.filter((c) => c.sport === sportFilter);
  }, [activeCourts, sportFilter]);

  useEffect(() => {
    if (filteredCourts.length > 0 && !filteredCourts.some((c) => c.id === selectedCourtId)) {
      setSelectedCourtId(filteredCourts[0].id);
    }
  }, [filteredCourts, selectedCourtId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const activeCourt =
    activeCourts.find((c) => c.id === selectedCourtId) ?? filteredCourts[0] ?? null;

  useEffect(() => {
    if (viewMode === 'book' && !activeCourt) {
      setViewMode('browse');
    }
  }, [viewMode, activeCourt]);

  const openCourtBooking = (courtId: string) => {
    Animated.timing(stageAnim, {
      toValue: 0,
      duration: 150,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      setSelectedCourtId(courtId);
      setPeriodFilter('all');
      setBookViewMode('calendar');
      setViewMode('book');
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      heroZoom.setValue(1.12);
      dockSlide.setValue(18);
      Animated.parallel([
        Animated.spring(stageAnim, {
          toValue: 1,
          useNativeDriver: USE_NATIVE_DRIVER,
          speed: 18,
          bounciness: 5,
        }),
        Animated.timing(heroZoom, {
          toValue: 1,
          duration: 620,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(dockSlide, {
          toValue: 0,
          duration: 380,
          delay: 70,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    });
  };

  const backToBrowse = () => {
    Animated.timing(stageAnim, {
      toValue: 0,
      duration: 140,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      setViewMode('browse');
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      Animated.spring(stageAnim, {
        toValue: 1,
        useNativeDriver: USE_NATIVE_DRIVER,
        speed: 20,
        bounciness: 5,
      }).start();
    });
  };

  const slots: SlotState[] = useMemo(() => {
    if (!activeCourt) return [];
    const list: SlotState[] = [];
    for (let h = activeCourt.openHour; h < activeCourt.closeHour; h++) {
      list.push(
        getSlotState(
          activeCourt,
          selectedDate,
          h,
          state.courts,
          visibleBookings,
          state.closures,
          currentUser?.id ?? null
        )
      );
    }
    return list;
  }, [activeCourt, selectedDate, state.courts, visibleBookings, state.closures, currentUser]);

  const freeHoursByCourt = useMemo(() => {
    const map: Record<string, number[]> = {};
    for (const c of activeCourts) {
      const hours: number[] = [];
      for (let h = c.openHour; h < c.closeHour; h++) {
        const s = getSlotState(c, selectedDate, h, state.courts, visibleBookings, state.closures, currentUser?.id ?? null);
        if (s.kind === 'free' && !s.isPast) hours.push(h);
      }
      map[c.id] = hours;
    }
    return map;
  }, [activeCourts, state.courts, selectedDate, visibleBookings, state.closures, currentUser]);

  const availableSports = useMemo(
    () => SPORT_FILTERS.map((f) => f.id).filter((id): id is SportType => id !== 'all' && activeCourts.some((c) => c.sport === id)),
    [activeCourts]
  );

  const nextBooking = useMemo(() => {
    if (!currentUser) return null;
    const now = new Date();
    const todayKey = dates[0].dateKey;
    const upcoming = state.bookings
      .filter((b) => b.userId === currentUser.id && b.status === 'active')
      .filter((b) => b.date > todayKey || (b.date === todayKey && b.hour > now.getHours()))
      .sort((x, y) => (x.date + String(x.hour).padStart(2, '0')).localeCompare(y.date + String(y.hour).padStart(2, '0')));
    const b = upcoming[0];
    if (!b) return null;
    const court = state.courts.find((c) => c.id === b.courtId);
    const [, m, d] = b.date.split('-');
    return { label: `${court?.name ?? 'Pálya'}, ${m}.${d}.`, time: `${b.hour}:00` };
  }, [currentUser, state.bookings, state.courts, dates]);

  const threshold = state.scoringRules?.restrictionThreshold ?? 50;
  const limitCheck = currentUser
    ? checkUserBookingLimit(currentUser, state.bookings, new Date(), threshold)
    : { allowed: true, activeCount: 0 };

  const freeSlots = useMemo(
    () => slots.filter((s) => s.kind === 'free' && !s.isPast),
    [slots]
  );

  const visibleSlots = useMemo(() => {
    return slots.filter((s) => {
      if (onlyFree && !(s.kind === 'free' && !s.isPast)) return false;
      if (periodFilter === 'morning') return s.hour < 12;
      if (periodFilter === 'afternoon') return s.hour >= 12 && s.hour < 18;
      if (periodFilter === 'evening') return s.hour >= 18;
      return true;
    });
  }, [slots, onlyFree, periodFilter]);

  const activeDateMeta = dates.find((d) => d.dateKey === selectedDate) ?? dates[0];

  const isCompact = width < 430;
  const horizontalPad = isCompact ? 12 : Space.lg;
  const containerWidth = Math.min(width - horizontalPad * 2, 920);
  const slotCols = width >= 680 ? 2 : 1;
  const colGap = 12;
  const slotCardWidth =
    slotCols === 1 ? '100%' : Math.floor((containerWidth - colGap) / 2);

  const stageTranslateY = stageAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });
  const stageScale = stageAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.975, 1],
  });

  if (currentUser && currentUser.role !== 'player') {
    return (
      <Redirect
        href={currentUser.role === 'manager' ? '/(tabs)/admin' : '/(tabs)/bookings'}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark ? <NightBackground /> : null}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, { paddingHorizontal: horizontalPad }]}>
        <Animated.View
          style={[
            styles.container,
            {
              opacity: stageAnim,
              transform: [{ translateY: stageTranslateY }, { scale: stageScale }],
            },
          ]}>
          {currentUser && currentUser.role === 'player' && currentUser.reliabilityPoints < threshold ? (
            <IOSBanner
              tone="warning"
              icon="shield-half-outline"
              text={`${threshold} pont alatti korlátozás (${currentUser.reliabilityPoints} pt): egyszerre legfeljebb 1 aktív foglalásod lehet (jelenleg: ${limitCheck.activeCount}/1).`}
            />
          ) : null}

          {state.waitlistOffers?.map(offer => {
            const court = state.courts.find(c => c.id === offer.courtId);
            if (!court || offer.userId !== currentUser?.id || offer.expiresAt <= calendarTime) return null;
            const remaining = Math.ceil((offer.expiresAt - calendarTime) / 60000);
            return (
              <IOSGroupedCard key={offer.bookingId} style={{ padding: Space.md, gap: Space.sm }}>
                <Text style={{ color: palette.primaryText, fontWeight: '700' }}>
                  Te következel a várólistán • még {remaining} perc
                </Text>
                <Text style={{ color: palette.text }}>{court.name} • {offer.date} • {formatHourRange(offer.hour)}</Text>
                <IOSButton
                  label="Ajánlat elfogadása"
                  onPress={() => setModalTarget({ court, dateKey: offer.date, hour: offer.hour })}
                />
              </IOSGroupedCard>
            );
          })}
          {waitlistError ? <IOSBanner tone="danger" icon="alert-circle" text={waitlistError} /> : null}
          {toast ? <IOSBanner tone="success" icon="checkmark-circle" text={toast} /> : null}

          {viewMode === 'browse' ? (
            <CourtBrowser
              courts={filteredCourts}
              sports={availableSports}
              sportFilter={sportFilter}
              onFilter={setSportFilter}
              freeHours={freeHoursByCourt}
              onOpen={openCourtBooking}
              dateLabel={`${activeDateMeta.dayShort}, ${activeDateMeta.monthShort}. ${activeDateMeta.dayNum}.`}
              nextBooking={nextBooking}
              onOpenBookings={() => router.push('/(tabs)/bookings')}
            />
          ) : activeCourt ? (
            /* ================= STAGE 2: COURT HERO + DIRECT CALENDAR VIEWS ================= */
            <View style={styles.stageWrap}>
              <View
                style={[
                  styles.bookHero,
                  { borderColor: palette.glassBorder },
                  getCardShadow(isDark),
                ]}>
                <Animated.View
                  style={[
                    StyleSheet.absoluteFill,
                    { transform: [{ scale: heroZoom }] },
                  ]}>
                  <Image
                    source={SPORT_IMAGES[activeCourt.sport]}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    transition={360}
                  />
                </Animated.View>
                <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

                <View style={styles.bookHeroTop}>
                  <AnimatedPressable
                    onPress={backToBrowse}
                    accessibilityRole="button"
                    accessibilityLabel="Vissza a pályákhoz"
                    hitSlop={8}
                    style={[
                      styles.backGlassPill,
                      {
                        backgroundColor: palette.darkGlassBg,
                        borderColor: palette.darkGlassBorder,
                      },
                      getWebBlurStyle(14),
                    ]}>
                    <Ionicons name="chevron-back" size={16} color="#FFFFFF" />
                    <Text style={styles.backGlassText}>Pályák</Text>
                  </AnimatedPressable>

                  <View
                    style={[
                      styles.sportGlassPill,
                      {
                        backgroundColor: palette.darkGlassBg,
                        borderColor: palette.darkGlassBorder,
                      },
                      getWebBlurStyle(14),
                    ]}>
                    <SportIcon sport={activeCourt.sport} size={14} color={palette.accent} />
                    <Text style={styles.sportGlassText}>
                      {SPORT_META[activeCourt.sport].label}
                    </Text>
                  </View>
                </View>

                <Animated.View
                  style={[
                    styles.bookHeroDock,
                    {
                      backgroundColor: palette.darkGlassBg,
                      borderColor: palette.darkGlassBorder,
                      transform: [{ translateY: dockSlide }],
                    },
                    getWebBlurStyle(18),
                  ]}>
                  <View style={styles.bookHeroDockLeft}>
                    <Text style={styles.bookHeroTitle} numberOfLines={2}>
                      {activeCourt.name}
                    </Text>
                    <Text style={[styles.bookHeroSub, IOSType.tabular]} numberOfLines={1}>
                      {formatCurrency(activeCourt.hourlyRate)}/óra • ~
                      {formatCurrency(
                        activeCourt.hourlyRate / Math.max(1, activeCourt.recommendedCapacity)
                      )}
                      /fő
                    </Text>
                  </View>
                  <View style={[styles.availBadge, { backgroundColor: palette.accent }]}>
                    <Text
                      style={[
                        styles.availBadgeText,
                        IOSType.tabular,
                        { color: palette.accentText },
                      ]}>
                      {freeSlots.length} szabad
                    </Text>
                  </View>
                </Animated.View>
              </View>

              {/* Calendar View Mode Switcher AFTER court selection */}
              <IOSSegmentedControl<'calendar' | 'grid'>
                value={bookViewMode}
                onChange={setBookViewMode}
                options={[
                  { value: 'calendar', label: 'Naptár' },
                  { value: 'grid', label: 'Órarend rács' },
                ]}
              />

              {bookViewMode === 'grid' ? (
                <CourtWeekMatrix
                  waitlistAction={waitlistAction}
                  court={activeCourt}
                  courts={state.courts}
                  bookings={visibleBookings}
                  closures={state.closures}
                  currentUserId={currentUser?.id ?? null}
                  dates={dates}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onSelectSlot={(dateKey, hour) => {
                    setSelectedDate(dateKey);
                    setModalTarget({ court: activeCourt, dateKey, hour });
                  }}
                />
              ) : (
                <>
                  {/* Direct Monday–Sunday Calendar Grid for Selected Court */}
                  <CourtCalendarGrid
                    court={activeCourt}
                    courts={state.courts}
                    bookings={visibleBookings}
                    closures={state.closures}
                    currentUserId={currentUser?.id ?? null}
                    dates={dates}
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                  />

                  {/* Single-Row Period + OnlyFree Filter Rail */}
                  <View style={styles.section}>
                    <IOSSectionHeader
                      title={`Órás idősávok • ${activeDateMeta.dayShort}, ${activeDateMeta.monthShort} ${activeDateMeta.dayNum}.`}
                    />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.hScroll}>
                      {PERIOD_FILTERS.map((p) => {
                        const active = periodFilter === p.id;
                        return (
                          <AnimatedPressable
                            key={p.id}
                            onPress={() => setPeriodFilter(p.id)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={[
                              styles.periodPill,
                              active
                                ? {
                                    backgroundColor: palette.heroBg,
                                    borderColor: palette.heroBorder,
                                    borderWidth: 1,
                                  }
                                : getGlassStyle(isDark, 'subtle'),
                            ]}>
                            <Text
                              style={[
                                styles.periodText,
                                { color: active ? '#FFFFFF' : palette.textSecondary },
                              ]}>
                              {p.label}
                            </Text>
                          </AnimatedPressable>
                        );
                      })}

                      <AnimatedPressable
                        onPress={() => setOnlyFree((v) => !v)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: onlyFree }}
                        style={[
                          styles.periodPill,
                          onlyFree
                            ? {
                                backgroundColor: palette.primary,
                                borderColor: palette.primary,
                                borderWidth: 1,
                              }
                            : getGlassStyle(isDark, 'subtle'),
                        ]}>
                        <Ionicons
                          name={onlyFree ? 'checkmark-circle' : 'filter-outline'}
                          size={14}
                          color={onlyFree ? palette.onPrimary : palette.primaryText}
                        />
                        <Text
                          style={[
                            styles.periodText,
                            { color: onlyFree ? palette.onPrimary : palette.textSecondary },
                          ]}>
                          Csak szabad ({freeSlots.length})
                        </Text>
                      </AnimatedPressable>
                    </ScrollView>
                  </View>

                  {visibleSlots.length === 0 ? (
                    <IOSGroupedCard style={styles.emptyBox}>
                      <Ionicons name="calendar-clear-outline" size={28} color={palette.textMuted} />
                      <Text style={[IOSType.headline, { color: palette.text }]}>
                        Nincs szabad idősáv
                      </Text>
                      {onlyFree || periodFilter !== 'all' ? (
                        <IOSButton
                          label="Szűrők törlése"
                          compact
                          variant="tinted"
                          onPress={() => {
                            setOnlyFree(false);
                            setPeriodFilter('all');
                          }}
                        />
                      ) : null}
                    </IOSGroupedCard>
                  ) : (
                    <View style={[styles.slotGrid, { gap: colGap }]}>
                      {visibleSlots.map((slot, idx) => {
                        const queue = waitlistAction(slot);
                        const isBookable = slot.kind === 'free' && !slot.isPast;

                        let dotColor: string = palette.freeDot;
                        let iconBg: string = palette.freeBg;
                        let fg: string = palette.freeText;
                        let borderCol: string = palette.freeBorder;
                        let statusLabel = 'Szabad';
                        let icon: keyof typeof Ionicons.glyphMap = 'checkmark-circle';

                        if (slot.kind === 'own_booking') {
                          dotColor = palette.ownDot;
                          iconBg = palette.ownBg;
                          fg = palette.ownText;
                          borderCol = palette.ownBorder;
                          statusLabel = 'Saját foglalás';
                          icon = 'person-circle';
                        } else if (slot.kind === 'booked') {
                          dotColor = palette.bookedDot;
                          iconBg = palette.bookedBg;
                          fg = palette.bookedText;
                          borderCol = palette.bookedBorder;
                          statusLabel = queue?.label ?? 'Foglalt';
                          icon = 'close-circle';
                        } else if (slot.kind === 'conflict_parent') {
                          dotColor = palette.conflictDot;
                          iconBg = palette.conflictBg;
                          fg = palette.conflictText;
                          borderCol = palette.conflictBorder;
                          statusLabel = 'Egész terem foglalt';
                          icon = 'git-branch';
                        } else if (slot.kind === 'conflict_child') {
                          dotColor = palette.conflictDot;
                          iconBg = palette.conflictBg;
                          fg = palette.conflictText;
                          borderCol = palette.conflictBorder;
                          statusLabel = 'Részpálya foglalt';
                          icon = 'git-branch';
                        } else if (slot.kind === 'closed') {
                          dotColor = palette.closedDot;
                          iconBg = palette.closedBg;
                          fg = palette.closedText;
                          borderCol = palette.closedBorder;
                          statusLabel = `Lezárva: ${slot.closure?.reason ?? 'Karbantartás'}`;
                          icon = 'lock-closed';
                        } else if (slot.isPast) {
                          dotColor = palette.surfaceMuted;
                          iconBg = palette.glassBgSubtle;
                          fg = palette.textMuted;
                          borderCol = palette.glassStroke;
                          statusLabel = 'Elmúlt';
                          icon = 'time-outline';
                        }

                        return (
                          <FadeSlideIn
                            key={`${activeCourt.id}-${selectedDate}-${periodFilter}-${onlyFree}-${slot.hour}`}
                            delay={Math.min(idx * 30, 300)}
                            duration={300}
                            distance={14}
                            scaleFrom={0.98}
                            style={{ width: slotCardWidth }}>
                            <AnimatedPressable
                              disabled={!isBookable && !queue?.join && !queue?.leave}
                              onPress={queue?.leave ?? queue?.join ?? (() =>
                                setModalTarget({
                                  court: activeCourt,
                                  dateKey: selectedDate,
                                  hour: slot.hour,
                                }))}
                              accessibilityRole="button"
                              accessibilityLabel={
                                queue?.leave
                                  ? `${formatHourRange(slot.hour)}, ${statusLabel}, leiratkozás a várólistáról`
                                  : `${formatHourRange(slot.hour)}, ${statusLabel}`
                              }
                              style={[
                                styles.slotRow,
                                getGlassStyle(isDark, isBookable ? 'strong' : 'subtle'),
                                {
                                  borderColor: isBookable ? borderCol : palette.glassStroke,
                                  opacity: slot.isPast && slot.kind === 'free' ? 0.54 : 1,
                                },
                              ]}>
                              <View style={[styles.slotBar, { backgroundColor: dotColor }]} />
                              <View style={[styles.slotIconCircle, { backgroundColor: iconBg }]}>
                                <Ionicons name={icon} size={17} color={fg} />
                              </View>

                              <View style={styles.slotCenter}>
                                <Text
                                  style={[
                                    styles.slotTime,
                                    IOSType.tabular,
                                    {
                                      color:
                                        slot.isPast && slot.kind === 'free'
                                          ? palette.textMuted
                                          : palette.text,
                                    },
                                  ]}>
                                  {formatHourRange(slot.hour)}
                                </Text>
                                <Text style={[styles.slotStatus, { color: fg }]} numberOfLines={1}>
                                  {statusLabel}
                                </Text>
                              </View>

                              {isBookable ? (
                                <View style={styles.slotRight}>
                                  <Text
                                    style={[
                                      styles.slotPrice,
                                      IOSType.tabular,
                                      { color: palette.text },
                                    ]}>
                                    {formatCurrency(activeCourt.hourlyRate)}
                                  </Text>
                                  <View
                                    style={[
                                      styles.bookChip,
                                      { backgroundColor: palette.primary },
                                    ]}>
                                    <Text
                                      style={[
                                        styles.bookChipText,
                                        { color: palette.onPrimary },
                                      ]}>
                                      Foglalás
                                    </Text>
                                  </View>
                                </View>
                              ) : null}
                            </AnimatedPressable>
                          </FadeSlideIn>
                        );
                      })}
                    </View>
                  )}
                </>
              )}
            </View>
          ) : null}
        </Animated.View>
      </ScrollView>

      <BookingModal
        visible={modalTarget !== null}
        court={modalTarget?.court ?? null}
        dateKey={modalTarget?.dateKey ?? selectedDate}
        hour={modalTarget?.hour ?? null}
        onClose={() => setModalTarget(null)}
        onSuccess={(msg) => setToast(msg)}
      />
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
  stageWrap: {
    gap: Space.md,
  },
  pageHeader: {
    gap: 2,
  },
  hScroll: {
    gap: Space.sm,
    paddingVertical: 2,
  },
  filterChip: {
    minHeight: 38,
    paddingHorizontal: Space.md,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  filterCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  filterCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  browseGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  browseCard: {
    height: 196,
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.md,
    justifyContent: 'space-between',
  },
  browseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sportGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sportGlassText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  availBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  availBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  browseDock: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  browseDockLeft: {
    flex: 1,
    gap: 2,
  },
  browseTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  browseMeta: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    fontWeight: '600',
  },
  browseDivTag: {
    color: '#C8F135',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  goCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookHero: {
    height: 208,
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.md,
    justifyContent: 'space-between',
  },
  bookHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  backGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  backGlassText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  bookHeroDock: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  bookHeroDockLeft: {
    flex: 1,
    gap: 2,
  },
  bookHeroTagline: {
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 11,
    fontWeight: '600',
  },
  bookHeroTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    lineHeight: 23,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  bookHeroSub: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontSize: 12,
    fontWeight: '600',
  },
  section: {
    gap: 6,
  },
  periodPill: {
    minHeight: 36,
    paddingHorizontal: 13,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  periodText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  slotRow: {
    minHeight: 68,
    borderRadius: Radius.md,
    paddingHorizontal: Space.md,
    paddingLeft: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  slotBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 4,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  slotIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotCenter: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  slotTime: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  slotStatus: {
    fontSize: 12,
    fontWeight: '600',
  },
  slotRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  slotPrice: {
    fontSize: 13,
    fontWeight: '800',
  },
  bookChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  bookChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyBox: {
    padding: Space.xl,
    alignItems: 'center',
    gap: 8,
  },
});
