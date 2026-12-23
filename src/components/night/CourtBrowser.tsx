import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { SportIcon } from '@/components/SportIcon';
import { Fonts, getCardShadow, getGlowStyle, Glow, SPORT_META } from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette } from '@/context/AppStoreContext';
import { Court, SportType } from '@/types/domain';
import { formatCurrency } from '@/utils/bookingRules';

type Filter = 'all' | SportType;

type Props = {
  courts: Court[];
  sports: SportType[];
  sportFilter: Filter;
  onFilter: (f: Filter) => void;
  freeHours: Record<string, number[]>;
  onOpen: (courtId: string) => void;
  dateLabel: string;
  nextBooking?: { label: string; time: string } | null;
  onOpenBookings?: () => void;
};

const GAP = 12;

/** „Hol játszol ma?” – sportág-szűrő, lapozható pályakártyák, következő foglalás. */
export function CourtBrowser({
  courts,
  sports,
  sportFilter,
  onFilter,
  freeHours,
  onOpen,
  dateLabel,
  nextBooking,
  onOpenBookings,
}: Props) {
  const { palette, isDark } = useAppPalette();
  const { width } = useWindowDimensions();
  const cardW = Math.min(320, Math.round(Math.min(width, 520) * 0.78));
  const [idx, setIdx] = useState(0);

  const filterOnIcon = isDark ? Glow.icon : palette.onPrimary;
  const filterOffIcon = isDark ? '#8D98B8' : palette.textSecondary;
  const filterOnStyle = isDark
    ? [styles.filterOn, getGlowStyle()]
    : [styles.filterOn, { backgroundColor: palette.primary, borderColor: palette.primary }];
  const filterOffStyle = isDark
    ? styles.filterOff
    : [styles.filterOff, { backgroundColor: '#FFFFFF', borderColor: palette.border }];

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (cardW + GAP));
    if (i !== idx) setIdx(Math.max(0, Math.min(courts.length - 1, i)));
  };

  const filters: Filter[] = ['all', ...sports];

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[styles.date, !isDark && { color: palette.textMuted }]}>{dateLabel}</Text>
        <Text style={[styles.title, !isDark && { color: palette.text }]} accessibilityRole="header">
          Hol játszol ma?
        </Text>
      </View>

      <View style={styles.filters} accessibilityRole="tablist">
        {filters.map((f) => {
          const on = f === sportFilter;
          const label = f === 'all' ? 'Összes' : SPORT_META[f].label;
          const icon =
            f === 'all' ? (
              <Ionicons name="grid-outline" size={20} color={on ? filterOnIcon : filterOffIcon} />
            ) : (
              <SportIcon sport={f} size={20} color={on ? filterOnIcon : filterOffIcon} />
            );
          return (
            <Pressable
              key={f}
              onPress={() => onFilter(f)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              style={on ? filterOnStyle : filterOffStyle}>
              {icon}
              {on ? (
                <Text style={[styles.filterLabel, !isDark && { color: palette.onPrimary }]}>
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {courts.length === 0 ? (
        <View
          style={[
            styles.empty,
            !isDark && { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: palette.border },
          ]}>
          <Text style={[styles.emptyTitle, !isDark && { color: palette.text }]}>
            Nincs ilyen sportágú pálya
          </Text>
          <Text style={[styles.emptyText, !isDark && { color: palette.textMuted }]}>
            Válassz másik sportágat a fenti szűrőben.
          </Text>
        </View>
      ) : (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + GAP}
            decelerationRate="fast"
            onScroll={onScroll}
            scrollEventThrottle={32}
            contentContainerStyle={styles.track}>
            {courts.map((c, i) => {
              const hours = freeHours[c.id] ?? [];
              return (
                <View
                  key={c.id}
                  style={[styles.card, { width: cardW, opacity: i === idx ? 1 : 0.6 }]}>
                  <Image source={SPORT_IMAGES[c.sport]} style={StyleSheet.absoluteFill} contentFit="cover" />
                  <LinearGradient
                    colors={['rgba(7,11,20,0.25)', 'rgba(7,11,20,0)', 'rgba(7,11,20,0.94)']}
                    locations={[0, 0.3, 0.78]}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.cardInner}>
                    <View style={styles.cardTop}>
                      <View style={styles.sportChip}>
                        <Text style={styles.sportChipText}>{SPORT_META[c.sport].label}</Text>
                      </View>
                      <View style={[styles.freeChip, hours.length === 0 && styles.freeChipEmpty]}>
                        <Text style={[styles.freeChipText, hours.length === 0 && { color: '#A9B3CF' }]}>
                          {hours.length > 0 ? `${hours.length} szabad óra` : 'Ma telt ház'}
                        </Text>
                      </View>
                    </View>

                    <Pressable
                      onPress={() => onOpen(c.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${c.name} megnyitása`}
                      style={styles.nameRow}>
                      <View style={styles.flexShrink}>
                        <Text style={styles.name} numberOfLines={2}>
                          {c.name}
                        </Text>
                        <Text style={styles.meta}>
                          {formatCurrency(c.hourlyRate)}/óra, fizetés a helyszínen
                        </Text>
                      </View>
                      <View style={styles.arrow}>
                        <Ionicons name="arrow-forward" size={18} color="#EEF2FF" />
                      </View>
                    </Pressable>

                    <View style={styles.times}>
                      {hours.length > 0 ? (
                        hours.slice(0, 3).map((h) => (
                          <Pressable
                            key={h}
                            onPress={() => onOpen(c.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`${c.name}, ${h}:00 foglalása`}
                            style={styles.timeChip}>
                            <Text style={styles.timeText}>{`${h}:00`}</Text>
                          </Pressable>
                        ))
                      ) : (
                        <View style={[styles.timeChip, styles.timeChipEmpty]}>
                          <Text style={styles.timeEmpty}>Nézd meg a következő napokat</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.dots}>
            {courts.map((c, i) => (
              <View
                key={c.id}
                style={[
                  styles.dot,
                  !isDark && { backgroundColor: 'rgba(15,23,42,0.18)' },
                  i === idx && [styles.dotOn, !isDark && { backgroundColor: palette.primary }],
                ]}
              />
            ))}
          </View>
        </>
      )}

      {nextBooking ? (
        <Pressable
          onPress={onOpenBookings}
          accessibilityRole="button"
          accessibilityLabel={`Következő foglalásod: ${nextBooking.label}, ${nextBooking.time}`}
          style={[
            styles.next,
            !isDark && [
              { backgroundColor: '#FFFFFF', borderColor: palette.border },
              getCardShadow(false),
            ],
          ]}>
          <View style={styles.nextDot} />
          <View style={[styles.flexShrink, { flex: 1 }]}>
            <Text style={[styles.nextCaption, !isDark && { color: palette.textMuted }]}>
              Következő foglalásod
            </Text>
            <Text
              style={[styles.nextLabel, !isDark && { color: palette.text }]}
              numberOfLines={1}>
              {nextBooking.label}
            </Text>
          </View>
          <Text style={[styles.nextTime, !isDark && { color: palette.text }]}>
            {nextBooking.time}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14, paddingBottom: 8 },
  flexShrink: { flexShrink: 1 },
  head: { gap: 4, paddingTop: 8 },
  date: { fontFamily: Fonts.regular, fontSize: 13, color: '#9AA8C7' },
  title: { fontFamily: Fonts.light, fontSize: 38, lineHeight: 42, letterSpacing: -1, color: '#EEF2FF' },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  filterOn: {
    height: 46,
    paddingLeft: 14,
    paddingRight: 18,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: Glow.border,
    backgroundColor: Glow.fill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterOff: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterLabel: { fontFamily: Fonts.medium, fontSize: 14, color: '#FFFFFF' },
  track: { gap: GAP, paddingRight: 24 },
  card: {
    height: 330,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: '#121A2B',
  },
  cardInner: { flex: 1, padding: 16 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sportChip: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(7,11,20,0.6)',
    justifyContent: 'center',
  },
  sportChipText: { fontFamily: Fonts.semibold, fontSize: 12, color: '#D6DEF0' },
  freeChip: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#FF8A2A',
    justifyContent: 'center',
  },
  freeChipEmpty: { backgroundColor: 'rgba(7,11,20,0.6)' },
  freeChipText: { fontFamily: Fonts.bold, fontSize: 12, color: '#1A0E03' },
  nameRow: { marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: Fonts.medium, fontSize: 24, lineHeight: 28, letterSpacing: -0.4, color: '#EEF2FF' },
  meta: { fontFamily: Fonts.regular, fontSize: 12, color: '#A9B3CF', marginTop: 2 },
  arrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(238,242,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  times: { flexDirection: 'row', gap: 6, marginTop: 12 },
  timeChip: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeChipEmpty: { backgroundColor: 'rgba(255,255,255,0.05)' },
  timeText: { fontFamily: Fonts.serif, fontSize: 22, color: '#EEF2FF' },
  timeEmpty: { fontFamily: Fonts.regular, fontSize: 13, color: '#A9B3CF' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(238,242,255,0.3)' },
  dotOn: { width: 22, backgroundColor: '#EEF2FF' },
  empty: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontFamily: Fonts.semibold, fontSize: 16, color: '#EEF2FF' },
  emptyText: { fontFamily: Fonts.regular, fontSize: 13, color: '#8D98B8' },
  next: {
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 18,
    paddingRight: 16,
  },
  nextDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF8A2A' },
  nextCaption: { fontFamily: Fonts.regular, fontSize: 12, color: '#9AA8C7' },
  nextLabel: { fontFamily: Fonts.semibold, fontSize: 14, color: '#EEF2FF' },
  nextTime: { fontFamily: Fonts.serif, fontSize: 28, color: '#EEF2FF' },
});
