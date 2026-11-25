import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { BookingModal } from '@/components/BookingModal';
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
import { SlotState, SportType } from '@/types/domain';
import {
  checkUserBookingLimit,
  formatCurrency,
  formatHourRange,
  getRelatedCourtIds,
  getSlotState,
  getUpcomingDates,
} from '@/utils/bookingRules';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const SPORT_FILTERS: Array<{ id: 'all' | SportType; label: string }> = [
  { id: 'all', label: 'Összes' },
  { id: 'foci', label: 'Foci' },
  { id: 'kosarlabda', label: 'Kosárlabda' },
  { id: 'kezilabda', label: 'Kézilabda' },
  { id: 'vizilabda', label: 'Vízilabda' },
  { id: 'egyeb', label: 'Egyéb' },
];

export default function CalendarBookingScreen() {
  const { palette, isDark } = useAppPalette();
  const { state, currentUser } = useAppStore();
  const { width } = useWindowDimensions();

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [slotsSectionY, setSlotsSectionY] = useState(0);

  const dates = useMemo(() => getUpcomingDates(14), []);
  const [selectedDate, setSelectedDate] = useState(dates[0].dateKey);
  const [sportFilter, setSportFilter] = useState<'all' | SportType>('all');
  const [selectedCourtId, setSelectedCourtId] = useState<string>(state.courts[0]?.id ?? '');
  const [onlyFree, setOnlyFree] = useState(false);
  const [modalHour, setModalHour] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const heroZoom = useRef(new Animated.Value(1)).current;
  const heroLift = useRef(new Animated.Value(0)).current;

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
    filteredCourts.find((c) => c.id === selectedCourtId) ?? filteredCourts[0] ?? null;

  // Replay cinematic hero photo settle when switching sport or court
  useEffect(() => {
    if (!activeCourt) return;
    heroZoom.setValue(1.07);
    heroLift.setValue(12);
    Animated.parallel([
      Animated.timing(heroZoom, {
        toValue: 1,
        duration: 540,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(heroLift, {
        toValue: 0,
        useNativeDriver: USE_NATIVE_DRIVER,
        speed: 22,
        bounciness: 5,
      }),
    ]).start();
  }, [activeCourt?.id, activeCourt?.sport, heroZoom, heroLift]);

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

  // Free slot counts per court for selectedDate
  const freeCountsByCourt = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of filteredCourts) {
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
  }, [filteredCourts, selectedDate, state.courts, state.bookings, state.closures, currentUser]);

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
  const activeSportAccent = getSportAccent(activeCourt?.sport ?? 'foci', isDark);

  const freeSlots = useMemo(
    () => slots.filter((s) => s.kind === 'free' && !s.isPast),
    [slots]
  );
  const firstFreeSlot = freeSlots[0] ?? null;

  const visibleSlots = useMemo(
    () => (onlyFree ? freeSlots : slots),
    [onlyFree, freeSlots, slots]
  );

  const slotGroups = useMemo(() => {
    const morning = visibleSlots.filter((s) => s.hour < 12);
    const afternoon = visibleSlots.filter((s) => s.hour >= 12 && s.hour < 18);
    const evening = visibleSlots.filter((s) => s.hour >= 18);
    return [
      { key: 'morning', title: 'Délelőtt', icon: 'sunny-outline' as const, items: morning },
      { key: 'afternoon', title: 'Délután', icon: 'partly-sunny-outline' as const, items: afternoon },
      { key: 'evening', title: 'Este', icon: 'moon-outline' as const, items: evening },
    ].filter((g) => g.items.length > 0);
  }, [visibleSlots]);

  // Responsive grid width
  const containerWidth = Math.min(width - Space.lg * 2, 920);
  const numCols = width >= 760 ? 3 : width >= 390 ? 2 : 1;
  const colGap = 10;
  const cardWidth =
    numCols === 1 ? '100%' : Math.floor((containerWidth - colGap * (numCols - 1)) / numCols);

  const handleHeroBookingCta = () => {
    if (firstFreeSlot && limitCheck.allowed) {
      setModalHour(firstFreeSlot.hour);
    } else if (scrollRef.current) {
      scrollRef.current.scrollTo({ y: Math.max(0, slotsSectionY - 12), animated: true });
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <AmbientBackdrop accentColor={activeSportAccent.color} />

      <ScrollView ref={scrollRef} contentContainerStyle={styles.scrollContent}>
        <View style={styles.container}>
          {/* Page Header */}
          <View style={styles.pageHeader}>
            <View style={styles.titleRow}>
              <Text style={[IOSType.largeTitle, { color: palette.text }]}>Időpontok</Text>
              <View
                style={[
                  styles.datePill,
                  getGlassStyle(isDark, 'subtle'),
                ]}>
                <Ionicons name="calendar-outline" size={13} color={palette.primaryText} />
                <Text style={[styles.datePillText, IOSType.tabular, { color: palette.text }]}>
                  {activeDateMeta.dayShort}, {activeDateMeta.monthShort} {activeDateMeta.dayNum}.
                </Text>
              </View>
            </View>
            <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
              {state.center.address} • 14 napos élő pályafoglalás
            </Text>
          </View>

          {currentUser && currentUser.role === 'player' && currentUser.reliabilityPoints < 50 ? (
            <IOSBanner
              tone="warning"
              icon="shield-half-outline"
              text={`50 pont alatti korlátozás (${currentUser.reliabilityPoints} pt): egyszerre legfeljebb 1 aktív foglalásod lehet (jelenleg: ${limitCheck.activeCount}/1).`}
            />
          ) : null}

          {toast ? <IOSBanner tone="success" icon="checkmark-circle" text={toast} /> : null}

          {/* Sport Filter Bar */}
          <View style={styles.section}>
            <IOSSectionHeader
              title="Sportág választás"
              rightLabel={`${filteredCourts.length} pálya`}
            />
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

            {/* Photo-Backed Court Carousel */}
            {filteredCourts.length === 0 ? (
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
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.hScroll}>
                {filteredCourts.map((c) => {
                  const selected = c.id === activeCourt?.id;
                  const rel = getRelatedCourtIds(c, state.courts);
                  const freeCount = freeCountsByCourt[c.id] ?? 0;
                  const accent = getSportAccent(c.sport, isDark);

                  return (
                    <AnimatedPressable
                      key={c.id}
                      onPress={() => setSelectedCourtId(c.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={[
                        styles.courtPhotoCard,
                        {
                          borderColor: selected ? accent.color : palette.glassBorder,
                          borderWidth: selected ? 2.5 : 1,
                        },
                        getCardShadow(isDark),
                      ]}>
                      <Image
                        source={SPORT_IMAGES[c.sport]}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        transition={300}
                      />
                      <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

                      {/* Card Top */}
                      <View style={styles.courtCardTop}>
                        <View
                          style={[
                            styles.courtIconGlass,
                            {
                              backgroundColor: palette.darkGlassBg,
                              borderColor: palette.darkGlassBorder,
                            },
                            getWebBlurStyle(12),
                          ]}>
                          <SportIcon sport={c.sport} size={15} color={palette.accent} />
                        </View>

                        <View
                          style={[
                            styles.availGlassPill,
                            {
                              backgroundColor:
                                freeCount > 0 ? palette.accent : palette.darkGlassBg,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.availGlassText,
                              IOSType.tabular,
                              {
                                color: freeCount > 0 ? palette.accentText : '#FFFFFF',
                              },
                            ]}>
                            {freeCount > 0 ? `${freeCount} szabad` : 'Telt'}
                          </Text>
                        </View>
                      </View>

                      {/* Card Bottom Frosted Dock */}
                      <View
                        style={[
                          styles.courtCardFooter,
                          {
                            backgroundColor: palette.darkGlassBg,
                            borderColor: palette.darkGlassBorder,
                          },
                          getWebBlurStyle(16),
                        ]}>
                        <Text style={styles.courtPhotoName} numberOfLines={1}>
                          {c.name}
                        </Text>
                        <View style={styles.courtPhotoMeta}>
                          <Text style={[styles.courtPhotoRate, IOSType.tabular]}>
                            {formatCurrency(c.hourlyRate)}/óra
                          </Text>
                          {rel.parentCourt || rel.childCourts.length > 0 ? (
                            <Text style={styles.courtPhotoDiv}>
                              • {rel.parentCourt ? 'Részpálya' : 'Osztható'}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </AnimatedPressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Cinematic Active Court Photo Hero + Quick Transition to Booking */}
          {activeCourt ? (
            <Animated.View
              style={[
                styles.heroShowcase,
                {
                  borderColor: palette.glassBorder,
                  transform: [{ translateY: heroLift }],
                },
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
                  transition={380}
                />
              </Animated.View>
              <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

              {/* Hero Top Badges */}
              <View style={styles.heroTopRow}>
                <View
                  style={[
                    styles.heroGlassPill,
                    {
                      backgroundColor: palette.darkGlassBg,
                      borderColor: palette.darkGlassBorder,
                    },
                    getWebBlurStyle(16),
                  ]}>
                  <SportIcon sport={activeCourt.sport} size={15} color={palette.accent} />
                  <Text style={styles.heroGlassText}>
                    {SPORT_META[activeCourt.sport].label} • {SPORT_TAGLINES[activeCourt.sport]}
                  </Text>
                </View>

                <View
                  style={[
                    styles.heroGlassPill,
                    {
                      backgroundColor: palette.darkGlassBg,
                      borderColor: palette.darkGlassBorder,
                    },
                    getWebBlurStyle(16),
                  ]}>
                  <View
                    style={[
                      styles.liveDot,
                      {
                        backgroundColor:
                          freeSlots.length > 0 ? palette.accent : palette.warning,
                      },
                    ]}
                  />
                  <Text style={[styles.heroGlassText, IOSType.tabular]}>
                    {freeSlots.length} szabad sáv
                  </Text>
                </View>
              </View>

              {/* Hero Bottom Frosted Glass Dock */}
              <View
                style={[
                  styles.heroDock,
                  {
                    backgroundColor: palette.darkGlassBg,
                    borderColor: palette.darkGlassBorder,
                  },
                  getWebBlurStyle(20),
                ]}>
                <View style={styles.heroDockLeft}>
                  <Text style={styles.heroCourtTitle} numberOfLines={2}>
                    {activeCourt.name}
                  </Text>
                  <Text style={[styles.heroCourtSub, IOSType.tabular]}>
                    {formatCurrency(activeCourt.hourlyRate)}/óra (~
                    {formatCurrency(activeCourt.hourlyRate / activeCourt.recommendedCapacity)}/fő{' '}
                    {activeCourt.recommendedCapacity} főnél) • Fizetés a helyszínen
                  </Text>
                </View>

                <IOSButton
                  variant="accent"
                  compact
                  icon={firstFreeSlot && limitCheck.allowed ? 'flash' : 'arrow-down'}
                  label={
                    firstFreeSlot && limitCheck.allowed
                      ? `Foglalás ${String(firstFreeSlot.hour).padStart(2, '0')}:00 →`
                      : 'Idősávok ↓'
                  }
                  onPress={handleHeroBookingCta}
                />
              </View>
            </Animated.View>
          ) : null}

          {/* 14-Day Tactile Glass Date Strip */}
          <View style={styles.section}>
            <IOSSectionHeader title="Dátum" rightLabel="14 nap" />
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

          {/* Summary Toolbar + Slots Section */}
          {activeCourt ? (
            <View
              style={styles.section}
              onLayout={(e) => setSlotsSectionY(e.nativeEvent.layout.y)}>
              <IOSGroupedCard style={styles.toolbarCard}>
                {relation?.parentCourt ? (
                  <View style={[styles.relationRow, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons name="git-branch-outline" size={15} color={palette.primaryText} />
                    <Text style={[styles.relationHint, { color: palette.primaryText }]}>
                      Osztható terem részpályája ({relation.parentCourt.name})
                    </Text>
                  </View>
                ) : null}

                {relation && relation.childCourts.length > 0 ? (
                  <View style={[styles.relationRow, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons name="git-branch-outline" size={15} color={palette.primaryText} />
                    <Text style={[styles.relationHint, { color: palette.primaryText }]}>
                      Egész csarnok (részpályák: {relation.childCourts.map((c) => c.name).join(', ')})
                    </Text>
                  </View>
                ) : null}

                <View style={styles.toolbarBottom}>
                  <View style={styles.legendRow}>
                    <LegendDot color={palette.freeDot} label="Szabad" textColor={palette.textSecondary} />
                    <LegendDot color={palette.ownDot} label="Saját" textColor={palette.textSecondary} />
                    <LegendDot color={palette.bookedDot} label="Foglalt" textColor={palette.textSecondary} />
                    <LegendDot color={palette.conflictDot} label="Ütköző" textColor={palette.textSecondary} />
                    <LegendDot color={palette.closedDot} label="Lezárva" textColor={palette.textSecondary} />
                  </View>

                  <AnimatedPressable
                    onPress={() => setOnlyFree((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: onlyFree }}
                    style={[
                      styles.onlyFreePill,
                      {
                        backgroundColor: onlyFree
                          ? palette.primary
                          : palette.glassBgSubtle,
                        borderColor: onlyFree
                          ? palette.primary
                          : palette.glassStroke,
                      },
                    ]}>
                    <Ionicons
                      name={onlyFree ? 'checkmark-circle' : 'filter-outline'}
                      size={14}
                      color={onlyFree ? palette.onPrimary : palette.textSecondary}
                    />
                    <Text
                      style={[
                        styles.onlyFreeText,
                        { color: onlyFree ? palette.onPrimary : palette.textSecondary },
                      ]}>
                      Csak szabad ({freeSlots.length})
                    </Text>
                  </AnimatedPressable>
                </View>
              </IOSGroupedCard>

              <FadeSlideIn
                triggerKey={`${activeCourt.id}-${selectedDate}-${onlyFree}`}
                duration={340}
                distance={12}
                style={styles.slotsContainer}>
                {slotGroups.length === 0 ? (
                  <IOSGroupedCard style={styles.emptyBox}>
                    <Ionicons name="calendar-clear-outline" size={28} color={palette.textMuted} />
                    <Text style={[IOSType.headline, { color: palette.text }]}>
                      Nincs szabad időpont ezen a napon
                    </Text>
                    <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                      Próbálj meg másik dátumot vagy kapcsold ki a szűrőt.
                    </Text>
                    {onlyFree ? (
                      <IOSButton
                        label="Minden idősáv mutatása"
                        compact
                        variant="tinted"
                        onPress={() => setOnlyFree(false)}
                      />
                    ) : null}
                  </IOSGroupedCard>
                ) : (
                  slotGroups.map((group) => (
                    <View key={group.key} style={styles.groupBlock}>
                      <View style={styles.groupHeader}>
                        <Ionicons name={group.icon} size={15} color={palette.primaryText} />
                        <Text style={[IOSType.sectionHeader, { color: palette.textMuted }]}>
                          {group.title}
                        </Text>
                        <Text style={[IOSType.caption, IOSType.tabular, { color: palette.textMuted }]}>
                          ({group.items.length})
                        </Text>
                      </View>

                      <View style={[styles.slotGrid, { gap: colGap }]}>
                        {group.items.map((slot) => {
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
                            <AnimatedPressable
                              key={slot.hour}
                              disabled={!isBookable}
                              onPress={() => setModalHour(slot.hour)}
                              accessibilityRole="button"
                              accessibilityLabel={`${formatHourRange(slot.hour)}, ${statusLabel}`}
                              containerStyle={{ width: cardWidth }}
                              style={[
                                styles.slotTile,
                                getGlassStyle(isDark, isBookable ? 'strong' : 'subtle'),
                                {
                                  borderColor: isBookable ? borderCol : palette.glassStroke,
                                  opacity: slot.isPast && slot.kind === 'free' ? 0.52 : 1,
                                },
                              ]}>
                              <View style={[styles.slotTileBar, { backgroundColor: dotColor }]} />

                              <View style={styles.slotTileTop}>
                                <View style={[styles.slotIconCircle, { backgroundColor: iconBg }]}>
                                  <Ionicons name={icon} size={15} color={fg} />
                                </View>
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
                              </View>

                              <Text style={[styles.slotStatus, { color: fg }]} numberOfLines={2}>
                                {statusLabel}
                              </Text>

                              {isBookable ? (
                                <View style={styles.slotBottom}>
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
                                      Foglalás →
                                    </Text>
                                  </View>
                                </View>
                              ) : null}
                            </AnimatedPressable>
                          );
                        })}
                      </View>
                    </View>
                  ))
                )}
              </FadeSlideIn>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <BookingModal
        visible={modalHour !== null}
        court={activeCourt}
        dateKey={selectedDate}
        hour={modalHour}
        onClose={() => setModalHour(null)}
        onSuccess={(msg) => setToast(msg)}
      />
    </View>
  );
}

function LegendDot({
  color,
  label,
  textColor,
}: {
  color: string;
  label: string;
  textColor: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: textColor }]}>{label}</Text>
    </View>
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
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  pageHeader: {
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
    flexWrap: 'wrap',
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  datePillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    gap: Space.sm,
  },
  hScroll: {
    gap: Space.sm,
    paddingVertical: 4,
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
  courtPhotoCard: {
    width: 238,
    height: 152,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    padding: 10,
    justifyContent: 'space-between',
  },
  courtCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  courtIconGlass: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availGlassPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  availGlassText: {
    fontSize: 11,
    fontWeight: '800',
  },
  courtCardFooter: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  courtPhotoName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  courtPhotoMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  courtPhotoRate: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 12,
    fontWeight: '600',
  },
  courtPhotoDiv: {
    color: '#C8F135',
    fontSize: 11,
    fontWeight: '700',
  },
  heroShowcase: {
    minHeight: 236,
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.md,
    justifyContent: 'space-between',
    gap: Space.lg,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Space.xs,
  },
  heroGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  heroGlassText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  heroDock: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Space.md,
  },
  heroDockLeft: {
    flex: 1,
    minWidth: 200,
    gap: 3,
  },
  heroCourtTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  heroCourtSub: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 12,
    fontWeight: '500',
  },
  dateStripCard: {
    paddingVertical: Space.sm,
  },
  dateScroll: {
    paddingHorizontal: Space.sm,
    gap: 8,
  },
  dateItem: {
    width: 58,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: 3,
  },
  dateDay: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  dateNum: {
    fontSize: 17,
    fontWeight: '800',
  },
  dateMonth: {
    fontSize: 11,
    fontWeight: '500',
  },
  availDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
  },
  toolbarCard: {
    padding: Space.md,
    gap: Space.sm,
  },
  relationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  relationHint: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  toolbarBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
  },
  onlyFreePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  onlyFreeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  slotsContainer: {
    gap: Space.md,
    marginTop: Space.xs,
  },
  groupBlock: {
    gap: Space.sm,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Space.xs,
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  slotTile: {
    borderRadius: Radius.md,
    padding: Space.md,
    paddingLeft: 14,
    gap: 8,
    overflow: 'hidden',
    minHeight: 96,
    justifyContent: 'space-between',
  },
  slotTileBar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 4,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  slotTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  slotIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTime: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  slotStatus: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  slotBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.xs,
    marginTop: 2,
  },
  slotPrice: {
    fontSize: 14,
    fontWeight: '800',
  },
  bookChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  bookChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  emptyBox: {
    padding: Space.xl,
    alignItems: 'center',
    gap: 8,
  },
});
