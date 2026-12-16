import { Ionicons } from '@expo/vector-icons';
import { scaleLinear } from 'd3-scale';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { IOSBanner, IOSGroupedCard } from '@/components/ios/IOSPrimitives';
import { NightBackground } from '@/components/night/NightBackground';
import { IOSType, Radius, Space, SPORT_META } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { supabase } from '@/lib/supabase';
import type { SportType } from '@/types/domain';
import { formatHourRange, toDateKey } from '@/utils/bookingRules';
import {
  localReport, percent, reportDates, shiftDate, summarizeReport,
  type ReportDay, type ReportFilter, type ReportPeriod,
} from '@/utils/reports';

function dateText(day: string, short = false) {
  return new Date(day + 'T12:00:00').toLocaleDateString('hu-HU', short
    ? { month: 'short', day: 'numeric' }
    : { year: 'numeric', month: 'short', day: 'numeric' });
}

function percentText(value: number | null) {
  return value === null ? '–' : String(value).replace('.', ',') + '%';
}

function Choice({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { palette } = useAppPalette();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }}
      onPress={onPress} style={({ pressed }) => [
        styles.choice, { backgroundColor: active ? palette.primaryDark : palette.glassBgSubtle,
          borderColor: active ? palette.primaryDark : palette.borderStrong, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Text style={[IOSType.footnote, { color: active ? palette.onPrimary : palette.text }]}>{label}</Text>
    </Pressable>
  );
}

function Bar({ label, value, width, color, onPress, hint }: {
  label: string; value: string; width: number; color: string;
  onPress?: () => void; hint?: string;
}) {
  const { palette } = useAppPalette();
  return (
    <Pressable accessible accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityHint={hint} accessibilityLabel={label + ', ' + value}
      disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [styles.bar, { opacity: pressed ? 0.65 : 1 }]}>
      <View style={styles.line}>
        <Text style={[IOSType.subhead, styles.grow, { color: palette.text }]}>{label}</Text>
        <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.text }]}>{value}</Text>
        {onPress && <Ionicons name="chevron-forward" color={palette.textSecondary} size={15} />}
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
  const heading = [IOSType.title3, { color: palette.text }];
  const note = [IOSType.footnote, { color: palette.textSecondary }];
  if (!courtRows.length) return <IOSBanner text="A megadott szűrőkkel nincs megjeleníthető pálya." />;
  return (
    <>
      <View style={[styles.totals, { backgroundColor: palette.heroBg }]}>
        {[
          ['Kihasználtság', percentText(percent(overall))],
          ['Foglalt óra', String(overall.occupied)],
          ['No-show', String(overall.missed)],
        ].map(([label, value]) => (
          <View key={label} style={styles.metric} accessible accessibilityLabel={label + ', ' + value}>
            <Text style={[IOSType.caption, { color: palette.heroTextMuted }]}>{label}</Text>
            <Text style={[IOSType.title2, IOSType.tabular, { color: palette.heroText }]}>{value}</Text>
          </View>
        ))}
      </View>
      <IOSGroupedCard style={styles.card}>
        <Text accessibilityRole="header" style={heading}>Pályák kihasználtsága</Text>
        {courtRows.map(court => (
          <Bar key={court.id} label={court.name}
            value={court.capacity ? percentText(percent(court)) : 'Zárva'}
            width={percent(court) ?? 0} color={palette.primary}
            onPress={courtRows.length > 1 ? () => selectCourt(court.id) : undefined}
            hint="Szűrés erre a pályára" />
        ))}
        <Text style={note}>
          Az aktív és teljesített foglalások aránya a foglalható órákhoz képest.
          A lezárások és a kapcsolódó termek által lefoglalt órák csökkentik a kapacitást.
        </Text>
      </IOSGroupedCard>
      <View style={styles.columns}>
        <IOSGroupedCard style={[styles.card, styles.chart]}>
          <Text accessibilityRole="header" style={heading}>Csúcsidők</Text>
          {peaks.length === 0 && <Text style={note}>Az időszakban nincs aktív vagy teljesített foglalás.</Text>}
          {peaks.slice(0, showAll ? peaks.length : 5).map(h => (
            <Bar key={h.hour} label={formatHourRange(h.hour)} value={h.occupied + ' foglalás'}
              width={peakScale(h.occupied)} color={palette.primary} />
          ))}
          {peaks.length > 5 && <Choice label={showAll ? 'Legjobb öt' : 'Minden idősáv'}
            active={showAll} onPress={() => setShowAll(!showAll)} />}
        </IOSGroupedCard>
        <IOSGroupedCard style={[styles.card, styles.chart]}>
          <Text accessibilityRole="header" style={heading}>No-show alakulása</Text>
          <Text style={note}>Foglalások, amelyekre senki sem érkezett meg.</Text>
          {misses.length === 0 && <Text style={note}>Ezen a napon nincs no-show.</Text>}
          {misses.map(row => (
            <Bar key={row.label} label={row.label} value={row.missed + ' eset'}
              width={missScale(row.missed)} color={palette.danger}
              onPress={row.day ? () => selectDay(row.day) : undefined} hint="Napi részletek megnyitása" />
          ))}
        </IOSGroupedCard>
      </View>
      <IOSGroupedCard style={styles.card}>
        <Text accessibilityRole="header" style={heading}>Pályák adatai</Text>
        <Text style={note}>Foglalt és foglalható órák, kihasználtság és no-show esetek.</Text>
        <View style={styles.line}>
          <Text style={[note, styles.grow]}>Pálya</Text>
          <Text style={[note, styles.numeric]}>Órák</Text>
          <Text style={[note, styles.numeric]}>Arány</Text>
          <Text style={[note, styles.numeric]}>No-show</Text>
        </View>
        {courtRows.map(court => (
          <View key={court.id} accessible
            accessibilityLabel={`${court.name}, ${court.capacity} órából ${court.occupied} foglalt, kihasználtság ${percentText(percent(court))}, ${court.missed} no-show`}
            style={[styles.line, styles.row, { borderTopColor: palette.separator }]}>
            <Text style={[IOSType.footnote, styles.grow, { color: palette.text }]}>{court.name}</Text>
            {[court.occupied + '/' + court.capacity, percentText(percent(court)), court.missed].map((value, i) => (
              <Text key={i} style={[IOSType.footnote, styles.numeric, IOSType.tabular, { color: palette.text }]}>{value}</Text>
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
        <Choice label="Újrapróbálás" active onPress={onRetry} />
      </>
    );
  }
  if (!rows) return <ActivityIndicator accessibilityLabel="Kimutatás betöltése" color={palette.primary} />;
  return (
    <>
      {backendMode === 'supabase' && !isOnline && (
        <IOSBanner tone="warning" text="Az offline kimutatás a helyben tárolt adatokat mutatja, amelyek hiányosak lehetnek." />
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
  const filter = useMemo(() => ({ period, anchor, sport: selectedSport, courtId: selectedCourt }),
    [period, anchor, selectedSport, selectedCourt]);
  const dates = reportDates(filter);
  const week = period === 'week';
  if (currentUser?.role !== 'manager') {
    return <IOSBanner tone="warning" text="A kimutatásokhoz vezetői jogosultság szükséges." />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark && <NightBackground />}
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={[IOSType.largeTitle, { color: palette.text }]}>Kimutatások</Text>
        <IOSGroupedCard style={styles.card}>
          <View style={styles.options}>
            <Choice label="Napi" active={!week} onPress={() => setPeriod('day')} />
            <Choice label="Heti" active={week} onPress={() => setPeriod('week')} />
            <Choice label={week ? 'Ez a hét' : 'Ma'} active={false} onPress={() => setAnchor(toDateKey(new Date()))} />
          </View>
          <View style={styles.line}>
            <Pressable accessibilityRole="button" accessibilityLabel={week ? 'Előző hét' : 'Előző nap'}
              style={styles.arrow} onPress={() => setAnchor(shiftDate(anchor, -dates.length))}>
              <Ionicons name="chevron-back" size={22} color={palette.primaryText} />
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={[IOSType.callout, styles.center, { color: palette.text }]}>
              {week ? dateText(dates[0]) + ' – ' + dateText(dates[6], true) : dateText(anchor)}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={week ? 'Következő hét' : 'Következő nap'}
              style={styles.arrow} onPress={() => setAnchor(shiftDate(anchor, dates.length))}>
              <Ionicons name="chevron-forward" size={22} color={palette.primaryText} />
            </Pressable>
          </View>
          <View style={styles.options}>
            <Choice label="Minden sportág" active={!selectedSport}
              onPress={() => { setSport(undefined); setCourtId(undefined); }} />
            {sports.map(item => (
              <Choice key={item} label={SPORT_META[item].label} active={selectedSport === item}
                onPress={() => { setSport(item); setCourtId(undefined); }} />
            ))}
          </View>
          <View style={[styles.options, styles.row, { borderTopColor: palette.separator }]}>
            <Choice label="Minden pálya" active={!selectedCourt} onPress={() => setCourtId(undefined)} />
            {courts.map(court => (
              <Choice key={court.id} label={court.name} active={selectedCourt === court.id}
                onPress={() => setCourtId(court.id)} />
            ))}
          </View>
        </IOSGroupedCard>
        <ReportData key={JSON.stringify([currentUser.id, filter, retry])} filter={filter} selectCourt={setCourtId}
          onRetry={() => setRetry(retry + 1)}
          selectDay={day => { setAnchor(day); setPeriod('day'); }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 920, alignSelf: 'center', gap: Space.lg, padding: Space.lg, paddingBottom: 126 },
  card: { padding: Space.lg, gap: Space.md },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm },
  choice: { minHeight: 40, maxWidth: '100%', paddingHorizontal: Space.md, paddingVertical: Space.sm,
    borderRadius: Radius.lg, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  arrow: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  center: { textAlign: 'center', flex: 1 },
  grow: { flex: 1 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.lg, alignItems: 'flex-start' },
  chart: { flexBasis: 310, flexGrow: 1, flexShrink: 1 },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, borderRadius: Radius.lg, padding: Space.lg },
  metric: { flex: 1, minWidth: 80, gap: Space.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: Space.xs },
  bar: { gap: 6, paddingVertical: Space.xs, minHeight: 44 },
  track: { height: 8, borderRadius: Radius.full },
  numeric: { width: '22%', textAlign: 'right' },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Space.md },
});
