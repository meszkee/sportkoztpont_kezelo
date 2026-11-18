import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookingModal } from '@/components/BookingModal';
import { SportIcon } from '@/components/SportIcon';
import { Radius, Space, SPORT_META } from '@/constants/designSystem';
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
  const { palette } = useAppPalette();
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

  const activeCourt = filteredCourts.find((c) => c.id === selectedCourtId) ?? filteredCourts[0] ?? null;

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
          {/* 50-point limit banner when active */}
          {currentUser && currentUser.role === 'player' && currentUser.reliabilityPoints < 50 && (
            <View
              style={[
                styles.limitBanner,
                { backgroundColor: palette.warningSoft, borderColor: palette.closedBorder },
              ]}>
              <Ionicons name="shield-half-outline" size={20} color={palette.warning} />
              <Text style={[styles.limitText, { color: palette.closedText }]}>
                50 pont alatti korlátozás ({currentUser.reliabilityPoints} pt): egyszerre legfeljebb
                1 aktív foglalásod lehet (jelenleg: {limitCheck.activeCount}/1).
              </Text>
            </View>
          )}

          {toast && (
            <View style={[styles.toastBanner, { backgroundColor: palette.successSoft }]}>
              <Ionicons name="checkmark-circle" size={20} color={palette.success} />
              <Text style={[styles.toastText, { color: palette.freeText }]}>{toast}</Text>
            </View>
          )}

          {/* Sport filters */}
          <View style={styles.section}>
            <Text style={[styles.sectionHeading, { color: palette.text }]}>Sportág és pálya</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
              {SPORT_FILTERS.map((f) => {
                const active = sportFilter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setSportFilter(f.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? palette.primary : palette.surface,
                        borderColor: active ? palette.primary : palette.border,
                      },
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
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  Nincs ilyen sportágú pálya
                </Text>
                <Text style={[styles.emptySub, { color: palette.textMuted }]}>
                  Válassz másik sportágat a szűrőben.
                </Text>
              </View>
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
                      style={[
                        styles.courtCard,
                        {
                          backgroundColor: selected ? palette.primarySoft : palette.surface,
                          borderColor: selected ? palette.primary : palette.border,
                        },
                      ]}>
                      <View style={styles.courtCardTop}>
                        <SportIcon
                          sport={c.sport}
                          size={18}
                          color={selected ? palette.primaryText : palette.textSecondary}
                        />
                        <Text
                          style={[
                            styles.courtRate,
                            { color: selected ? palette.primaryText : palette.text },
                          ]}>
                          {formatCurrency(c.hourlyRate)}/óra
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.courtName,
                          { color: selected ? palette.primaryText : palette.text },
                        ]}
                        numberOfLines={2}>
                        {c.name}
                      </Text>
                      <Text style={[styles.courtMeta, { color: palette.textMuted }]}>
                        {String(c.openHour).padStart(2, '0')}:00–{String(c.closeHour).padStart(2, '0')}:00
                        {rel.parentCourt
                          ? ' • Részpálya'
                          : rel.childCourts.length > 0
                            ? ' • Osztható terem'
                            : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Date strip */}
          <View style={styles.section}>
            <Text style={[styles.sectionHeading, { color: palette.text }]}>Dátum</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
              {dates.map((d) => {
                const active = d.dateKey === selectedDate;
                return (
                  <Pressable
                    key={d.dateKey}
                    onPress={() => setSelectedDate(d.dateKey)}
                    style={[
                      styles.datePill,
                      {
                        backgroundColor: active ? palette.primary : palette.surface,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.dateDay,
                        { color: active ? palette.onPrimary : palette.textMuted },
                      ]}>
                      {d.dayShort}
                    </Text>
                    <Text
                      style={[
                        styles.dateNum,
                        { color: active ? palette.onPrimary : palette.text },
                      ]}>
                      {d.dayNum}
                    </Text>
                    <Text
                      style={[
                        styles.dateMonth,
                        { color: active ? palette.onPrimary : palette.textMuted },
                      ]}>
                      {d.monthShort}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Selected court summary + Legend */}
          {activeCourt && (
            <View style={styles.section}>
              <View style={styles.slotsHeader}>
                <View style={styles.slotsTitleWrap}>
                  <Text style={[styles.sectionHeading, { color: palette.text }]}>
                    {activeCourt.name}
                  </Text>
                  <Text style={[styles.slotsSub, { color: palette.textMuted }]}>
                    {SPORT_META[activeCourt.sport].label} • {formatCurrency(activeCourt.hourlyRate)}/óra (~
                    {formatCurrency(activeCourt.hourlyRate / activeCourt.recommendedCapacity)}/fő{' '}
                    {activeCourt.recommendedCapacity} főnél) • Fizetés a helyszínen
                  </Text>
                  {relation?.parentCourt && (
                    <Text style={[styles.relationHint, { color: palette.primaryText }]}>
                      Osztható terem részpályája ({relation.parentCourt.name})
                    </Text>
                  )}
                  {relation && relation.childCourts.length > 0 && (
                    <Text style={[styles.relationHint, { color: palette.primaryText }]}>
                      Egész csarnok (részpályák: {relation.childCourts.map((c) => c.name).join(', ')})
                    </Text>
                  )}
                </View>
              </View>

              {/* Color + Icon Legend */}
              <View style={styles.legendRow}>
                <View style={[styles.legendItem, { backgroundColor: palette.freeBg, borderColor: palette.freeBorder }]}>
                  <Ionicons name="checkmark-circle-outline" size={14} color={palette.freeText} />
                  <Text style={[styles.legendText, { color: palette.freeText }]}>Szabad</Text>
                </View>
                <View style={[styles.legendItem, { backgroundColor: palette.ownBg, borderColor: palette.ownBorder }]}>
                  <Ionicons name="person-circle-outline" size={14} color={palette.ownText} />
                  <Text style={[styles.legendText, { color: palette.ownText }]}>Saját</Text>
                </View>
                <View style={[styles.legendItem, { backgroundColor: palette.bookedBg, borderColor: palette.bookedBorder }]}>
                  <Ionicons name="time-outline" size={14} color={palette.bookedText} />
                  <Text style={[styles.legendText, { color: palette.bookedText }]}>Foglalt</Text>
                </View>
                <View style={[styles.legendItem, { backgroundColor: palette.closedBg, borderColor: palette.closedBorder }]}>
                  <Ionicons name="lock-closed-outline" size={14} color={palette.closedText} />
                  <Text style={[styles.legendText, { color: palette.closedText }]}>Lezárva</Text>
                </View>
              </View>

              {/* Hourly slots */}
              <View style={styles.slotGrid}>
                {slots.map((slot) => {
                  const disabled = slot.kind !== 'free' || slot.isPast;

                  let bg: string = palette.freeBg;
                  let border: string = palette.freeBorder;
                  let fg: string = palette.freeText;
                  let statusLabel = 'Szabad • Foglalás';
                  let icon: keyof typeof Ionicons.glyphMap = 'add-circle-outline';

                  if (slot.kind === 'own_booking') {
                    bg = palette.ownBg;
                    border = palette.ownBorder;
                    fg = palette.ownText;
                    statusLabel = 'Saját foglalás';
                    icon = 'checkmark-done-circle';
                  } else if (slot.kind === 'booked') {
                    bg = palette.bookedBg;
                    border = palette.bookedBorder;
                    fg = palette.bookedText;
                    statusLabel = 'Foglalt';
                    icon = 'close-circle-outline';
                  } else if (slot.kind === 'conflict_parent') {
                    bg = palette.conflictBg;
                    border = palette.conflictBorder;
                    fg = palette.conflictText;
                    statusLabel = `Egész terem foglalt (${slot.conflictCourtName ?? 'Főterem'})`;
                    icon = 'git-branch-outline';
                  } else if (slot.kind === 'conflict_child') {
                    bg = palette.conflictBg;
                    border = palette.conflictBorder;
                    fg = palette.conflictText;
                    statusLabel = `Részpálya foglalt (${slot.conflictCourtName ?? 'Részpálya'})`;
                    icon = 'git-branch-outline';
                  } else if (slot.kind === 'closed') {
                    bg = palette.closedBg;
                    border = palette.closedBorder;
                    fg = palette.closedText;
                    statusLabel = `Lezárva: ${slot.closure?.reason ?? 'Karbantartás'}`;
                    icon = 'lock-closed-outline';
                  } else if (slot.isPast) {
                    bg = palette.surfaceSubtle;
                    border = palette.border;
                    fg = palette.textMuted;
                    statusLabel = 'Elmúlt időpont';
                    icon = 'time-outline';
                  }

                  return (
                    <Pressable
                      key={slot.hour}
                      disabled={disabled}
                      onPress={() => setModalHour(slot.hour)}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatHourRange(slot.hour)}, ${statusLabel}`}
                      style={({ pressed }) => [
                        styles.slotRow,
                        {
                          backgroundColor: bg,
                          borderColor: border,
                          opacity: slot.isPast && slot.kind === 'free' ? 0.65 : pressed ? 0.8 : 1,
                        },
                      ]}>
                      <View style={styles.slotLeft}>
                        <Text style={[styles.slotTime, { color: fg }]}>
                          {formatHourRange(slot.hour)}
                        </Text>
                        <Text style={[styles.slotStatus, { color: fg }]} numberOfLines={1}>
                          {statusLabel}
                        </Text>
                      </View>
                      <View style={styles.slotRight}>
                        {slot.kind === 'free' && !slot.isPast && (
                          <Text style={[styles.slotPrice, { color: fg }]}>
                            {formatCurrency(activeCourt.hourlyRate)}
                          </Text>
                        )}
                        <Ionicons name={icon} size={20} color={fg} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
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
    gap: Space.lg,
  },
  limitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  limitText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
  },
  toastText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    gap: Space.sm,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  hScroll: {
    gap: Space.sm,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: Space.md,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  courtCard: {
    width: 210,
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    gap: 6,
  },
  courtCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  courtRate: {
    fontSize: 13,
    fontWeight: '700',
  },
  courtName: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  courtMeta: {
    fontSize: 12,
  },
  datePill: {
    width: 64,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  dateDay: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateNum: {
    fontSize: 18,
    fontWeight: '800',
  },
  dateMonth: {
    fontSize: 11,
    fontWeight: '500',
  },
  slotsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  slotsTitleWrap: {
    gap: 3,
    flex: 1,
  },
  slotsSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  relationHint: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.xs,
    marginVertical: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '700',
  },
  slotGrid: {
    gap: Space.sm,
  },
  slotRow: {
    minHeight: 58,
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
  },
  slotLeft: {
    flex: 1,
    gap: 2,
  },
  slotTime: {
    fontSize: 15,
    fontWeight: '800',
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
    fontWeight: '700',
  },
  emptyBox: {
    padding: Space.xl,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
  },
});
