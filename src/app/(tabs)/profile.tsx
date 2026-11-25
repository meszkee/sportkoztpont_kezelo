import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { IOSType, Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { checkUserBookingLimit } from '@/utils/bookingRules';

export default function ProfileScreen() {
  const { palette } = useAppPalette();
  const {
    backendMode,
    state,
    currentUser,
    logout,
    quickLoginDemo,
    refreshSupabaseData,
    resetDemoData,
  } = useAppStore();

  if (!currentUser) return null;

  const limitCheck = checkUserBookingLimit(currentUser, state.bookings);
  const scorePct = Math.max(0, Math.min(100, currentUser.reliabilityPoints));
  const isRestricted = currentUser.role === 'player' && currentUser.reliabilityPoints < 50;

  const initials = currentUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.canvas }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={styles.container}>
        <Text style={[IOSType.largeTitle, { color: palette.text }]}>Profil</Text>

        {/* Apple ID-style User Summary */}
        <IOSGroupedCard style={styles.card}>
          <View style={styles.userRow}>
            <View style={[styles.avatar, { backgroundColor: palette.primarySoft }]}>
              <Text style={[styles.avatarText, { color: palette.primaryText }]}>{initials}</Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={[IOSType.title3, { color: palette.text }]}>{currentUser.name}</Text>
              <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                {currentUser.email} • {currentUser.phone}
              </Text>
              <View style={styles.badgesRow}>
                <View style={[styles.badge, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.badgeText, { color: palette.textSecondary }]}>
                    {ROLE_LABELS[currentUser.role]}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: palette.freeBg }]}>
                  <Ionicons name="checkmark-circle" size={13} color={palette.freeText} />
                  <Text style={[styles.badgeText, { color: palette.freeText }]}>
                    Megerősített e-mail
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </IOSGroupedCard>

        {/* Apple Health-style Reliability Score Card (US-01) */}
        <View>
          <IOSSectionHeader title="Megbízhatóság" />
          <IOSGroupedCard style={styles.card}>
            <View style={styles.scoreHeader}>
              <View style={styles.scoreTitleWrap}>
                <Text style={[IOSType.headline, { color: palette.text }]}>
                  Megbízhatósági pontszám
                </Text>
                <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                  Új játékos 100 ponttal indul • max. 100 pont
                </Text>
              </View>
              <Text
                style={[
                  styles.scoreBig,
                  IOSType.tabular,
                  { color: isRestricted ? palette.closedText : palette.primaryText },
                ]}>
                {currentUser.reliabilityPoints}
                <Text style={[styles.scoreMax, { color: palette.textMuted }]}> / 100</Text>
              </Text>
            </View>

            <View style={[styles.progressTrack, { backgroundColor: palette.surfaceSubtle }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${scorePct}%`,
                    backgroundColor: isRestricted ? palette.warning : palette.success,
                  },
                ]}
              />
              <View
                style={[
                  styles.thresholdMark,
                  { backgroundColor: palette.surface },
                ]}
              />
            </View>

            <IOSBanner
              tone={isRestricted ? 'warning' : 'success'}
              icon={isRestricted ? 'alert-circle-outline' : 'shield-checkmark-outline'}
              text={
                isRestricted
                  ? `50 pont alatt vagy: egyszerre legfeljebb 1 aktív foglalásod lehet (aktív: ${limitCheck.activeCount}/1).`
                  : 'Korlátozás nélküli foglalási státusz (50 pont felett).'
              }
            />
          </IOSGroupedCard>
        </View>

        {/* Point History (US-01) */}
        <View>
          <IOSSectionHeader
            title="Pontváltozások listája"
            rightLabel={`${currentUser.pointHistory.length} bejegyzés`}
          />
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
                    {idx > 0 ? <IOSSeparator inset={60} /> : null}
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
                        <Text style={[IOSType.callout, { color: palette.text }]}>{ev.reason}</Text>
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
              })
            )}
          </IOSGroupedCard>
        </View>

        {/* Backend Mode + Demo Switcher + Logout */}
        <View style={styles.accountSection}>
          <IOSSectionHeader
            title={backendMode === 'supabase' ? 'Kapcsolat és fiók' : 'Fiók váltása (Helyi demó)'}
            rightLabel={backendMode === 'supabase' ? 'Élő Supabase' : 'Helyi tároló'}
          />
          <IOSGroupedCard>
            {backendMode === 'local' ? (
              state.users
                .filter((u) => u.emailVerified)
                .map((u, idx) => {
                  const active = u.id === currentUser.id;
                  return (
                    <React.Fragment key={u.id}>
                      {idx > 0 ? <IOSSeparator inset={Space.lg} /> : null}
                      <Pressable
                        onPress={() => quickLoginDemo(u.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.switchRow,
                          { opacity: pressed ? 0.65 : 1 },
                        ]}>
                        <View style={styles.switchInfo}>
                          <Text style={[IOSType.callout, { color: palette.text }]}>{u.name}</Text>
                          <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
                            {ROLE_LABELS[u.role]}
                            {u.role === 'player' ? ` • ${u.reliabilityPoints} pt` : ''}
                          </Text>
                        </View>
                        {active ? (
                          <Ionicons name="checkmark" size={20} color={palette.primary} />
                        ) : null}
                      </Pressable>
                    </React.Fragment>
                  );
                })
            ) : (
              <View style={styles.supabaseStatusRow}>
                <View style={[styles.statusDot, { backgroundColor: palette.freeDot }]} />
                <Text style={[IOSType.callout, { color: palette.text }]}>
                  Élő Supabase kapcsolat aktív
                </Text>
              </View>
            )}
          </IOSGroupedCard>

          <View style={styles.footerActions}>
            {backendMode === 'supabase' ? (
              <IOSButton
                label="Adatok szinkronizálása"
                icon="sync-outline"
                variant="secondary"
                style={styles.flexBtn}
                onPress={refreshSupabaseData}
              />
            ) : (
              <IOSButton
                label="Demó adatok alaphelyzetbe"
                icon="refresh-outline"
                variant="secondary"
                style={styles.flexBtn}
                onPress={resetDemoData}
              />
            )}
            <IOSButton
              label="Kijelentkezés"
              icon="log-out-outline"
              variant="destructive"
              style={styles.flexBtn}
              onPress={logout}
            />
          </View>
        </View>
      </View>
    </ScrollView>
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
    gap: Space.xl,
  },
  card: {
    padding: Space.lg,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 21,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
    gap: 4,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.xs,
    marginTop: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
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
  scoreBig: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  scoreMax: {
    fontSize: 15,
    fontWeight: '500',
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  thresholdMark: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 2,
    opacity: 0.7,
  },
  emptyHistory: {
    padding: Space.lg,
    alignItems: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Space.lg,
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
    fontSize: 15,
    fontWeight: '700',
  },
  accountSection: {
    gap: Space.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: 12,
    minHeight: 54,
    gap: Space.md,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  supabaseStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Space.lg,
    gap: Space.sm,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  footerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  flexBtn: {
    flex: 1,
    minWidth: 180,
  },
});
