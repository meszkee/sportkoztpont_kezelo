import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingModal } from '@/components/BookingModal';
import {
  IOSBanner,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import { getCardShadow, IOSType, Radius, Space, SPORT_META } from '@/constants/designSystem';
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

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.container}>
          {/* Large Title Header */}
          <View style={styles.pageHeader}>
            <Text style={[IOSType.largeTitle, { color: palette.text }]}>Időpontok</Text>
            <Text style={[IOSType.subhead, IOSType.tabular, { color: palette.textMuted }]}>
              {activeDateMeta.dayShort}, {activeDateMeta.monthShort} {activeDateMeta.dayNum}. • 14 napos naptár
            </Text>
          </View>

          {/* 50-point limit banner when active */}
          {currentUser && currentUser.role === 'player' && currentUser.reliabilityPoints < 50 ? (
            <IOSBanner
              tone="warning"
              icon="shield-half-outline"
              text={`50 pont alatti korlátozás (${currentUser.reliabilityPoints} pt): egyszerre legfeljebb 1 aktív foglalásod lehet (jelenleg: ${limitCheck.activeCount}/1).`}
            />
          ) : null}

          {toast ? <IOSBanner tone="success" icon="checkmark-circle" text={toast} /> : null}

          {/* Sport filters */}
          <View style={styles.section}>
            <IOSSectionHeader title="Sportág és pálya" rightLabel={`${filteredCourts.length} pálya`} />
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
                        backgroundColor: active ? palette.primary : palette.surface,
                        opacity: pressed ? 0.78 : 1,
                      },
                      !active && getCardShadow(isDark),
                    ]}>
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

            {/* Court selector cards */}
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
                      style={({ pressed }) => [
                        styles.courtCard,
                        {
                          backgroundColor: palette.surface,
                          borderColor: selected ? palette.primary : 'transparent',
                          borderWidth: 2,
                          opacity: pressed ? 0.85 : 1,
                        },
                        getCardShadow(isDark),
                      ]}>
                      <View style={styles.courtCardTop}>
                        <View
                          style={[
                            styles.courtIconWrap,
                            {
                              backgroundColor: selected
                                ? palette.primarySoft
                                : palette.surfaceSubtle,
                            },
                          ]}>
                          <SportIcon
                            sport={c.sport}
                            size={18}
                            color={selected ? palette.primary : palette.textSecondary}
                          />
                        </View>
                        <View style={styles.courtRateRow}>
                          <Text
                            style={[
                              styles.courtRate,
                              IOSType.tabular,
                              { color: selected ? palette.primaryText : palette.text },
                            ]}>
                            {formatCurrency(c.hourlyRate)}/óra
                          </Text>
                          {selected ? (
                            <Ionicons name="checkmark-circle" size={18} color={palette.primary} />
                          ) : null}
                        </View>
                      </View>

                      <Text style={[styles.courtName, { color: palette.text }]} numberOfLines={2}>
                        {c.name}
                      </Text>

                      <View style={styles.courtMetaRow}>
                        <Text style={[styles.courtMeta, IOSType.tabular, { color: palette.textMuted }]}>
                          {String(c.openHour).padStart(2, '0')}:00–
                          {String(c.closeHour).padStart(2, '0')}:00
                        </Text>
                        {rel.parentCourt || rel.childCourts.length > 0 ? (
                          <View style={[styles.divBadge, { backgroundColor: palette.primarySoft }]}>
                            <Text style={[styles.divBadgeText, { color: palette.primaryText }]}>
                              {rel.parentCourt ? 'Részpálya' : 'Osztható'}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* 14-day Date strip */}
          <View style={styles.section}>
            <IOSSectionHeader title="Dátum" />
            <IOSGroupedCard style={styles.dateStripCard}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dateScroll}>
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
                        styles.dateItem,
                        { opacity: pressed ? 0.72 : 1 },
                      ]}>
                      <Text
                        style={[
                          styles.dateDay,
                          { color: active ? palette.primaryText : palette.textMuted },
                        ]}>
                        {d.dayShort}
                      </Text>
                      <View
                        style={[
                          styles.dateCircle,
                          {
                            backgroundColor: active ? palette.primary : 'transparent',
                          },
                        ]}>
                        <Text
                          style={[
                            styles.dateNum,
                            IOSType.tabular,
                            { color: active ? palette.onPrimary : palette.text },
                          ]}>
                          {d.dayNum}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.dateMonth,
                          { color: active ? palette.primaryText : palette.textMuted },
                        ]}>
                        {d.monthShort}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </IOSGroupedCard>
          </View>

          {/* Selected court summary + Hourly slots */}
          {activeCourt ? (
            <View style={styles.section}>
              <IOSGroupedCard style={styles.summaryCard}>
                <View style={styles.summaryTop}>
                  <View style={styles.summaryTitleWrap}>
                    <Text style={[IOSType.title3, { color: palette.text }]}>
                      {activeCourt.name}
                    </Text>
                    <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
                      {SPORT_META[activeCourt.sport].label} • {formatCurrency(activeCourt.hourlyRate)}/óra (~
                      {formatCurrency(activeCourt.hourlyRate / activeCourt.recommendedCapacity)}/fő{' '}
                      {activeCourt.recommendedCapacity} főnél)
                    </Text>
                  </View>
                  <View style={[styles.cashPill, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons name="cash-outline" size={14} color={palette.primaryText} />
                    <Text style={[styles.cashPillText, { color: palette.primaryText }]}>
                      Fizetés a helyszínen
                    </Text>
                  </View>
                </View>

                {relation?.parentCourt ? (
                  <View style={[styles.relationRow, { backgroundColor: palette.surfaceSubtle }]}>
                    <Ionicons name="git-branch-outline" size={15} color={palette.primaryText} />
                    <Text style={[styles.relationHint, { color: palette.textSecondary }]}>
                      Osztható terem részpályája ({relation.parentCourt.name})
                    </Text>
                  </View>
                ) : null}

                {relation && relation.childCourts.length > 0 ? (
                  <View style={[styles.relationRow, { backgroundColor: palette.surfaceSubtle }]}>
                    <Ionicons name="git-branch-outline" size={15} color={palette.primaryText} />
                    <Text style={[styles.relationHint, { color: palette.textSecondary }]}>
                      Egész csarnok (részpályák: {relation.childCourts.map((c) => c.name).join(', ')})
                    </Text>
                  </View>
                ) : null}

                {/* Compact dot legend */}
                <View style={styles.legendRow}>
                  <LegendDot color={palette.freeDot} label="Szabad" textColor={palette.textSecondary} />
                  <LegendDot color={palette.ownDot} label="Saját" textColor={palette.textSecondary} />
                  <LegendDot color={palette.bookedDot} label="Foglalt" textColor={palette.textSecondary} />
                  <LegendDot color={palette.conflictDot} label="Ütköző" textColor={palette.textSecondary} />
                  <LegendDot color={palette.closedDot} label="Lezárva" textColor={palette.textSecondary} />
                </View>
              </IOSGroupedCard>

              <View style={styles.slotsHeaderWrap}>
                <IOSSectionHeader
                  title="Órás idősávok"
                  rightLabel={`${slots.filter((s) => s.kind === 'free' && !s.isPast).length} szabad`}
                />
                <IOSGroupedCard>
                  {slots.map((slot, index) => {
                    const isBookable = slot.kind === 'free' && !slot.isPast;

                    let dotColor: string = palette.freeDot;
                    let iconBg: string = palette.freeBg;
                    let fg: string = palette.freeText;
                    let statusLabel = 'Szabad';
                    let icon: keyof typeof Ionicons.glyphMap = 'checkmark-circle';

                    if (slot.kind === 'own_booking') {
                      dotColor = palette.ownDot;
                      iconBg = palette.ownBg;
                      fg = palette.ownText;
                      statusLabel = 'Saját foglalás';
                      icon = 'person-circle';
                    } else if (slot.kind === 'booked') {
                      dotColor = palette.bookedDot;
                      iconBg = palette.bookedBg;
                      fg = palette.bookedText;
                      statusLabel = 'Foglalt';
                      icon = 'close-circle';
                    } else if (slot.kind === 'conflict_parent') {
                      dotColor = palette.conflictDot;
                      iconBg = palette.conflictBg;
                      fg = palette.conflictText;
                      statusLabel = `Egész terem foglalt (${slot.conflictCourtName ?? 'Főterem'})`;
                      icon = 'git-branch';
                    } else if (slot.kind === 'conflict_child') {
                      dotColor = palette.conflictDot;
                      iconBg = palette.conflictBg;
                      fg = palette.conflictText;
                      statusLabel = `Részpálya foglalt (${slot.conflictCourtName ?? 'Részpálya'})`;
                      icon = 'git-branch';
                    } else if (slot.kind === 'closed') {
                      dotColor = palette.closedDot;
                      iconBg = palette.closedBg;
                      fg = palette.closedText;
                      statusLabel = `Lezárva: ${slot.closure?.reason ?? 'Karbantartás'}`;
                      icon = 'lock-closed';
                    } else if (slot.isPast) {
                      dotColor = palette.surfaceMuted;
                      iconBg = palette.surfaceSubtle;
                      fg = palette.textMuted;
                      statusLabel = 'Elmúlt időpont';
                      icon = 'time-outline';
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
                                  ? 0.55
                                  : pressed && isBookable
                                    ? 0.7
                                    : 1,
                            },
                          ]}>
                          <View style={[styles.slotBar, { backgroundColor: dotColor }]} />
                          <View style={[styles.slotIconCircle, { backgroundColor: iconBg }]}>
                            <Ionicons name={icon} size={16} color={fg} />
                          </View>

                          <View style={styles.slotCenter}>
                            <Text
                              style={[
                                styles.slotTime,
                                IOSType.tabular,
                                {
                                  color: slot.isPast && slot.kind === 'free' ? palette.textMuted : palette.text,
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
                              <Text style={[styles.slotPrice, IOSType.tabular, { color: palette.text }]}>
                                {formatCurrency(activeCourt.hourlyRate)}
                              </Text>
                              <View style={[styles.bookChip, { backgroundColor: palette.primarySoft }]}>
                                <Text style={[styles.bookChipText, { color: palette.primaryText }]}>
                                  Foglalás
                                </Text>
                              </View>
                              <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                            </View>
                          ) : null}
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </IOSGroupedCard>
              </View>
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
    gap: 2,
  },
  section: {
    gap: Space.sm,
  },
  hScroll: {
    gap: Space.sm,
    paddingVertical: 4,
  },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: Space.md,
    borderRadius: Radius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  courtCard: {
    width: 224,
    padding: Space.md,
    borderRadius: Radius.lg,
    gap: 8,
  },
  courtCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.xs,
  },
  courtIconWrap: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courtRateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  courtRate: {
    fontSize: 13,
    fontWeight: '700',
  },
  courtName: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  courtMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.xs,
  },
  courtMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  divBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  divBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateStripCard: {
    paddingVertical: Space.sm,
  },
  dateScroll: {
    paddingHorizontal: Space.sm,
    gap: 4,
  },
  dateItem: {
    width: 56,
    paddingVertical: 4,
    alignItems: 'center',
    gap: 4,
  },
  dateDay: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  dateCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateNum: {
    fontSize: 16,
    fontWeight: '700',
  },
  dateMonth: {
    fontSize: 11,
    fontWeight: '500',
  },
  summaryCard: {
    padding: Space.lg,
    gap: Space.sm,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  summaryTitleWrap: {
    flex: 1,
    minWidth: 200,
    gap: 2,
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
    fontWeight: '500',
    flex: 1,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.md,
    paddingTop: 4,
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
  slotsHeaderWrap: {
    marginTop: Space.xs,
  },
  slotRow: {
    minHeight: 62,
    paddingHorizontal: Space.lg,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  slotBar: {
    width: 4,
    height: 34,
    borderRadius: 2,
  },
  slotIconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotCenter: {
    flex: 1,
    gap: 2,
  },
  slotTime: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  slotStatus: {
    fontSize: 12,
    fontWeight: '600',
  },
  slotRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  slotPrice: {
    fontSize: 14,
    fontWeight: '600',
  },
  bookChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  bookChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyBox: {
    padding: Space.xl,
    alignItems: 'center',
    gap: 4,
  },
});
