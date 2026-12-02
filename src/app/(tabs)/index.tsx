import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingModal } from '@/components/BookingModal';
import {
  GlassChip,
  HeroCard,
  IOSBanner,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
  SplitTitle,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  FLOATING_TAB_BAR_SPACE,
  getCardShadow,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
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

const SPORT_FILTERS: Array<{ id: 'all' | SportType; label: string }> = [
  { id: 'all', label: 'Összes' },
  { id: 'foci', label: 'Foci' },
  { id: 'kosarlabda', label: 'Kosárlabda' },
  { id: 'kezilabda', label: 'Kézilabda' },
  { id: 'vizilabda', label: 'Vízilabda' },
  { id: 'egyeb', label: 'Egyéb' },
];

const pad2 = (n: number) => String(n).padStart(2, '0');

export default function CalendarBookingScreen() {
  const { palette, isDark } = useAppPalette();
  const { state, currentUser } = useAppStore();

  const dates = useMemo(() => getUpcomingDates(14), []);
  const [selectedDate, setSelectedDate] = useState(dates[0].dateKey);
  const [sportFilter, setSportFilter] = useState<'all' | SportType>('all');
  const [selectedCourtId, setSelectedCourtId] = useState<string>(state.courts[0]?.id ?? '');
  const [modalHour, setModalHour] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  const limitCheck = currentUser
    ? checkUserBookingLimit(currentUser, state.bookings)
    : { allowed: true, activeCount: 0 };

  const relation = activeCourt ? getRelatedCourtIds(activeCourt, state.courts) : null;
  const freeSlots = slots.filter((s) => s.kind === 'free' && !s.isPast);
  const firstFree = freeSlots[0] ?? null;

  const goToNextCourt = () => {
    if (!activeCourt || filteredCourts.length < 2) return;
    const idx = filteredCourts.findIndex((c) => c.id === activeCourt.id);
    setSelectedCourtId(filteredCourts[(idx + 1) % filteredCourts.length].id);
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.container}>
          {/* Editorial headline */}
          <View style={styles.pageHeader}>
            <SplitTitle
              size={32}
              parts={['Foglald le a ', { bold: 'következő' }, ' meccsed.']}
            />
            <Text style={[IOSType.subhead, IOSType.tabular, { color: palette.textMuted }]}>
              {activeDateMeta.dayShort}, {activeDateMeta.monthShort} {activeDateMeta.dayNum}. •
              14 napos naptár • Fizetés a helyszínen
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

          {/* Day strip */}
          <View style={styles.section}>
            <IOSSectionHeader title="Foglalási naptár" rightLabel="14 nap" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dayScroll}>
              {dates.map((d) => {
                const active = d.dateKey === selectedDate;
                return (
                  <Pressable
                    key={d.dateKey}
                    onPress={() => setSelectedDate(d.dateKey)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${d.dayShort} ${d.monthShort} ${d.dayNum}`}
                    style={({ pressed }) => [
                      styles.dayCapsule,
                      {
                        backgroundColor: active ? palette.accent : palette.surfaceElevated,
                        opacity: pressed ? 0.75 : 1,
                      },
                      !active && getCardShadow(isDark),
                    ]}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.dayLabel,
                        { color: active ? palette.onAccent : palette.textSecondary },
                      ]}>
                      {d.dayShort}
                    </Text>
                    <View
                      style={[
                        styles.dayCircle,
                        active
                          ? { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.75)' }
                          : { backgroundColor: palette.canvas, borderColor: 'transparent' },
                      ]}>
                      <Text
                        style={[
                          styles.dayNum,
                          IOSType.tabular,
                          { color: active ? palette.onAccent : palette.text },
                        ]}>
                        {d.dayNum}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Sport filter pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hScroll}>
            {SPORT_FILTERS.map((f) => {
              const active = sportFilter === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setSportFilter(f.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.filterChip,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceElevated,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}>
                  {f.id !== 'all' ? (
                    <SportIcon
                      sport={f.id}
                      size={15}
                      color={active ? palette.onPrimary : palette.textSecondary}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? palette.onPrimary : palette.textSecondary },
                    ]}>
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Featured: selected court */}
          {activeCourt ? (
            <HeroCard
              style={styles.featured}
              watermark={<SportIcon sport={activeCourt.sport} size={210} color="#FFFFFF" />}>
              <View style={styles.featuredTop}>
                <Text style={[styles.featuredOverline, { color: palette.onHeroMuted }]}>
                  Kiválasztott pálya
                </Text>
                <GlassChip tone="hero" uppercase label={SPORT_META[activeCourt.sport].label} />
              </View>

              <Text style={[styles.featuredTitle, { color: palette.onHero }]} numberOfLines={2}>
                {activeCourt.name}
              </Text>

              <View style={styles.chipRow}>
                <GlassChip
                  tone="hero"
                  icon="time-outline"
                  label={`${pad2(activeCourt.openHour)}:00–${pad2(activeCourt.closeHour)}:00`}
                />
                <GlassChip
                  tone="hero"
                  icon="cash-outline"
                  label={`${formatCurrency(activeCourt.hourlyRate)}/óra`}
                />
                <GlassChip
                  tone="hero"
                  icon="people-outline"
                  label={`~${formatCurrency(activeCourt.hourlyRate / activeCourt.recommendedCapacity)}/fő`}
                />
              </View>

              {relation?.parentCourt || (relation && relation.childCourts.length > 0) ? (
                <Text style={[styles.featuredHint, { color: palette.onHeroMuted }]} numberOfLines={2}>
                  {relation.parentCourt
                    ? `Osztható terem részpályája (${relation.parentCourt.name})`
                    : `Egész csarnok • részpályák: ${relation.childCourts.map((c) => c.name).join(', ')}`}
                </Text>
              ) : null}

              <View style={styles.featuredActions}>
                <Pressable
                  disabled={!firstFree}
                  onPress={() => firstFree && setModalHour(firstFree.hour)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    firstFree
                      ? `Első szabad időpont foglalása: ${formatHourRange(firstFree.hour)}`
                      : 'Nincs szabad időpont'
                  }
                  style={({ pressed }) => [
                    styles.knobPill,
                    {
                      backgroundColor: palette.onHero,
                      opacity: !firstFree ? 0.6 : pressed ? 0.85 : 1,
                    },
                  ]}>
                  <View style={[styles.knob, { backgroundColor: palette.heroTo }]}>
                    <Ionicons name="arrow-forward" size={18} color={palette.onHero} />
                  </View>
                  <Text style={[styles.knobLabel, IOSType.tabular, { color: palette.heroTo }]} numberOfLines={1}>
                    {firstFree ? `Foglalás ${pad2(firstFree.hour)}:00-ra` : 'Nincs szabad sáv'}
                  </Text>
                </Pressable>

                {filteredCourts.length > 1 ? (
                  <Pressable
                    onPress={goToNextCourt}
                    accessibilityRole="button"
                    accessibilityLabel="Következő pálya"
                    style={({ pressed }) => [
                      styles.nextPill,
                      {
                        backgroundColor: palette.heroChip,
                        borderColor: palette.heroChipBorder,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}>
                    <Ionicons name="chevron-forward" size={20} color={palette.onHero} />
                  </Pressable>
                ) : null}
              </View>
            </HeroCard>
          ) : null}

          {/* Court tiles */}
          <View style={styles.section}>
            <IOSSectionHeader title="Pályák" rightLabel={`${filteredCourts.length} pálya`} />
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
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setSelectedCourtId(c.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={c.name}
                      style={({ pressed }) => [
                        styles.tileOuter,
                        {
                          borderColor: selected ? palette.accent : 'transparent',
                          opacity: pressed ? 0.85 : 1,
                        },
                      ]}>
                      <HeroCard
                        style={styles.tile}
                        watermark={<SportIcon sport={c.sport} size={120} color="#FFFFFF" />}>
                        <View style={styles.tileChips}>
                          <GlassChip
                            tone="hero"
                            icon="cash-outline"
                            label={formatCurrency(c.hourlyRate)}
                          />
                          {rel.parentCourt || rel.childCourts.length > 0 ? (
                            <GlassChip tone="hero" label={rel.parentCourt ? 'Részpálya' : 'Osztható'} />
                          ) : null}
                        </View>
                        <View style={styles.tileBottom}>
                          <Text style={[styles.tileName, { color: palette.onHero }]} numberOfLines={2}>
                            {c.name}
                          </Text>
                          {selected ? (
                            <Ionicons name="checkmark-circle" size={20} color={palette.onHero} />
                          ) : null}
                        </View>
                      </HeroCard>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Hourly slots */}
          {activeCourt ? (
            <View style={styles.section}>
              <IOSSectionHeader title="Órás idősávok" rightLabel={`${freeSlots.length} szabad`} />

              <View style={styles.legendRow}>
                <LegendDot color={palette.freeDot} label="Szabad" textColor={palette.textSecondary} />
                <LegendDot color={palette.ownDot} label="Saját" textColor={palette.textSecondary} />
                <LegendDot color={palette.bookedDot} label="Foglalt" textColor={palette.textSecondary} />
                <LegendDot color={palette.conflictDot} label="Ütköző" textColor={palette.textSecondary} />
                <LegendDot color={palette.closedDot} label="Lezárva" textColor={palette.textSecondary} />
              </View>

              <IOSGroupedCard>
                {slots.map((slot, index) => {
                  const isBookable = slot.kind === 'free' && !slot.isPast;

                  let dotColor: string = palette.freeDot;
                  let fg: string = palette.freeText;
                  let statusLabel = 'Szabad';

                  if (slot.kind === 'own_booking') {
                    dotColor = palette.ownDot;
                    fg = palette.ownText;
                    statusLabel = 'Saját foglalás';
                  } else if (slot.kind === 'booked') {
                    dotColor = palette.bookedDot;
                    fg = palette.bookedText;
                    statusLabel = 'Foglalt';
                  } else if (slot.kind === 'conflict_parent') {
                    dotColor = palette.conflictDot;
                    fg = palette.conflictText;
                    statusLabel = `Egész terem foglalt (${slot.conflictCourtName ?? 'Főterem'})`;
                  } else if (slot.kind === 'conflict_child') {
                    dotColor = palette.conflictDot;
                    fg = palette.conflictText;
                    statusLabel = `Részpálya foglalt (${slot.conflictCourtName ?? 'Részpálya'})`;
                  } else if (slot.kind === 'closed') {
                    dotColor = palette.closedDot;
                    fg = palette.closedText;
                    statusLabel = `Lezárva: ${slot.closure?.reason ?? 'Karbantartás'}`;
                  } else if (slot.isPast) {
                    dotColor = palette.surfaceMuted;
                    fg = palette.textMuted;
                    statusLabel = 'Elmúlt időpont';
                  }

                  return (
                    <React.Fragment key={slot.hour}>
                      {index > 0 ? <IOSSeparator inset={Space.lg} /> : null}
                      <Pressable
                        disabled={!isBookable}
                        onPress={() => setModalHour(slot.hour)}
                        accessibilityRole="button"
                        accessibilityLabel={`${formatHourRange(slot.hour)}, ${statusLabel}`}
                        style={({ pressed }) => [
                          styles.slotRow,
                          {
                            opacity:
                              slot.isPast && slot.kind === 'free'
                                ? 0.5
                                : pressed && isBookable
                                  ? 0.7
                                  : 1,
                          },
                        ]}>
                        <View style={styles.slotTimeCol}>
                          <Text style={[styles.slotHour, IOSType.tabular, { color: palette.text }]}>
                            {pad2(slot.hour)}:00
                          </Text>
                          <Text style={[styles.slotHourEnd, IOSType.tabular, { color: palette.textMuted }]}>
                            –{pad2(slot.hour + 1)}:00
                          </Text>
                        </View>

                        <View style={styles.slotCenter}>
                          <View style={styles.slotStatusRow}>
                            <View style={[styles.slotDot, { backgroundColor: dotColor }]} />
                            <Text style={[styles.slotStatus, { color: fg }]} numberOfLines={1}>
                              {statusLabel}
                            </Text>
                          </View>
                          {isBookable ? (
                            <Text style={[styles.slotPrice, IOSType.tabular, { color: palette.textMuted }]}>
                              {formatCurrency(activeCourt.hourlyRate)}
                            </Text>
                          ) : null}
                        </View>

                        {isBookable ? (
                          <View style={[styles.bookPill, { backgroundColor: palette.primary }]}>
                            <Text style={[styles.bookPillText, { color: palette.onPrimary }]}>
                              Foglalás
                            </Text>
                            <Ionicons name="arrow-forward" size={14} color={palette.onPrimary} />
                          </View>
                        ) : null}
                      </Pressable>
                    </React.Fragment>
                  );
                })}
              </IOSGroupedCard>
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
    paddingHorizontal: Space.lg,
    paddingTop: Space.sm,
    paddingBottom: FLOATING_TAB_BAR_SPACE,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.xl,
  },
  pageHeader: {
    gap: Space.sm,
  },
  section: {
    gap: Space.md,
  },
  hScroll: {
    gap: Space.sm,
    paddingVertical: 4,
  },
  dayScroll: {
    gap: Space.sm,
    paddingVertical: 4,
  },
  dayCapsule: {
    width: 58,
    paddingTop: 12,
    paddingBottom: 6,
    borderRadius: 29,
    alignItems: 'center',
    gap: 8,
  },
  dayLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  dayCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: 15,
    fontWeight: '500',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: Space.lg,
    borderRadius: Radius.full,
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: '500',
  },
  featured: {
    padding: Space.xl,
    gap: Space.md,
  },
  featuredTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  featuredOverline: {
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  featuredTitle: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '500',
    letterSpacing: -0.8,
    marginTop: Space.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  featuredHint: {
    fontSize: 13,
    lineHeight: 18,
  },
  featuredActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    marginTop: Space.sm,
  },
  knobPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    height: 56,
    padding: 6,
    paddingRight: Space.lg,
    borderRadius: Radius.full,
  },
  knob: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobLabel: {
    fontSize: 15,
    fontWeight: '500',
    flexShrink: 1,
  },
  nextPill: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileOuter: {
    borderRadius: Radius.lg + 3,
    borderWidth: 2,
    padding: 1,
  },
  tile: {
    width: 196,
    height: 150,
    padding: Space.md,
    borderRadius: Radius.lg,
    justifyContent: 'space-between',
  },
  tileChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tileBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Space.xs,
  },
  tileName: {
    flex: 1,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: -0.3,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.md,
    paddingHorizontal: 2,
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
    fontWeight: '500',
  },
  slotRow: {
    minHeight: 66,
    paddingHorizontal: Space.lg,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  slotTimeCol: {
    width: 64,
  },
  slotHour: {
    fontSize: 19,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  slotHourEnd: {
    fontSize: 12,
    fontWeight: '400',
  },
  slotCenter: {
    flex: 1,
    gap: 3,
  },
  slotStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slotDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  slotStatus: {
    fontSize: 14,
    fontWeight: '500',
    flexShrink: 1,
  },
  slotPrice: {
    fontSize: 12,
  },
  bookPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: Radius.full,
  },
  bookPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyBox: {
    padding: Space.xl,
    alignItems: 'center',
    gap: 4,
  },
});
