import { Ionicons } from '@expo/vector-icons';
import { scaleLinear } from 'd3-scale';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSegmentedControl,
} from '@/components/ios/IOSPrimitives';
import { NightBackground } from '@/components/night/NightBackground';
import { IOSType, Radius, Space, SPORT_META } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { supabase } from '@/lib/supabase';
import type { SportType } from '@/types/domain';
import { formatHourRange, toDateKey } from '@/utils/bookingRules';
import {
  localReport,
  percent,
  reportDates,
  shiftDate,
  summarizeReport,
  type ReportDay,
  type ReportFilter,
  type ReportPeriod,
} from '@/utils/reports';

function dateText(day: string, short = false) {
  return new Date(day + 'T12:00:00').toLocaleDateString('hu-HU', short
    ? { month: 'short', day: 'numeric' }
    : { year: 'numeric', month: 'short', day: 'numeric' });
}

function percentText(value: number | null) {
  return value === null ? '–' : String(value).replace('.', ',') + '%';
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? palette.primary : palette.glassBgSubtle,
          borderColor: active ? palette.primary : palette.separator,
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      <Text
        style={[
          IOSType.caption,
          { color: active ? palette.onPrimary : palette.textSecondary, fontWeight: active ? '700' : '500' },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

function Bar({ label, value, width, color, onPress, hint }: {
  label: string; value: string; width: number; color: string;
  onPress?: () => void; hint?: string;
}) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityHint={hint}
      accessibilityLabel={label + ', ' + value}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.bar, { opacity: pressed ? 0.65 : 1 }]}>
      <View style={styles.line}>
        <Text style={[IOSType.subhead, styles.grow, { color: palette.text }]} numberOfLines={1}>
          {label}
        </Text>
        <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.text }]}>{value}</Text>
        {onPress && <Ionicons name="chevron-forward" color={palette.textMuted} size={14} />}
      </View>
      <View style={[styles.track, { backgroundColor: palette.separator }]}>
        <View style={[styles.track, { width: `${width}%`, backgroundColor: color }]} />
      </View>
    </Pressable>
  );
}

