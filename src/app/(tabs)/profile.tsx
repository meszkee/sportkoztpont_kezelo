import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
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

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.canvas }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={styles.container}>
        {/* User Summary */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.userRow}>
            <View style={[styles.avatar, { backgroundColor: palette.primarySoft }]}>
              <Text style={[styles.avatarText, { color: palette.primaryText }]}>
                {currentUser.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </Text>
            </View>
            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: palette.text }]}>{currentUser.name}</Text>
              <Text style={[styles.userMeta, { color: palette.textSecondary }]}>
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
        </View>

        {/* Reliability Score Card (US-01) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.scoreHeader}>
            <View>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Megbízhatósági pontszám
              </Text>
              <Text style={[styles.scoreSub, { color: palette.textMuted }]}>
                Új játékos 100 ponttal indul • max. 100 pont
              </Text>
            </View>
            <Text
              style={[
                styles.scoreBig,
                { color: isRestricted ? palette.warning : palette.primaryText },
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
                  backgroundColor: isRestricted ? palette.warning : palette.primary,
                },
              ]}
            />
          </View>

          <View
            style={[
              styles.ruleNote,
              {
                backgroundColor: isRestricted ? palette.warningSoft : palette.freeBg,
                borderColor: isRestricted ? palette.closedBorder : palette.freeBorder,
              },
            ]}>
            <Ionicons
              name={isRestricted ? 'alert-circle-outline' : 'shield-checkmark-outline'}
              size={18}
              color={isRestricted ? palette.closedText : palette.freeText}
            />
            <Text
              style={[
                styles.ruleText,
                { color: isRestricted ? palette.closedText : palette.freeText },
              ]}>
              {isRestricted
                ? `50 pont alatt vagy: egyszerre legfeljebb 1 aktív foglalásod lehet (aktív: ${limitCheck.activeCount}/1).`
                : 'Korlátozás nélküli foglalási státusz (50 pont felett).'}
            </Text>
          </View>
        </View>

        {/* Point History (US-01) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Pontváltozások listája
          </Text>
          {currentUser.pointHistory.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.textMuted }]}>
              Még nincs rögzített pontváltozás.
            </Text>
          ) : (
            <View style={styles.historyList}>
              {currentUser.pointHistory.map((ev) => {
                const isPos = ev.delta >= 0;
                return (
                  <View
                    key={ev.id}
                    style={[styles.historyRow, { borderBottomColor: palette.border }]}>
                    <View style={styles.historyLeft}>
                      <Text style={[styles.historyReason, { color: palette.text }]}>
                        {ev.reason}
                      </Text>
                      <Text style={[styles.historyDate, { color: palette.textMuted }]}>
                        {new Date(ev.createdAt).toLocaleDateString('hu-HU')}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.historyDelta,
                        { color: isPos ? palette.freeText : palette.danger },
                      ]}>
                      {isPos ? `+${ev.delta}` : ev.delta} pt
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Backend Mode + Demo Switcher + Logout */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <View style={styles.scoreHeader}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              {backendMode === 'supabase' ? 'Supabase kapcsolat' : 'Fiók váltása (Helyi demó)'}
            </Text>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor:
                    backendMode === 'supabase' ? palette.freeBg : palette.surfaceSubtle,
                },
              ]}>
              <Text
                style={[
                  styles.badgeText,
                  {
                    color:
                      backendMode === 'supabase' ? palette.freeText : palette.textSecondary,
                  },
                ]}>
                {backendMode === 'supabase' ? 'Élő Supabase' : 'Helyi tároló'}
              </Text>
            </View>
          </View>

          {backendMode === 'local' && (
            <View style={styles.switcherList}>
              {state.users
                .filter((u) => u.emailVerified)
                .map((u) => {
                  const active = u.id === currentUser.id;
                  return (
                    <Pressable
                      key={u.id}
                      onPress={() => quickLoginDemo(u.id)}
                      style={[
                        styles.switchBtn,
                        {
                          backgroundColor: active ? palette.primarySoft : palette.surfaceSubtle,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.switchName,
                          { color: active ? palette.primaryText : palette.text },
                        ]}>
                        {u.name} ({ROLE_LABELS[u.role]}
                        {u.role === 'player' ? `, ${u.reliabilityPoints} pt` : ''})
                      </Text>
                      {active && (
                        <Ionicons name="checkmark-circle" size={18} color={palette.primaryText} />
                      )}
                    </Pressable>
                  );
                })}
            </View>
          )}

          <View style={styles.footerActions}>
            {backendMode === 'supabase' ? (
              <Pressable
                onPress={refreshSupabaseData}
                style={[styles.secondaryBtn, { borderColor: palette.border }]}>
                <Ionicons name="sync-outline" size={16} color={palette.text} />
                <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                  Adatok szinkronizálása
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={resetDemoData}
                style={[styles.secondaryBtn, { borderColor: palette.border }]}>
                <Ionicons name="refresh-outline" size={16} color={palette.text} />
                <Text style={[styles.secondaryBtnText, { color: palette.text }]}>
                  Demó adatok alaphelyzetbe
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={logout}
              style={[styles.logoutBtn, { backgroundColor: palette.dangerSoft }]}>
              <Ionicons name="log-out-outline" size={16} color={palette.danger} />
              <Text style={[styles.logoutText, { color: palette.danger }]}>Kijelentkezés</Text>
            </Pressable>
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
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  card: {
    padding: Space.lg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Space.md,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
  },
  userInfo: {
    flex: 1,
    gap: 4,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
  },
  userMeta: {
    fontSize: 13,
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
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  scoreSub: {
    fontSize: 12,
    marginTop: 2,
  },
  scoreBig: {
    fontSize: 26,
    fontWeight: '800',
  },
  scoreMax: {
    fontSize: 14,
    fontWeight: '600',
  },
  progressTrack: {
    height: 10,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  ruleNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  ruleText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  emptyText: {
    fontSize: 13,
  },
  historyList: {
    gap: Space.xs,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
    paddingVertical: Space.sm,
    borderBottomWidth: 1,
  },
  historyLeft: {
    flex: 1,
    gap: 2,
  },
  historyReason: {
    fontSize: 13,
    fontWeight: '600',
  },
  historyDate: {
    fontSize: 11,
  },
  historyDelta: {
    fontSize: 14,
    fontWeight: '800',
  },
  switcherList: {
    gap: Space.xs,
  },
  switchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.md,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  switchName: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerActions: {
    flexDirection: 'row',
    gap: Space.sm,
    flexWrap: 'wrap',
    marginTop: Space.xs,
  },
  secondaryBtn: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  logoutBtn: {
    flex: 1,
    minWidth: 140,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: Radius.md,
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
