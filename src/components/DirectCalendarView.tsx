import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable, FadeSlideIn } from '@/components/glass/GlassPrimitives';
import {
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  getGlassStyle,
  getHeroScrimStyle,
  IOSType,
  Radius,
  Space,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette } from '@/context/AppStoreContext';
import { Booking, Court, CourtClosure } from '@/types/domain';
import { formatCurrency, getSlotState, toDateKey } from '@/utils/bookingRules';

const WEEKDAYS_HU = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];
const MONTHS_HU = [
  'január',
  'február',
  'március',
  'április',
  'május',
  'június',
  'július',
  'augusztus',
  'szeptember',
  'október',
  'november',
  'december',
];

const HEADER_H = 72;
const ROW_H = 48;

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

interface DirectCalendarViewProps {
  courts: Court[];
  filteredCourts: Court[];
  bookings: Booking[];
  closures: CourtClosure[];
  currentUserId: string | null;
  dates: Array<{ dateKey: string; dayShort: string; dayNum: string | number; monthShort: string }>;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  onSelectSlot: (court: Court, hour: number) => void;
  onInspectCourt: (courtId: string) => void;
}

export function DirectCalendarView({
  courts,
  filteredCourts,
  bookings,
  closures,
  currentUserId,
  dates,
  selectedDate,
  onSelectDate,
  onSelectSlot,
  onInspectCourt,
}: DirectCalendarViewProps) {
  const { palette, isDark } = useAppPalette();
  const [onlyFreeHours, setOnlyFreeHours] = useState(false);

  const validDateSet = useMemo(() => new Set(dates.map((d) => d.dateKey)), [dates]);
  const todayKey = dates[0]?.dateKey ?? toDateKey(new Date());

  // Build Monday-first calendar weeks covering the 14-day window
  const calendarWeeks = useMemo(() => {
    if (dates.length === 0) return [];
    const firstDate = parseDateKey(dates[0].dateKey);
    const lastDate = parseDateKey(dates[dates.length - 1].dateKey);

    const startOffset = (firstDate.getDay() + 6) % 7;
    const endOffset = 6 - ((lastDate.getDay() + 6) % 7);

    const gridStart = new Date(
      firstDate.getFullYear(),
      firstDate.getMonth(),
      firstDate.getDate() - startOffset
    );
    const gridEnd = new Date(
      lastDate.getFullYear(),
      lastDate.getMonth(),
      lastDate.getDate() + endOffset
    );

    const cells: Array<{
      dateKey: string;
      dayNum: number;
      inRange: boolean;
      isToday: boolean;
    }> = [];

    const cur = new Date(gridStart);
    while (cur <= gridEnd) {
      const key = toDateKey(cur);
      cells.push({
        dateKey: key,
        dayNum: cur.getDate(),
        inRange: validDateSet.has(key),
        isToday: key === todayKey,
      });
      cur.setDate(cur.getDate() + 1);
    }

    const weeks: Array<typeof cells> = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [dates, validDateSet, todayKey]);

  const monthHeading = useMemo(() => {
    if (dates.length === 0) return '';
    const first = parseDateKey(dates[0].dateKey);
    const last = parseDateKey(dates[dates.length - 1].dateKey);
    if (first.getMonth() === last.getMonth()) {
      return `${first.getFullYear()}. ${MONTHS_HU[first.getMonth()]}`;
    }
    return `${first.getFullYear()}. ${MONTHS_HU[first.getMonth()].slice(0, 3)}. – ${MONTHS_HU[last.getMonth()].slice(0, 3)}.`;
  }, [dates]);

  // Day status indicators across filteredCourts
  const dayIndicators = useMemo(() => {
    const map: Record<string, { hasFree: boolean; hasOwn: boolean }> = {};
    for (const d of dates) {
      let hasFree = false;
      let hasOwn = false;
      for (const c of filteredCourts) {
        for (let h = c.openHour; h < c.closeHour; h++) {
          const s = getSlotState(c, d.dateKey, h, courts, bookings, closures, currentUserId);
          if (s.kind === 'free' && !s.isPast) hasFree = true;
          if (s.kind === 'own_booking') hasOwn = true;
          if (hasFree && hasOwn) break;
        }
      }
      map[d.dateKey] = { hasFree, hasOwn };
    }
    return map;
  }, [dates, filteredCourts, courts, bookings, closures, currentUserId]);

  // Compute hour range across filteredCourts
  const allHours = useMemo(() => {
    if (filteredCourts.length === 0) return [];
    let minH = 24;
    let maxH = 0;
    for (const c of filteredCourts) {
      if (c.openHour < minH) minH = c.openHour;
      if (c.closeHour > maxH) maxH = c.closeHour;
    }
    const list: number[] = [];
    for (let h = minH; h < maxH; h++) {
      list.push(h);
    }
    return list;
  }, [filteredCourts]);

  // Precompute slot states for selectedDate
  const slotMatrix = useMemo(() => {
    const map: Record<string, ReturnType<typeof getSlotState> | null> = {};
    for (const c of filteredCourts) {
      for (const h of allHours) {
        const key = `${c.id}:${h}`;
        if (h < c.openHour || h >= c.closeHour) {
          map[key] = null;
        } else {
          map[key] = getSlotState(c, selectedDate, h, courts, bookings, closures, currentUserId);
        }
      }
    }
    return map;
  }, [filteredCourts, allHours, selectedDate, courts, bookings, closures, currentUserId]);

  const visibleHours = useMemo(() => {
    if (!onlyFreeHours) return allHours;
    return allHours.filter((h) =>
      filteredCourts.some((c) => {
        const s = slotMatrix[`${c.id}:${h}`];
        return s && s.kind === 'free' && !s.isPast;
      })
    );
  }, [onlyFreeHours, allHours, filteredCourts, slotMatrix]);

  const selectedMeta = dates.find((d) => d.dateKey === selectedDate) ?? dates[0];

  return (
    <View style={styles.root}>
      {/* 1. Monday–Sunday Calendar Grid Card */}
      <FadeSlideIn duration={320} distance={12}>
        <IOSGroupedCard style={styles.calCard}>
          <View style={styles.calHeader}>
            <View style={styles.calTitleRow}>
              <Ionicons name="calendar" size={16} color={palette.primaryText} />
              <Text style={[styles.calMonthText, { color: palette.text }]}>{monthHeading}</Text>
            </View>
            {selectedDate !== todayKey ? (
              <AnimatedPressable
                onPress={() => onSelectDate(todayKey)}
                accessibilityRole="button"
                style={[
                  styles.todayPill,
                  { backgroundColor: palette.primarySoft, borderColor: palette.freeBorder },
                ]}>
                <Text style={[styles.todayPillText, { color: palette.primaryText }]}>Ma</Text>
              </AnimatedPressable>
            ) : (
              <View style={[styles.todayPill, { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke }]}>
                <Text style={[styles.todayPillText, { color: palette.textMuted }]}>14 nap</Text>
              </View>
            )}
          </View>

          {/* Weekday labels */}
          <View style={styles.weekRow}>
            {WEEKDAYS_HU.map((w, idx) => (
              <View key={idx} style={styles.weekdayCell}>
                <Text style={[styles.weekdayText, { color: palette.textMuted }]}>{w}</Text>
              </View>
            ))}
          </View>

          {/* Calendar weeks */}
          <View style={styles.weeksWrap}>
            {calendarWeeks.map((week, wIdx) => (
              <View key={wIdx} style={styles.weekRow}>
                {week.map((cell) => {
                  const selected = cell.dateKey === selectedDate;
                  const meta = dayIndicators[cell.dateKey];
                  const hasFree = Boolean(meta?.hasFree);
                  const hasOwn = Boolean(meta?.hasOwn);

                  return (
                    <View key={cell.dateKey} style={styles.dayCellOuter}>
                      <AnimatedPressable
                        disabled={!cell.inRange}
                        onPress={() => onSelectDate(cell.dateKey)}
                        accessibilityRole="button"
                        accessibilityState={{ selected, disabled: !cell.inRange }}
                        accessibilityLabel={`${cell.dateKey}`}
                        style={[
                          styles.dayCell,
                          selected
                            ? {
                                backgroundColor: palette.heroBg,
                                borderColor: palette.heroBorder,
                                borderWidth: 1.5,
                              }
                            : cell.inRange
                              ? {
                                  backgroundColor: palette.glassBgSubtle,
                                  borderColor: cell.isToday ? palette.primary : palette.glassStroke,
                                  borderWidth: 1,
                                }
                              : {
                                  backgroundColor: 'transparent',
                                  borderColor: 'transparent',
                                  borderWidth: 1,
                                  opacity: 0.35,
                                },
                        ]}>
                        <Text
                          style={[
                            styles.dayNum,
                            IOSType.tabular,
                            {
                              color: selected
                                ? '#FFFFFF'
                                : cell.inRange
                                  ? palette.text
                                  : palette.textMuted,
                            },
                          ]}>
                          {cell.dayNum}
                        </Text>

                        <View style={styles.dotRow}>
                          {cell.inRange && hasFree ? (
                            <View
                              style={[
                                styles.calDot,
                                { backgroundColor: selected ? palette.accent : palette.freeDot },
                              ]}
                            />
                          ) : null}
                          {cell.inRange && hasOwn ? (
                            <View
                              style={[
                                styles.calDot,
                                { backgroundColor: selected ? '#93C5FD' : palette.ownDot },
                              ]}
                            />
                          ) : null}
                        </View>
                      </AnimatedPressable>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </IOSGroupedCard>
      </FadeSlideIn>

      {/* 2. Multi-Court Hourly Timetable Matrix */}
      <View style={styles.matrixSection}>
        <IOSSectionHeader
          title={`Órarend • ${selectedMeta ? `${selectedMeta.dayShort}, ${selectedMeta.monthShort} ${selectedMeta.dayNum}.` : selectedDate}`}
          rightLabel={`${filteredCourts.length} pálya`}
        />

        {/* Compact Filter + Legend Bar */}
        <View style={styles.matrixToolbar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.legendScroll}>
            <AnimatedPressable
              onPress={() => setOnlyFreeHours((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ selected: onlyFreeHours }}
              style={[
                styles.freeTogglePill,
                onlyFreeHours
                  ? { backgroundColor: palette.primary, borderColor: palette.primary }
                  : getGlassStyle(isDark, 'subtle'),
              ]}>
              <Ionicons
                name={onlyFreeHours ? 'checkmark-circle' : 'filter-outline'}
                size={13}
                color={onlyFreeHours ? palette.onPrimary : palette.primaryText}
              />
              <Text
                style={[
                  styles.freeToggleText,
                  { color: onlyFreeHours ? palette.onPrimary : palette.text },
                ]}>
                Csak szabad órák
              </Text>
            </AnimatedPressable>

            <View style={styles.legendChip}>
              <View style={[styles.legendDot, { backgroundColor: palette.freeDot }]} />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>Szabad</Text>
            </View>
            <View style={styles.legendChip}>
              <View style={[styles.legendDot, { backgroundColor: palette.ownDot }]} />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>Saját</Text>
            </View>
            <View style={styles.legendChip}>
              <View style={[styles.legendDot, { backgroundColor: palette.bookedDot }]} />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>Foglalt</Text>
            </View>
            <View style={styles.legendChip}>
              <View style={[styles.legendDot, { backgroundColor: palette.conflictDot }]} />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>Ütköző</Text>
            </View>
            <View style={styles.legendChip}>
              <View style={[styles.legendDot, { backgroundColor: palette.closedDot }]} />
              <Text style={[styles.legendLabel, { color: palette.textSecondary }]}>Lezárva</Text>
            </View>
          </ScrollView>
        </View>

        {filteredCourts.length === 0 ? (
          <IOSGroupedCard style={styles.emptyBox}>
            <Ionicons name="search-outline" size={26} color={palette.textMuted} />
            <Text style={[IOSType.headline, { color: palette.text }]}>Nincs ilyen sportágú pálya</Text>
          </IOSGroupedCard>
        ) : visibleHours.length === 0 ? (
          <IOSGroupedCard style={styles.emptyBox}>
            <Ionicons name="calendar-clear-outline" size={26} color={palette.textMuted} />
            <Text style={[IOSType.headline, { color: palette.text }]}>
              Nincs szabad óra ezen a napon
            </Text>
            <IOSButton
              label="Minden óra mutatása"
              compact
              variant="tinted"
              onPress={() => setOnlyFreeHours(false)}
            />
          </IOSGroupedCard>
        ) : (
          <FadeSlideIn triggerKey={`${selectedDate}-${onlyFreeHours}-${filteredCourts.length}`} duration={280}>
            <IOSGroupedCard style={styles.matrixCard}>
              <View style={styles.matrixFlex}>
                {/* Fixed Left Time Column */}
                <View style={[styles.timeCol, { borderRightColor: palette.separator }]}>
                  <View style={[styles.timeHeaderCell, { borderBottomColor: palette.separator }]}>
                    <Ionicons name="time-outline" size={14} color={palette.textMuted} />
                    <Text style={[styles.timeHeaderText, { color: palette.textMuted }]}>Óra</Text>
                  </View>
                  {visibleHours.map((h) => (
                    <View
                      key={h}
                      style={[styles.timeCell, { borderBottomColor: palette.separator }]}>
                      <Text style={[styles.timeText, IOSType.tabular, { color: palette.text }]}>
                        {String(h).padStart(2, '0')}:00
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Scrollable Court Columns */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.courtsScroll}>
                  <View style={styles.courtsRow}>
                    {filteredCourts.map((court, cIdx) => (
                      <View
                        key={court.id}
                        style={[
                          styles.courtCol,
                          cIdx > 0 && { borderLeftColor: palette.separator, borderLeftWidth: StyleSheet.hairlineWidth },
                        ]}>
                        {/* Photo-Backed Court Header Cell */}
                        <AnimatedPressable
                          onPress={() => onInspectCourt(court.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`${court.name} részletek`}
                          style={[styles.courtHeaderCell, { borderBottomColor: palette.separator }]}>
                          <Image
                            source={SPORT_IMAGES[court.sport]}
                            style={StyleSheet.absoluteFill}
                            contentFit="cover"
                          />
                          <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />
                          <View style={styles.courtHeaderTop}>
                            <SportIcon sport={court.sport} size={13} color={palette.accent} />
                            <Text style={[styles.courtHeaderRate, IOSType.tabular]}>
                              {formatCurrency(court.hourlyRate)}
                            </Text>
                          </View>
                          <Text style={styles.courtHeaderName} numberOfLines={2}>
                            {court.name}
                          </Text>
                        </AnimatedPressable>

                        {/* Hourly Cells */}
                        {visibleHours.map((h) => {
                          const slot = slotMatrix[`${court.id}:${h}`];
                          if (!slot) {
                            return (
                              <View
                                key={h}
                                style={[styles.slotCellOuter, { borderBottomColor: palette.separator }]}>
                                <View style={styles.closedHourCell}>
                                  <Text style={[styles.dashText, { color: palette.textMuted }]}>—</Text>
                                </View>
                              </View>
                            );
                          }

                          const isBookable = slot.kind === 'free' && !slot.isPast;

                          let bg: string = palette.freeBg;
                          let border: string = palette.freeBorder;
                          let fg: string = palette.freeText;
                          let label = 'Szabad';
                          let icon: keyof typeof Ionicons.glyphMap = 'checkmark-circle';

                          if (slot.kind === 'own_booking') {
                            bg = palette.ownBg;
                            border = palette.ownBorder;
                            fg = palette.ownText;
                            label = 'Saját';
                            icon = 'person-circle';
                          } else if (slot.kind === 'booked') {
                            bg = palette.bookedBg;
                            border = palette.bookedBorder;
                            fg = palette.bookedText;
                            label = 'Foglalt';
                            icon = 'close-circle';
                          } else if (
                            slot.kind === 'conflict_parent' ||
                            slot.kind === 'conflict_child'
                          ) {
                            bg = palette.conflictBg;
                            border = palette.conflictBorder;
                            fg = palette.conflictText;
                            label = 'Ütköző';
                            icon = 'git-branch';
                          } else if (slot.kind === 'closed') {
                            bg = palette.closedBg;
                            border = palette.closedBorder;
                            fg = palette.closedText;
                            label = 'Lezárva';
                            icon = 'lock-closed';
                          } else if (slot.isPast) {
                            bg = palette.glassBgSubtle;
                            border = palette.glassStroke;
                            fg = palette.textMuted;
                            label = 'Elmúlt';
                            icon = 'time-outline';
                          }

                          return (
                            <View
                              key={h}
                              style={[styles.slotCellOuter, { borderBottomColor: palette.separator }]}>
                              <AnimatedPressable
                                disabled={!isBookable}
                                onPress={() => onSelectSlot(court, h)}
                                accessibilityRole="button"
                                accessibilityLabel={`${court.name} ${String(h).padStart(2, '0')}:00 ${label}`}
                                containerStyle={{ flex: 1 }}
                                style={[
                                  styles.slotCellInner,
                                  {
                                    backgroundColor: bg,
                                    borderColor: border,
                                    opacity: slot.isPast && slot.kind === 'free' ? 0.5 : 1,
                                  },
                                ]}>
                                <Ionicons name={icon} size={13} color={fg} />
                                <Text style={[styles.slotCellText, { color: fg }]} numberOfLines={1}>
                                  {label}
                                </Text>
                              </AnimatedPressable>
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            </IOSGroupedCard>
          </FadeSlideIn>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Space.md,
  },
  calCard: {
    padding: Space.md,
    gap: Space.sm,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
    marginBottom: 2,
  },
  calTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  calMonthText: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.25,
    textTransform: 'capitalize',
  },
  todayPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  todayPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    width: '14.285%',
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekdayText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  weeksWrap: {
    gap: 4,
  },
  dayCellOuter: {
    width: '14.285%',
    padding: 2,
  },
  dayCell: {
    minHeight: 46,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  dayNum: {
    fontSize: 14,
    fontWeight: '700',
  },
  dotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 5,
  },
  calDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  matrixSection: {
    gap: 8,
  },
  matrixToolbar: {
    marginBottom: 2,
  },
  legendScroll: {
    gap: 10,
    alignItems: 'center',
    paddingVertical: 2,
  },
  freeTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  freeToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  matrixCard: {
    overflow: 'hidden',
  },
  matrixFlex: {
    flexDirection: 'row',
  },
  timeCol: {
    width: 58,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  timeHeaderCell: {
    height: HEADER_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  timeHeaderText: {
    fontSize: 11,
    fontWeight: '700',
  },
  timeCell: {
    height: ROW_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  courtsScroll: {
    flex: 1,
  },
  courtsRow: {
    flexDirection: 'row',
  },
  courtCol: {
    width: 120,
  },
  courtHeaderCell: {
    height: HEADER_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: 7,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  courtHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  courtHeaderRate: {
    color: '#C8F135',
    fontSize: 10,
    fontWeight: '800',
  },
  courtHeaderName: {
    color: '#FFFFFF',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '800',
  },
  slotCellOuter: {
    height: ROW_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: 4,
  },
  slotCellInner: {
    flex: 1,
    borderRadius: Radius.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  slotCellText: {
    fontSize: 11,
    fontWeight: '700',
  },
  closedHourCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashText: {
    fontSize: 12,
    fontWeight: '600',
  },
  emptyBox: {
    padding: Space.xl,
    alignItems: 'center',
    gap: 8,
  },
});