function ReportCharts({ rows, dates, selectCourt, selectDay }: {
  rows: ReportDay[]; dates: string[];
  selectCourt: (id: string) => void; selectDay: (date: string) => void;
}) {
  const { palette } = useAppPalette();
  const { state } = useAppStore();
  const { overall, courtRows, peaks, byDay, hourly } = useMemo(
    () => summarizeReport(rows, state.courts, dates), [rows, state.courts, dates],
  );
  const [showAll, setShowAll] = useState(false);
  const peakScale = scaleLinear().domain([0, peaks[0]?.occupied || 1]).range([0, 100]);
  const misses = dates.length === 7
    ? byDay.map(d => ({ label: dateText(d.day, true), missed: d.missed, day: d.day }))
    : hourly.filter(h => h.missed).map(h => ({ label: formatHourRange(h.hour), missed: h.missed, day: '' }));
  const missScale = scaleLinear().domain([0, Math.max(1, ...misses.map(d => d.missed))]).range([0, 100]);
  const heading = [IOSType.headline, { color: palette.text }];
  const note = [IOSType.footnote, { color: palette.textMuted }];

  if (!courtRows.length) return <IOSBanner text="A megadott szűrőkkel nincs megjeleníthető pálya." />;

  return (
    <>
      <IOSGroupedCard style={styles.totalsCard}>
        <View style={styles.metric} accessible accessibilityLabel={`Kihasználtság, ${percentText(percent(overall))}`}>
          <Text style={[IOSType.caption, { color: palette.textMuted }]}>Kihasználtság</Text>
          <Text style={[styles.metricValue, IOSType.tabular, { color: palette.primaryText }]}>
            {percentText(percent(overall))}
          </Text>
        </View>
        <View style={[styles.metricDivider, { backgroundColor: palette.separator }]} />
        <View style={styles.metric} accessible accessibilityLabel={`Foglalt óra, ${overall.occupied}`}>
          <Text style={[IOSType.caption, { color: palette.textMuted }]}>Foglalt óra</Text>
          <Text style={[styles.metricValue, IOSType.tabular, { color: palette.text }]}>
            {overall.occupied}
          </Text>
        </View>
        <View style={[styles.metricDivider, { backgroundColor: palette.separator }]} />
        <View style={styles.metric} accessible accessibilityLabel={`No-show, ${overall.missed}`}>
          <Text style={[IOSType.caption, { color: palette.textMuted }]}>No-show</Text>
          <Text
            style={[
              styles.metricValue,
              IOSType.tabular,
              { color: overall.missed > 0 ? palette.dangerText : palette.text },
            ]}>
            {overall.missed}
          </Text>
        </View>
      </IOSGroupedCard>

      <IOSGroupedCard style={styles.card}>
        <Text accessibilityRole="header" style={heading}>Pályák kihasználtsága</Text>
        {courtRows.map(court => (
          <Bar
            key={court.id}
            label={court.name}
            value={court.capacity ? percentText(percent(court)) : 'Zárva'}
            width={percent(court) ?? 0}
            color={palette.primary}
            onPress={courtRows.length > 1 ? () => selectCourt(court.id) : undefined}
            hint="Szűrés erre a pályára"
          />
        ))}
      </IOSGroupedCard>

      <View style={styles.columns}>
        <IOSGroupedCard style={[styles.card, styles.chart]}>
          <Text accessibilityRole="header" style={heading}>Csúcsidők</Text>
          {peaks.length === 0 && <Text style={note}>Nincs foglalás az időszakban.</Text>}
          {peaks.slice(0, showAll ? peaks.length : 5).map(h => (
            <Bar
              key={h.hour}
              label={formatHourRange(h.hour)}
              value={h.occupied + ' óra'}
              width={peakScale(h.occupied)}
              color={palette.primary}
            />
          ))}
          {peaks.length > 5 && (
            <Chip
              label={showAll ? 'Top 5' : 'Minden idősáv'}
              active={showAll}
              onPress={() => setShowAll(!showAll)}
            />
          )}
        </IOSGroupedCard>

        <IOSGroupedCard style={[styles.card, styles.chart]}>
          <Text accessibilityRole="header" style={heading}>No-show</Text>
          {misses.length === 0 && <Text style={note}>Nincs no-show.</Text>}
          {misses.map(row => (
            <Bar
              key={row.label}
              label={row.label}
              value={row.missed + ' eset'}
              width={missScale(row.missed)}
              color={palette.danger}
              onPress={row.day ? () => selectDay(row.day) : undefined}
              hint="Napi részletek megnyitása"
            />
          ))}
        </IOSGroupedCard>
      </View>

      <IOSGroupedCard style={styles.card}>
        <Text accessibilityRole="header" style={heading}>Összesítés</Text>
        <View style={styles.line}>
          <Text style={[note, styles.grow]}>Pálya</Text>
          <Text style={[note, styles.numeric]}>Órák</Text>
          <Text style={[note, styles.numeric]}>Arány</Text>
          <Text style={[note, styles.numeric]}>No-show</Text>
        </View>
        {courtRows.map(court => (
          <View
            key={court.id}
            accessible
            accessibilityLabel={`${court.name}, ${court.capacity} órából ${court.occupied} foglalt, kihasználtság ${percentText(percent(court))}, ${court.missed} no-show`}
            style={[styles.line, styles.row, { borderTopColor: palette.separator }]}>
            <Text style={[IOSType.footnote, styles.grow, { color: palette.text }]} numberOfLines={1}>
              {court.name}
            </Text>
            {[court.occupied + '/' + court.capacity, percentText(percent(court)), court.missed].map((value, i) => (
              <Text key={i} style={[IOSType.footnote, styles.numeric, IOSType.tabular, { color: palette.text }]}>
                {value}
              </Text>
            ))}
          </View>
        ))}
      </IOSGroupedCard>
    </>
  );
}

function ReportData({ filter, selectDay, selectCourt, onRetry }: {
  onRetry: () => void;
  filter: ReportFilter; selectDay: (day: string) => void; selectCourt: (id: string) => void;
}) {
  const { state, backendMode, isOnline } = useAppStore();
  const { palette } = useAppPalette();
  const dates = useMemo(() => reportDates(filter), [filter]);
  const remote = backendMode === 'supabase' && isOnline;
  const [remoteRows, setRemoteRows] = useState<ReportDay[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!remote || !supabase) return;
    const controller = new AbortController();
    supabase.rpc('manager_report', {
      p_start: dates[0], p_days: dates.length, p_sport: filter.sport ?? null, p_court: filter.courtId ?? null,
    }).abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return;
      setFailed(Boolean(error) || !Array.isArray(data));
      setRemoteRows(data);
    });
    return () => controller.abort();
  }, [dates, filter, remote]));

  const rows = useMemo(() => remote ? remoteRows : localReport(state, filter), [remote, remoteRows, state, filter]);
  if (remote && failed) {
    return (
      <>
        <IOSBanner tone="danger" text="A kimutatás lekérése sikertelen." />
        <IOSButton label="Újrapróbálás" compact onPress={onRetry} />
      </>
    );
  }
  if (!rows) return <ActivityIndicator accessibilityLabel="Kimutatás betöltése" color={palette.primary} style={{ paddingVertical: Space.xl }} />;
  return (
    <>
      {backendMode === 'supabase' && !isOnline && (
        <IOSBanner tone="warning" text="Offline kimutatás – a helyi adatok hiányosak lehetnek." />
      )}
      <ReportCharts rows={rows} dates={dates} selectCourt={selectCourt} selectDay={selectDay} />
    </>
  );
}

