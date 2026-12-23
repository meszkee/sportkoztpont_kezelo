import { Ionicons } from '@expo/vector-icons';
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
  IOSType,
  Radius,
  ROLE_LABELS,
  Space,
} from '@/constants/designSystem';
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
  const [showAllHistory, setShowAllHistory] = useState(false);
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

  const visibleHistory = showAllHistory
    ? currentUser.pointHistory
    : currentUser.pointHistory.slice(0, 5);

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

          {/* Clean Photo-Free Member Card */}
          <IOSGroupedCard>
            <View style={styles.userRow}>
              <View style={[styles.avatar, { backgroundColor: palette.primarySoft }]}>
                <Text style={[styles.avatarText, { color: palette.primaryText }]}>{initials}</Text>
              </View>
              <View style={styles.userInfo}>
                <Text style={[IOSType.title3, { color: palette.text }]} numberOfLines={1}>
                  {currentUser.name}
                </Text>
                <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                  {currentUser.email}
                </Text>
                <View style={[styles.roleChip, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.roleChipText, { color: palette.textSecondary }]}>
                    {ROLE_LABELS[currentUser.role]}
                  </Text>
                </View>
              </View>
            </View>

            <IOSSeparator inset={Space.md} />

            <View style={styles.scoreSection}>
              <View style={styles.scoreHeader}>
                <Text style={[IOSType.subhead, { color: palette.textSecondary, fontWeight: '600' }]}>
                  Megbízhatósági pontszám
                </Text>
                <Text
                  style={[
                    styles.scoreBig,
                    IOSType.tabular,
                    { color: isRestricted ? palette.warning : palette.primaryText },
                  ]}>
                  {currentUser.reliabilityPoints}
                  <Text style={[styles.scoreMax, { color: palette.textMuted }]}> / {maxPoints}</Text>
                </Text>
              </View>

              <PointsMatrix
                points={currentUser.reliabilityPoints}
                threshold={threshold}
                maxPoints={maxPoints}
              />
              <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                {threshold} pont alatt egyszerre 1 aktív foglalás
              </Text>
            </View>
          </IOSGroupedCard>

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

          {/* Point History */}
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
                <>
                  {visibleHistory.map((ev, idx) => {
                    const isPos = ev.delta >= 0;
                    return (
                      <React.Fragment key={ev.id}>
                        {idx > 0 ? <IOSSeparator inset={52} /> : null}
                        <View style={styles.historyRow}>
                          <View
                            style={[
                              styles.historyIconCircle,
                              { backgroundColor: isPos ? palette.freeBg : palette.dangerSoft },
                            ]}>
                            <Ionicons
                              name={isPos ? 'arrow-up' : 'arrow-down'}
                              size={14}
                              color={isPos ? palette.freeText : palette.dangerText}
                            />
                          </View>
                          <View style={styles.historyLeft}>
                            <Text style={[IOSType.subhead, { color: palette.text, fontWeight: '500' }]}>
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
                      </React.Fragment>
                    );
                  })}

                  {currentUser.pointHistory.length > 5 ? (
                    <>
                      <IOSSeparator inset={0} />
                      <Pressable
                        onPress={() => setShowAllHistory((v) => !v)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.expandRow, { opacity: pressed ? 0.65 : 1 }]}>
                        <Text style={[IOSType.footnote, { color: palette.primaryText, fontWeight: '600' }]}>
                          {showAllHistory
                            ? 'Kevesebb mutatása'
                            : `Összes (${currentUser.pointHistory.length}) mutatása`}
                        </Text>
                      </Pressable>
                    </>
                  ) : null}
                </>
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
                                    {u.role === 'player' ? ` · ${u.reliabilityPoints} pt` : ''}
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
                                  {ROLE_LABELS[acc.role]} · {acc.email}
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
            ) : switchError ? (
              <IOSBanner tone="danger" text={switchError} />
            ) : null}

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
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: Space.lg,
    paddingBottom: 120,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    padding: Space.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 19,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  roleChip: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    marginTop: 2,
  },
  roleChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  scoreSection: {
    padding: Space.md,
    gap: Space.sm,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  scoreBig: {
    fontFamily: Fonts.serif,
    fontSize: 28,
    lineHeight: 30,
  },
  scoreMax: {
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
  emptyHistory: {
    padding: Space.lg,
    alignItems: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    gap: Space.sm + 2,
  },
  historyIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  historyLeft: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  historyDelta: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 0,
  },
  expandRow: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountSection: {
    gap: Space.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    minHeight: 52,
    gap: Space.md,
  },
  switchInfo: {
    flex: 1,
    gap: 1,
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
