import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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

import { BookingModal } from '@/components/BookingModal';
import { DirectCalendarView } from '@/components/DirectCalendarView';
import {
  AmbientBackdrop,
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
  getSportAccent,
  getWebBlurStyle,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
import { SPORT_IMAGES, SPORT_TAGLINES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court, SlotState, SportType } from '@/types/domain';
import {
  checkUserBookingLimit,
  formatCurrency,
  formatHourRange,
  getRelatedCourtIds,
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

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const dates = useMemo(() => getUpcomingDates(14), []);
  const [viewMode, setViewMode] = useState<'browse' | 'book'>('browse');
  const [topTab, setTopTab] = useState<'courts' | 'calendar'>('courts');
  const [selectedDate, setSelectedDate] = useState(dates[0].dateKey);
  const [sportFilter, setSportFilter] = useState<'all' | SportType>('all');
  const [selectedCourtId, setSelectedCourtId] = useState<string>(state.courts[0]?.id ?? '');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [onlyFree, setOnlyFree] = useState(false);
  const [modalTarget, setModalTarget] = useState<{ court: Court; hour: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Choreographed stage & hero animations
  const stageAnim = useRef(new Animated.Value(1)).current;
  const heroZoom = useRef(new Animated.Value(1)).current;
  const dockSlide = useRef(new Animated.Value(0)).current;

  const filteredCourts = useMemo(() => {
    if (sportFilter === 'all') return state.courts;
    return state.courts.filter((c) => c.sport === sportFilter);
  }, [state.courts, sportFilter]);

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
    state.courts.find((c) => c.id === selectedCourtId) ?? filteredCourts[0] ?? null;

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

  const activeDateMeta = dates.find((d) => d.dateKey === selectedDate) ?? dates[0];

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
          state.bookings,
          state.closures,
          currentUser?.id ?? null
        )
      );
    }
    return list;
  }, [activeCourt, selectedDate, state.courts, state.bookings, state.closures, currentUser]);

  // Free slot counts per court for today / selectedDate
  const freeCountsByCourt = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of state.courts) {
      let free = 0;
      for (let h = c.openHour; h < c.closeHour; h++) {
        const s = getSlotState(
          c,
          selectedDate,
          h,
          state.courts,
          state.bookings,
          state.closures,
          currentUser?.id ?? null
        );
        if (s.kind === 'free' && !s.isPast) free++;
      }
      map[c.id] = free;
    }
    return map;
  }, [state.courts, selectedDate, state.bookings, state.closures, currentUser]);

  // Availability dots across the 14-day strip for activeCourt
  const dayHasFreeMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    if (!activeCourt) return map;
    for (const d of dates) {
      let hasFree = false;
      for (let h = activeCourt.openHour; h < activeCourt.closeHour; h++) {
        const s = getSlotState(
          activeCourt,
          d.dateKey,
          h,
          state.courts,
          state.bookings,
          state.closures,
          currentUser?.id ?? null
        );
        if (s.kind === 'free' && !s.isPast) {
          hasFree = true;
          break;
        }
      }
      map[d.dateKey] = hasFree;
    }
    return map;
  }, [activeCourt, dates, state.courts, state.bookings, state.closures, currentUser]);

  const limitCheck = currentUser
    ? checkUserBookingLimit(currentUser, state.bookings)
    : { allowed: true, activeCount: 0 };

  const relation = activeCourt ? getRelatedCourtIds(activeCourt, state.courts) : null;

  const backdropAccent =
    viewMode === 'book' && activeCourt
      ? getSportAccent(activeCourt.sport, isDark).color
      : sportFilter !== 'all'
        ? getSportAccent(sportFilter, isDark).color
        : palette.primary;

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

  const isCompact = width < 430;
  const horizontalPad = isCompact ? 12 : Space.lg;
  const containerWidth = Math.min(width - horizontalPad * 2, 920);
  const browseCols = width >= 700 ? 2 : 1;
  const slotCols = width >= 680 ? 2 : 1;
  const colGap = 12;
  const browseCardWidth =
    browseCols === 1 ? '100%' : Math.floor((containerWidth - colGap) / 2);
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

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <AmbientBackdrop accentColor={backdropAccent} />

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
          {currentUser && currentUser.role === 'player' && currentUser.reliabilityPoints < 50 ? (
            <IOSBanner
              tone="warning"
              icon="shield-half-outline"
              text={`50 pont alatti korlátozás (${currentUser.reliabilityPoints} pt): egyszerre legfeljebb 1 aktív foglalásod lehet (jelenleg: ${limitCheck.activeCount}/1).`}
            />
          ) : null}

          {toast ? <IOSBanner tone="success" icon="checkmark-circle" text={toast} /> : null}

          {viewMode === 'browse' ? (
            /* ================= STAGE 1: COURT GALLERY OR DIRECT CALENDAR ================= */
            <View style={styles.stageWrap}>
              <View style={styles.pageHeader}>
                <Text style={[IOSType.largeTitle, { color: palette.text }]}>
                  {topTab === 'calendar' ? 'Naptárnézet' : 'Válassz pályát'}
                </Text>
                <Text style={[IOSType.subhead, { color: palette.textMuted }]} numberOfLines={1}>
                  {state.center.address} •{' '}
                  {topTab === 'calendar'
                    ? 'Válassz napot és kattints egy szabad órára'
                    : 'Kattints egy pályára a foglaláshoz'}
                </Text>
              </View>

              <IOSSegmentedControl<'courts' | 'calendar'>
                value={topTab}
                onChange={setTopTab}
                options={[
                  { value: 'courts', label: 'Pályák' },
                  { value: 'calendar', label: 'Direkt naptár' },
                ]}
              />

              {/* Single Sport Filter Pill Rail */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.hScroll}>
                {SPORT_FILTERS.map((f) => {
                  const active = sportFilter === f.id;
                  const count =
                    f.id === 'all'
                      ? state.courts.length
                      : state.courts.filter((c) => c.sport === f.id).length;
                  if (f.id !== 'all' && count === 0) return null;

                  const sportColor =
                    f.id === 'all' ? palette.primary : getSportAccent(f.id, isDark).color;

                  return (
                    <AnimatedPressable
                      key={f.id}
                      onPress={() => setSportFilter(f.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.filterChip,
                        active
                          ? {
                              backgroundColor: palette.heroBg,
                              borderColor: palette.heroBorder,
                              borderWidth: 1,
                            }
                          : getGlassStyle(isDark, 'subtle'),
                      ]}>
                      {f.id === 'all' ? (
                        <Ionicons
                          name="sparkles-outline"
                          size={15}
                          color={active ? palette.accent : palette.primaryText}
                        />
                      ) : (
                        <SportIcon
                          sport={f.id}
                          size={15}
                          color={active ? palette.accent : sportColor}
                        />
                      )}
                      <Text
                        style={[
                          styles.filterChipText,
                          { color: active ? '#FFFFFF' : palette.textSecondary },
                        ]}>
                        {f.label}
                      </Text>
                      <View
                        style={[
                          styles.filterCountPill,
                          {
                            backgroundColor: active
                              ? palette.accentSoft
                              : palette.glassBgSubtle,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.filterCountText,
                            IOSType.tabular,
                            { color: active ? palette.accent : palette.textMuted },
                          ]}>
                          {count}
                        </Text>
                      </View>
                    </AnimatedPressable>
                  );
                })}
              </ScrollView>

              {topTab === 'calendar' ? (
                <DirectCalendarView
                  courts={state.courts}
                  filteredCourts={filteredCourts}
                  bookings={state.bookings}
                  closures={state.closures}
                  currentUserId={currentUser?.id ?? null}
                  dates={dates}
                  selectedDate={selectedDate}
                  onSelectDate={setSelectedDate}
                  onSelectSlot={(court, hour) => setModalTarget({ court, hour })}
                  onInspectCourt={openCourtBooking}
                />
              ) : filteredCourts.length === 0 ? (
                <IOSGroupedCard style={styles.emptyBox}>
                  <Ionicons name="search-outline" size={28} color={palette.textMuted} />
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    Nincs ilyen sportágú pálya
                  </Text>
                  <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                    Válassz másik sportágat a fenti szűrőben.
                  </Text>
                </IOSGroupedCard>
              ) : (
                <View style={[styles.browseGrid, { gap: colGap }]}>
                  {filteredCourts.map((c, idx) => {
                    const rel = getRelatedCourtIds(c, state.courts);
                    const freeCount = freeCountsByCourt[c.id] ?? 0;
                    const perPerson = Math.round(c.hourlyRate / Math.max(1, c.recommendedCapacity));

                    return (
                      <FadeSlideIn
                        key={`${sportFilter}-${c.id}`}
                        delay={Math.min(idx * 55, 280)}
                        duration={360}
                        distance={18}
                        scaleFrom={0.96}
                        style={{ width: browseCardWidth }}>
                        <AnimatedPressable
                          onPress={() => openCourtBooking(c.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`${c.name}, ${freeCount} szabad idősáv`}
                          style={[
                            styles.browseCard,
                            { borderColor: palette.glassBorder },
                            getCardShadow(isDark),
                          ]}>
                          <Image
                            source={SPORT_IMAGES[c.sport]}
                            style={StyleSheet.absoluteFill}
                            contentFit="cover"
                            transition={320}
                          />
                          <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

                          {/* Top Row */}
                          <View style={styles.browseTop}>
                            <View
                              style={[
                                styles.sportGlassPill,
                                {
                                  backgroundColor: palette.darkGlassBg,
                                  borderColor: palette.darkGlassBorder,
                                },
                                getWebBlurStyle(12),
                              ]}>
                              <SportIcon sport={c.sport} size={14} color={palette.accent} />
                              <Text style={styles.sportGlassText}>
                                {SPORT_META[c.sport].label}
                              </Text>
                            </View>

                            <View
                              style={[
                                styles.availBadge,
                                {
                                  backgroundColor:
                                    freeCount > 0 ? palette.accent : palette.darkGlassBg,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.availBadgeText,
                                  IOSType.tabular,
                                  { color: freeCount > 0 ? palette.accentText : '#FFFFFF' },
                                ]}>
                                {freeCount > 0 ? `${freeCount} szabad` : 'Telt'}
                              </Text>
                            </View>
                          </View>

                          {/* Bottom Frosted Dock */}
                          <View
                            style={[
                              styles.browseDock,
                              {
                                backgroundColor: palette.darkGlassBg,
                                borderColor: palette.darkGlassBorder,
                              },
                              getWebBlurStyle(18),
                            ]}>
                            <View style={styles.browseDockLeft}>
                              <Text style={styles.browseTitle} numberOfLines={1}>
                                {c.name}
                              </Text>
                              <Text
                                style={[styles.browseMeta, IOSType.tabular]}
                                numberOfLines={1}>
                                {formatCurrency(c.hourlyRate)}/óra • ~{formatCurrency(perPerson)}/fő
                                {' • '}
                                {String(c.openHour).padStart(2, '0')}:00–
                                {String(c.closeHour).padStart(2, '0')}:00
                              </Text>
                              {rel.parentCourt || rel.childCourts.length > 0 ? (
                                <Text style={styles.browseDivTag} numberOfLines={1}>
                                  {rel.parentCourt
                                    ? `Osztható részpálya (${rel.parentCourt.name})`
                                    : 'Osztható főterem'}
                                </Text>
                              ) : null}
                            </View>

                            <View
                              style={[
                                styles.goCircle,
                                { backgroundColor: palette.accent },
                              ]}>
                              <Ionicons
                                name="arrow-forward"
                                size={18}
                                color={palette.accentText}
                              />
                            </View>
                          </View>
                        </AnimatedPressable>
                      </FadeSlideIn>
                    );
                  })}
                </View>
              )}
            </View>
          ) : activeCourt ? (
            /* ================= STAGE 2: FOCUSED COURT BOOKING VIEW ================= */
            <View style={styles.stageWrap}>
              {/* Immersive Hero Photo Card */}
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
                    <Text style={styles.bookHeroTagline} numberOfLines={1}>
                      {SPORT_TAGLINES[activeCourt.sport]}
                    </Text>
                    <Text style={styles.bookHeroTitle} numberOfLines={2}>
                      {activeCourt.name}
                    </Text>
                    <Text style={[styles.bookHeroSub, IOSType.tabular]} numberOfLines={1}>
                      {formatCurrency(activeCourt.hourlyRate)}/óra • ~
                      {formatCurrency(
                        activeCourt.hourlyRate / Math.max(1, activeCourt.recommendedCapacity)
                      )}
                      /fő • Helyszíni fizetés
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

              {relation?.parentCourt ? (
                <IOSBanner
                  tone="info"
                  icon="git-branch-outline"
                  text={`Osztható terem részpályája (${relation.parentCourt.name})`}
                />
              ) : null}

              {relation && relation.childCourts.length > 0 ? (
                <IOSBanner
                  tone="info"
                  icon="git-branch-outline"
                  text={`Egész csarnok (részpályák: ${relation.childCourts.map((c) => c.name).join(', ')})`}
                />
              ) : null}

              {/* Compact 14-Day Glass Date Strip */}
              <View style={styles.section}>
                <IOSSectionHeader
                  title="Dátum"
                  rightLabel={`${activeDateMeta.dayShort}, ${activeDateMeta.monthShort} ${activeDateMeta.dayNum}.`}
                />
                <IOSGroupedCard style={styles.dateStripCard}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.dateScroll}>
                    {dates.map((d) => {
                      const active = d.dateKey === selectedDate;
                      const hasFree = dayHasFreeMap[d.dateKey];
                      return (
                        <AnimatedPressable
                          key={d.dateKey}
                          onPress={() => setSelectedDate(d.dateKey)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          accessibilityLabel={`${d.dayShort} ${d.monthShort} ${d.dayNum}`}
                          style={[
                            styles.dateItem,
                            {
                              backgroundColor: active
                                ? palette.heroBg
                                : palette.glassBgSubtle,
                              borderColor: active
                                ? palette.heroBorder
                                : palette.glassStroke,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.dateDay,
                              { color: active ? palette.accent : palette.textMuted },
                            ]}>
                            {d.dayShort}
                          </Text>
                          <Text
                            style={[
                              styles.dateNum,
                              IOSType.tabular,
                              { color: active ? '#FFFFFF' : palette.text },
                            ]}>
                            {d.dayNum}
                          </Text>
                          <Text
                            style={[
                              styles.dateMonth,
                              { color: active ? palette.heroTextMuted : palette.textMuted },
                            ]}>
                            {d.monthShort}
                          </Text>
                          <View
                            style={[
                              styles.availDot,
                              {
                                backgroundColor: hasFree
                                  ? active
                                    ? palette.accent
                                    : palette.freeDot
                                  : 'transparent',
                              },
                            ]}
                          />
                        </AnimatedPressable>
                      );
                    })}
                  </ScrollView>
                </IOSGroupedCard>
              </View>

              {/* Single-Row Period + OnlyFree Filter Rail */}
              <View style={styles.section}>
                <IOSSectionHeader
                  title="Órás idősávok"
                  rightLabel={`${freeSlots.length} szabad`}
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

              {/* Uniform Full-Width Glass Slot Rows */}
              {visibleSlots.length === 0 ? (
                <IOSGroupedCard style={styles.emptyBox}>
                  <Ionicons name="calendar-clear-outline" size={28} color={palette.textMuted} />
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    Nincs megjeleníthető idősáv
                  </Text>
                  <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                    Válassz másik napszakot vagy dátumot.
                  </Text>
                  {(onlyFree || periodFilter !== 'all') ? (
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
                      statusLabel = 'Foglalt';
                      icon = 'close-circle';
                    } else if (slot.kind === 'conflict_parent') {
                      dotColor = palette.conflictDot;
                      iconBg = palette.conflictBg;
                      fg = palette.conflictText;
                      borderCol = palette.conflictBorder;
                      statusLabel = `Egész terem foglalt (${slot.conflictCourtName ?? 'Főterem'})`;
                      icon = 'git-branch';
                    } else if (slot.kind === 'conflict_child') {
                      dotColor = palette.conflictDot;
                      iconBg = palette.conflictBg;
                      fg = palette.conflictText;
                      borderCol = palette.conflictBorder;
                      statusLabel = `Részpálya foglalt (${slot.conflictCourtName ?? 'Részpálya'})`;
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
                      statusLabel = 'Elmúlt időpont';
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
                          disabled={!isBookable}
                          onPress={() => setModalTarget({ court: activeCourt, hour: slot.hour })}
                          accessibilityRole="button"
                          accessibilityLabel={`${formatHourRange(slot.hour)}, ${statusLabel}`}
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
            </View>
          ) : null}
        </Animated.View>
      </ScrollView>

      <BookingModal
        visible={modalTarget !== null}
        court={modalTarget?.court ?? null}
        dateKey={selectedDate}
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
  dateStripCard: {
    paddingVertical: Space.sm,
  },
  dateScroll: {
    paddingHorizontal: Space.sm,
    gap: 8,
  },
  dateItem: {
    width: 52,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  dateDay: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  dateNum: {
    fontSize: 16,
    fontWeight: '800',
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: '500',
  },
  availDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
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
