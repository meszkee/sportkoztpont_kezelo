import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedPressable, FadeSlideIn } from '@/components/glass/GlassPrimitives';
import {
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
} from '@/components/ios/IOSPrimitives';
import { getGlassStyle, IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';
import { Booking, Court, CourtClosure } from '@/types/domain';
import { getSlotState, toDateKey } from '@/utils/bookingRules';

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

const HEADER_H = 56;
const ROW_H = 44;

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export interface DateMetaItem {
  dateKey: string;
  dayShort: string;
  dayNum: string | number;
  monthShort: string;
}

interface CourtCalendarGridProps {
  court: Court;
  courts: Court[];
  bookings: Booking[];
  closures: CourtClosure[];
  currentUserId: string | null;
  dates: DateMetaItem[];
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

export function CourtCalendarGrid({
  court,
  courts,
  bookings,
  closures,
  currentUserId,
  dates,
  selectedDate,
  onSelectDate,
}: CourtCalendarGridProps) {
  const { palette } = useAppPalette();

  const validDateSet = useMemo(() => new Set(dates.map((d) => d.dateKey)), [dates]);
  const todayKey = dates[0]?.dateKey ?? toDateKey(new Date());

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

  const dayIndicators = useMemo(() => {
    const map: Record<string, { hasFree: boolean; hasOwn: boolean; hasClosed: boolean }> = {};
    for (const d of dates) {
      let hasFree = false;
      let hasOwn = false;
      let hasClosed = false;
      for (let h = court.openHour; h < court.closeHour; h++) {
        const s = getSlotState(court, d.dateKey, h, courts, bookings, closures, currentUserId);
        if (s.kind === 'free' && !s.isPast) hasFree = true;
        if (s.kind === 'own_booking') hasOwn = true;
        if (s.kind === 'closed') hasClosed = true;
      }
      map[d.dateKey] = { hasFree, hasOwn, hasClosed };
    }
    return map;
  }, [dates, court, courts, bookings, closures, currentUserId]);

  return (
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
        ) : null}
      </View>

      <View style={styles.weekRow}>
        {WEEKDAYS_HU.map((w, idx) => (
          <View key={idx} style={styles.weekdayCell}>
            <Text style={[styles.weekdayText, { color: palette.textMuted }]}>{w}</Text>
          </View>
        ))}
      </View>

      <View style={styles.weeksWrap}>
        {calendarWeeks.map((week, wIdx) => (
          <View key={wIdx} style={styles.weekRow}>
            {week.map((cell) => {
              const selected = cell.dateKey === selectedDate;
              const meta = dayIndicators[cell.dateKey];
              const hasFree = Boolean(meta?.hasFree);
              const hasOwn = Boolean(meta?.hasOwn);
              const hasClosed = Boolean(meta?.hasClosed);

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
                      {cell.inRange && !hasFree && hasClosed ? (
                        <View
                          style={[
                            styles.calDot,
                            { backgroundColor: palette.closedDot },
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
  );
}

interface CourtWeekMatrixProps extends CourtCalendarGridProps {
  waitlistAction: import('@/hooks/useWaitlist').WaitlistAction;
  onSelectSlot: (dateKey: string, hour: number) => void;
}

export function CourtWeekMatrix({
  court,
  courts,
  bookings,
  closures,
  currentUserId,
  dates,
  selectedDate,
  onSelectDate,
  waitlistAction,
  onSelectSlot,
}: CourtWeekMatrixProps) {
  const { palette, isDark } = useAppPalette();
  const [onlyFreeHours, setOnlyFreeHours] = useState(false);

  const allHours = useMemo(() => {
    const list: number[] = [];
    for (let h = court.openHour; h < court.closeHour; h++) {
      list.push(h);
    }
    return list;
  }, [court.openHour, court.closeHour]);

  const matrix = useMemo(() => {
    const map: Record<string, ReturnType<typeof getSlotState>> = {};
    for (const d of dates) {
      for (const h of allHours) {
        map[`${d.dateKey}:${h}`] = getSlotState(
          court,
          d.dateKey,
          h,
          courts,
          bookings,
          closures,
          currentUserId
        );
      }
    }
    return map;
  }, [dates, allHours, court, courts, bookings, closures, currentUserId]);

  const visibleHours = useMemo(() => {
    if (!onlyFreeHours) return allHours;
    return allHours.filter((h) =>
      dates.some((d) => {
        const s = matrix[`${d.dateKey}:${h}`];
        return s && s.kind === 'free' && !s.isPast;
      })
    );
  }, [onlyFreeHours, allHours, dates, matrix]);

  return (
    <View style={styles.matrixSection}>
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

      {visibleHours.length === 0 ? (
        <IOSGroupedCard style={styles.emptyBox}>
          <Ionicons name="calendar-clear-outline" size={26} color={palette.textMuted} />
          <Text style={[IOSType.headline, { color: palette.text }]}>
            Nincs szabad óra ebben a nézetben
          </Text>
          <IOSButton
            label="Minden óra mutatása"
            compact
            variant="tinted"
            onPress={() => setOnlyFreeHours(false)}
          />
        </IOSGroupedCard>
      ) : (
        <FadeSlideIn triggerKey={`${court.id}-${onlyFreeHours}`} duration={280}>
          <IOSGroupedCard style={styles.matrixCard}>
            <View style={styles.matrixFlex}>
              {/* Fixed Left Time Column */}
              <View style={[styles.timeCol, { borderRightColor: palette.separator }]}>
                <View style={[styles.timeHeaderCell, { borderBottomColor: palette.separator }]}>
                  <Ionicons name="time-outline" size={14} color={palette.textMuted} />
                  <Text style={[styles.timeHeaderText, { color: palette.textMuted }]}>Óra</Text>
                </View>
                {visibleHours.map((h) => (
                  <View key={h} style={[styles.timeCell, { borderBottomColor: palette.separator }]}>
                    <Text style={[styles.timeText, IOSType.tabular, { color: palette.text }]}>
                      {String(h).padStart(2, '0')}:00
                    </Text>
                  </View>
                ))}
              </View>

              {/* Horizontally Scrollable Day Columns */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.daysScroll}>
                <View style={styles.daysRow}>
                  {dates.map((d, dIdx) => {
                    const isSelectedDay = d.dateKey === selectedDate;
                    return (
                      <View
                        key={d.dateKey}
                        style={[
                          styles.dayCol,
                          dIdx > 0 && {
                            borderLeftColor: palette.separator,
                            borderLeftWidth: StyleSheet.hairlineWidth,
                          },
                        ]}>
                        <AnimatedPressable
                          onPress={() => onSelectDate(d.dateKey)}
                          accessibilityRole="button"
                          style={[
                            styles.dayHeaderCell,
                            {
                              borderBottomColor: palette.separator,
                              backgroundColor: isSelectedDay
                                ? palette.heroBg
                                : palette.glassBgSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.dayColWeekday,
                              { color: isSelectedDay ? palette.accent : palette.textMuted },
                            ]}>
                            {d.dayShort}
                          </Text>
                          <Text
                            style={[
                              styles.dayColDate,
                              IOSType.tabular,
                              { color: isSelectedDay ? '#FFFFFF' : palette.text },
                            ]}>
                            {d.monthShort} {d.dayNum}.
                          </Text>
                        </AnimatedPressable>

                        {visibleHours.map((h) => {
                          const slot = matrix[`${d.dateKey}:${h}`];
                          const queue = waitlistAction(slot);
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
                            label = queue?.label ?? 'Foglalt';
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
                                disabled={!isBookable && !queue?.join && !queue?.leave}
                                onPress={queue?.leave ?? queue?.join ?? (() => onSelectSlot(d.dateKey, h))}
                                accessibilityRole="button"
                                accessibilityLabel={
                                  queue?.leave
                                    ? `${d.dateKey} ${String(h).padStart(2, '0')}:00 ${label}, leiratkozás a várólistáról`
                                    : `${d.dateKey} ${String(h).padStart(2, '0')}:00 ${label}`
                                }
                                containerStyle={{ flex: 1 }}
                                style={[
                                  styles.slotCellInner,
                                  {
                                    backgroundColor: bg,
                                    borderColor: border,
                                    opacity: slot.isPast && slot.kind === 'free' ? 0.5 : 1,
                                  },
                                ]}>
                                {!queue && <Ionicons name={icon} size={13} color={fg} />}
                                <Text style={[styles.slotCellText, { color: fg }]} numberOfLines={1}>
                                  {label}
                                </Text>
                              </AnimatedPressable>
                            </View>
                          );
                        })}
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          </IOSGroupedCard>
        </FadeSlideIn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
  daysScroll: {
    flex: 1,
  },
  daysRow: {
    flexDirection: 'row',
  },
  dayCol: {
    width: 92,
  },
  dayHeaderCell: {
    height: HEADER_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  dayColWeekday: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  dayColDate: {
    fontSize: 12,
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
  emptyBox: {
    padding: Space.xl,
    alignItems: 'center',
    gap: 8,
  },
});