export default function ReportsScreen() {
  const { currentUser, state } = useAppStore();
  const { isDark, palette } = useAppPalette();
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [anchor, setAnchor] = useState(() => toDateKey(new Date()));
  const [sport, setSport] = useState<SportType>();
  const [courtId, setCourtId] = useState<string>();
  const [retry, setRetry] = useState(0);
  const sports = [...new Set(state.courts.map(c => c.sport))];
  const selectedSport = sport && sports.includes(sport) ? sport : undefined;
  const courts = state.courts.filter(c => !selectedSport || c.sport === selectedSport);
  const selectedCourt = courts.some(c => c.id === courtId) ? courtId : undefined;
  const filter = useMemo(
    () => ({ period, anchor, sport: selectedSport, courtId: selectedCourt }),
    [period, anchor, selectedSport, selectedCourt],
  );
  const dates = reportDates(filter);
  const week = period === 'week';

  if (currentUser?.role !== 'manager') {
    return <IOSBanner tone="warning" text="A kimutatásokhoz vezetői jogosultság szükséges." />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark && <NightBackground />}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" style={[IOSType.largeTitle, { color: palette.text }]}>
            Kimutatások
          </Text>
          <IOSButton
            label={week ? 'Ez a hét' : 'Ma'}
            variant="secondary"
            compact
            onPress={() => setAnchor(toDateKey(new Date()))}
          />
        </View>

        <View style={styles.filtersBlock}>
          <IOSSegmentedControl<ReportPeriod>
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'day', label: 'Napi' },
              { value: 'week', label: 'Heti' },
            ]}
          />

          <IOSGroupedCard style={styles.stepperCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={week ? 'Előző hét' : 'Előző nap'}
              style={styles.arrow}
              onPress={() => setAnchor(shiftDate(anchor, -dates.length))}>
              <Ionicons name="chevron-back" size={20} color={palette.primaryText} />
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={[IOSType.callout, styles.center, { color: palette.text }]}>
              {week ? dateText(dates[0]) + ' – ' + dateText(dates[6], true) : dateText(anchor)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={week ? 'Következő hét' : 'Következő nap'}
              style={styles.arrow}
              onPress={() => setAnchor(shiftDate(anchor, dates.length))}>
              <Ionicons name="chevron-forward" size={20} color={palette.primaryText} />
            </Pressable>
          </IOSGroupedCard>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRail}>
            <Chip
              label="Mind"
              active={!selectedSport}
              onPress={() => { setSport(undefined); setCourtId(undefined); }}
            />
            {sports.map(item => (
              <Chip
                key={item}
                label={SPORT_META[item].label}
                active={selectedSport === item}
                onPress={() => { setSport(item); setCourtId(undefined); }}
              />
            ))}
          </ScrollView>

          {courts.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRail}>
              <Chip
                label="Minden pálya"
                active={!selectedCourt}
                onPress={() => setCourtId(undefined)}
              />
              {courts.map(court => (
                <Chip
                  key={court.id}
                  label={court.name}
                  active={selectedCourt === court.id}
                  onPress={() => setCourtId(court.id)}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        <ReportData
          key={JSON.stringify([currentUser.id, filter, retry])}
          filter={filter}
          selectCourt={setCourtId}
          onRetry={() => setRetry(retry + 1)}
          selectDay={day => { setAnchor(day); setPeriod('day'); }}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 920,
    alignSelf: 'center',
    gap: Space.md,
    padding: Space.lg,
    paddingBottom: 120,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  filtersBlock: {
    gap: Space.sm,
  },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingHorizontal: Space.xs,
  },
  chipRail: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 1,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrow: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  center: { textAlign: 'center', flex: 1 },
  grow: { flex: 1, minWidth: 0 },
  totalsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: Space.sm,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '700',
  },
  card: {
    padding: Space.md,
    gap: Space.sm + 2,
  },
  columns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.md,
    alignItems: 'flex-start',
  },
  chart: {
    flexBasis: 310,
    flexGrow: 1,
    flexShrink: 1,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
  },
  bar: {
    gap: 5,
    paddingVertical: 3,
    minHeight: 38,
  },
  track: {
    height: 7,
    borderRadius: Radius.full,
  },
  numeric: {
    width: '21%',
    textAlign: 'right',
  },
  row: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Space.sm,
  },
});
