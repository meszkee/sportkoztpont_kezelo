import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { FadeSlideIn } from '@/components/glass/GlassPrimitives';
import { NightBackground } from '@/components/night/NightBackground';
import { PointsMatrix } from '@/components/night/PointsMatrix';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSegmentedControl,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import {
  Fonts,
  getHeroScrimStyle,
  getWebBlurStyle,
  IOSType,
  Radius,
  ROLE_LABELS,
  Space,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { ThemePreference, useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { DEMO_ACCOUNTS } from '@/data/seedData';
import { checkUserBookingLimit } from '@/utils/bookingRules';

export default function ProfileScreen() {
  const { palette, isDark } = useAppPalette();
  const { width } = useWindowDimensions();
  const isCompact = width < 440;
  const {
    backendMode,
    state,
    currentUser,
    logout,
    deleteMyAccount,
    quickLoginDemo,
    refreshSupabaseData,
    resetDemoData,
    themePreference,
    setThemePreference,
  } = useAppStore();
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const showDemoSwitcher =
    backendMode === 'local' || __DEV__ || process.env.EXPO_PUBLIC_SHOW_DEMO === 'true';

  const maxPoints = state.scoringRules?.maxPoints ?? 100;
  const threshold = state.scoringRules?.restrictionThreshold ?? 50;

  if (!currentUser) return null;

  const limitCheck = checkUserBookingLimit(currentUser, state.bookings, new Date(), threshold);
  const isRestricted = currentUser.role === 'player' && currentUser.reliabilityPoints < threshold;

  const initials = currentUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark ? <NightBackground /> : null}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: isCompact ? 12 : Space.lg },
        ]}>
        <View style={styles.container}>
          <Text style={[IOSType.largeTitle, { color: palette.text }]}>Profil</Text>

          {/* Dark Glass Athlete Membership Card */}
          <FadeSlideIn duration={350}>
            <View style={[styles.memberCard, { borderColor: palette.heroBorder }]}>
              <Image
                source={SPORT_IMAGES.foci}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

              <View style={styles.userRow}>
                <View
                  style={[
                    styles.avatar,
                    isCompact && styles.avatarCompact,
                    {
                      backgroundColor: palette.darkGlassBg,
                      borderColor: palette.accent,
                    },
                  ]}>
                  <Text style={[styles.avatarText, isCompact && { fontSize: 18 }, { color: palette.accent }]}>
                    {initials}
                  </Text>
                </View>
                <View style={styles.userInfo}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {currentUser.name}
                  </Text>
                  <Text style={styles.memberMeta} numberOfLines={1}>
                    {currentUser.email}
                  </Text>
                  <View style={styles.badgesRow}>
                    <View
                      style={[
                        styles.roleChip,
                        {
                          backgroundColor: palette.darkGlassBg,
                          borderColor: palette.darkGlassBorder,
                        },
                      ]}>
                      <Text style={styles.roleChipText}>{ROLE_LABELS[currentUser.role]}</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Embedded Glass Reliability Meter */}
              <View
                style={[
                  styles.scoreGlassBox,
                  {
                    backgroundColor: palette.darkGlassBg,
                    borderColor: palette.darkGlassBorder,
                  },
                  getWebBlurStyle(18),
                ]}>
                <View style={styles.scoreHeader}>
                  <View style={styles.scoreTitleWrap}>
                    <Text style={styles.scoreLabel}>Megbízhatósági pontszám</Text>
                  </View>
                  <Text
                    style={[
                      styles.scoreBig,
                      IOSType.tabular,
                      { fontFamily: Fonts.serif, fontWeight: '400' },
                      { color: isRestricted ? palette.warning : palette.accent },
                    ]}>
                    {currentUser.reliabilityPoints}
                    <Text style={styles.scoreMax}> / {maxPoints}</Text>
                  </Text>
                </View>

                <PointsMatrix
                  points={currentUser.reliabilityPoints}
                  threshold={threshold}
                  maxPoints={maxPoints}
                />
                <Text style={styles.matrixNote}>
                  Minden pötty egy pont. {threshold} pont alatt egyszerre csak 1 aktív foglalásod lehet.
                </Text>
              </View>
            </View>
          </FadeSlideIn>

          {isRestricted ? (
            <IOSBanner
              tone="warning"
              icon="alert-circle-outline"
              text={`${threshold} pont alatt vagy: max. 1 aktív foglalás (${limitCheck.activeCount}/1).`}
            />
          ) : null}

          {/* Appearance Theme Toggle */}
          <View>
            <IOSSectionHeader title="Megjelenés" />
            <IOSSegmentedControl<ThemePreference>
              value={themePreference}
              onChange={setThemePreference}
              options={[
                { value: 'system', label: 'Rendszer' },
                { value: 'light', label: 'Világos' },
                { value: 'dark', label: 'Sötét' },
              ]}
            />
          </View>

          {/* Point History (US-01) */}
          <View>
            <IOSSectionHeader title="Pontelőzmények" />
            <IOSGroupedCard>
              {currentUser.pointHistory.length === 0 ? (
                <View style={styles.emptyHistory}>
                  <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                    Még nincs rögzített pontváltozás.
                  </Text>
                </View>
              ) : (
                currentUser.pointHistory.map((ev, idx) => {
                  const isPos = ev.delta >= 0;
                  return (
                    <React.Fragment key={ev.id}>
                      {idx > 0 ? <IOSSeparator inset={56} /> : null}
                      <FadeSlideIn delay={Math.min(idx * 40, 240)} duration={300} distance={10}>
                        <View style={styles.historyRow}>
                          <View
                            style={[
                              styles.historyIconCircle,
                              { backgroundColor: isPos ? palette.freeBg : palette.dangerSoft },
                            ]}>
                            <Ionicons
                              name={isPos ? 'arrow-up' : 'arrow-down'}
                              size={15}
                              color={isPos ? palette.freeText : palette.dangerText}
                            />
                          </View>
                          <View style={styles.historyLeft}>
                            <Text style={[IOSType.callout, { color: palette.text }]}>
                              {ev.reason}
                            </Text>
                            <Text style={[IOSType.caption, IOSType.tabular, { color: palette.textMuted }]}>
                              {new Date(ev.createdAt).toLocaleDateString('hu-HU')}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.historyDelta,
                              IOSType.tabular,
                              { color: isPos ? palette.freeText : palette.dangerText },
                            ]}>
                            {isPos ? `+${ev.delta}` : ev.delta} pt
                          </Text>
                        </View>
                      </FadeSlideIn>
                    </React.Fragment>
                  );
                })
              )}
            </IOSGroupedCard>
          </View>

          {/* Account Actions & Quick Switcher */}
          <View style={styles.accountSection}>
            {showDemoSwitcher ? (
              <>
                <IOSSectionHeader title="Fiók váltása" />
                {switchError ? <IOSBanner tone="danger" text={switchError} /> : null}
                <IOSGroupedCard>
              {backendMode === 'local'
                ? state.users
                    .filter((u) => u.emailVerified)
                    .map((u, idx) => {
                      const active = u.id === currentUser.id;
                      return (
                        <React.Fragment key={u.id}>
                          {idx > 0 ? <IOSSeparator inset={Space.md} /> : null}
                          <Pressable
                            onPress={() => {
                              setSwitchError(null);
                              quickLoginDemo(u.id);
                            }}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              styles.switchRow,
                              active && { backgroundColor: palette.primarySoft },
                              { opacity: pressed ? 0.65 : 1 },
                            ]}>
                            <View style={styles.switchInfo}>
                              <Text
                                style={[
                                  IOSType.callout,
                                  { color: palette.text, fontWeight: active ? '700' : '500' },
                                ]}>
                                {u.name}
                              </Text>
                              <Text
                                style={[
                                  IOSType.footnote,
                                  IOSType.tabular,
                                  { color: palette.textMuted },
                                ]}>
                                {ROLE_LABELS[u.role]}
                                {u.role === 'player' ? ` • ${u.reliabilityPoints} pt` : ''}
                              </Text>
                            </View>
                            {active ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={20}
                                color={palette.primaryText}
                              />
                            ) : null}
                          </Pressable>
                        </React.Fragment>
                      );
                    })
                : DEMO_ACCOUNTS.map((acc, idx) => {
                    const active = acc.email.toLowerCase() === currentUser.email.toLowerCase();
                    return (
                      <React.Fragment key={acc.id}>
                        {idx > 0 ? <IOSSeparator inset={Space.md} /> : null}
                        <Pressable
                          onPress={async () => {
                            if (active) return;
                            setSwitchError(null);
                            const res = await quickLoginDemo(acc.id);
                            if (!res.ok && res.error) {
                              setSwitchError(res.error);
                            }
                          }}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.switchRow,
                            active && { backgroundColor: palette.primarySoft },
                            { opacity: pressed ? 0.65 : 1 },
                          ]}>
                          <View style={styles.switchInfo}>
                            <Text
                              style={[
                                IOSType.callout,
                                { color: palette.text, fontWeight: active ? '700' : '500' },
                              ]}>
                              {acc.name}
                            </Text>
                            <Text
                              style={[
                                IOSType.footnote,
                                IOSType.tabular,
                                { color: palette.textMuted },
                              ]}>
                              {ROLE_LABELS[acc.role]} • {acc.email}
                            </Text>
                          </View>
                          {active ? (
                            <Ionicons
                              name="checkmark-circle"
                              size={20}
                              color={palette.primaryText}
                            />
                          ) : null}
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </IOSGroupedCard>
              </>
            ) : (
              switchError ? <IOSBanner tone="danger" text={switchError} /> : null
            )}

            <View style={[styles.footerActions, isCompact && styles.footerActionsCompact]}>
              {backendMode === 'supabase' ? (
                <IOSButton
                  label="Adatok szinkronizálása"
                  icon="sync-outline"
                  variant="secondary"
                  fullWidth={isCompact}
                  style={isCompact ? undefined : styles.flexBtn}
                  onPress={refreshSupabaseData}
                />
              ) : (
                <IOSButton
                  label="Demó adatok alaphelyzetbe"
                  icon="refresh-outline"
                  variant="secondary"
                  fullWidth={isCompact}
                  style={isCompact ? undefined : styles.flexBtn}
                  onPress={resetDemoData}
                />
              )}
              <IOSButton
                label="Kijelentkezés"
                icon="log-out-outline"
                variant="destructive"
                fullWidth={isCompact}
                style={isCompact ? undefined : styles.flexBtn}
                onPress={logout}
              />
            </View>

            {currentUser.role === 'player' ? (
              <IOSButton
                label={deleting ? 'Fiók törlése...' : 'Fiók törlése'}
                icon="trash-outline"
                variant="secondary"
                disabled={deleting}
                fullWidth
                onPress={() => {
                  const msg =
                    'Biztosan törlöd a fiókodat? A jövőbeli aktív foglalásaid és várólistás helyeid törlődnek, a profilod anonimizálásra kerül. A művelet nem vonható vissza.';
                  const runDelete = async () => {
                    setSwitchError(null);
                    setDeleting(true);
                    const res = await deleteMyAccount();
                    setDeleting(false);
                    if (!res.ok && res.error) {
                      setSwitchError(res.error);
                    }
                  };
                  if (Platform.OS === 'web') {
                    if (typeof window !== 'undefined' && window.confirm(msg)) {
                      runDelete();
                    }
                    return;
                  }
                  Alert.alert('Fiók törlése', msg, [
                    { text: 'Mégsem', style: 'cancel' },
                    { text: 'Törlés', style: 'destructive', onPress: runDelete },
                  ]);
                }}
              />
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  matrixNote: {
    marginTop: 10,
    fontFamily: Fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: '#A9B3CF',
  },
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
    gap: Space.lg,
  },
  memberCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.md,
    gap: Space.md,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCompact: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarText: {
    fontSize: 21,
    fontWeight: '800',
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  memberName: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  memberMeta: {
    color: 'rgba(255, 255, 255, 0.80)',
    fontSize: 12,
    fontWeight: '500',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.xs,
    marginTop: 4,
  },
  roleChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  roleChipText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  scoreGlassBox: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Space.md,
    gap: Space.sm,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  scoreTitleWrap: {
    flex: 1,
    gap: 2,
  },
  scoreLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  scoreSub: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 11,
    fontWeight: '500',
  },
  scoreBig: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  scoreMax: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 13,
    fontWeight: '600',
  },
  progressTrack: {
    height: 9,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    overflow: 'hidden',
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    borderRadius: 5,
  },
  thresholdMark: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  emptyHistory: {
    padding: Space.lg,
    alignItems: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Space.md,
    paddingVertical: 12,
    gap: Space.md,
  },
  historyIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyLeft: {
    flex: 1,
    gap: 2,
  },
  historyDelta: {
    fontSize: 14,
    fontWeight: '700',
  },
  accountSection: {
    gap: Space.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.md,
    paddingVertical: 12,
    minHeight: 54,
    gap: Space.md,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  footerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  footerActionsCompact: {
    flexDirection: 'column',
  },
  flexBtn: {
    flex: 1,
    minWidth: 180,
  },
});
