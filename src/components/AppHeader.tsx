import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  Avatar,
  BrandMark,
  CircleIconButton,
  IOSGroupedCard,
  IOSSeparator,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { getCardShadow, IOSType, Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

function getGreeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return 'Jó éjszakát,';
  if (h < 10) return 'Jó reggelt,';
  if (h < 18) return 'Szia,';
  return 'Jó estét,';
}

/** Hungarian names are "Family Given" – show the given name. */
function getGivenName(fullName: string): string {
  const parts = fullName.replace(/^Dr\.\s*/i, '').trim().split(/\s+/);
  return parts[parts.length - 1] ?? fullName;
}

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const { palette, isDark } = useAppPalette();
  const {
    state,
    currentUser,
    userNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);

  const topPad = Platform.OS === 'web' ? Space.md : Math.max(insets.top, Space.sm);
  const isRestricted = currentUser?.role === 'player' && currentUser.reliabilityPoints < 50;

  return (
    <>
      <View style={[styles.header, { paddingTop: topPad, backgroundColor: palette.canvas }]}>
        <View style={styles.inner}>
          {currentUser ? (
            <View style={styles.greetingWrap}>
              <Text style={[styles.greeting, { color: palette.text }]} numberOfLines={1}>
                {getGreeting()}{' '}
                <Text style={styles.greetingName}>{getGivenName(currentUser.name)}!</Text>
              </Text>
              <View style={styles.subRow}>
                <Text style={[styles.centerName, { color: palette.textMuted }]} numberOfLines={1}>
                  {ROLE_LABELS[currentUser.role]} • {state.center.name}
                </Text>
                {currentUser.role === 'player' ? (
                  <View
                    style={[
                      styles.pointBadge,
                      { backgroundColor: isRestricted ? palette.warningSoft : palette.accentSoft },
                    ]}>
                    <Text
                      style={[
                        styles.pointBadgeText,
                        IOSType.tabular,
                        { color: isRestricted ? palette.closedText : palette.ownText },
                      ]}>
                      {currentUser.reliabilityPoints} pt
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.brandRow}>
              <BrandMark size={32} />
              <Text style={[styles.brandName, { color: palette.text }]}>PályaPont</Text>
            </View>
          )}

          {currentUser ? (
            <View
              style={[
                styles.actionsPill,
                { backgroundColor: palette.surfaceElevated },
                getCardShadow(isDark),
              ]}>
              <CircleIconButton
                icon={unreadNotificationsCount > 0 ? 'notifications' : 'notifications-outline'}
                accessibilityLabel={`Értesítések megnyitása, ${unreadNotificationsCount} olvasatlan`}
                onPress={() => setNotifOpen(true)}
                badge={
                  unreadNotificationsCount > 0
                    ? unreadNotificationsCount > 9
                      ? '9+'
                      : String(unreadNotificationsCount)
                    : null
                }
              />
              <Avatar name={currentUser.name} size={44} />
            </View>
          ) : null}
        </View>
      </View>

      <Modal
        visible={notifOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setNotifOpen(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: palette.scrim }]}>
          <View style={[styles.modalSheet, { backgroundColor: palette.canvas }]}>
            <View style={{ backgroundColor: palette.surface }}>
              <IOSSheetHeader
                title="Értesítések"
                subtitle="Alkalmazáson belüli közlemények"
                leftLabel="Bezárás"
                onClose={() => setNotifOpen(false)}
                rightAction={
                  unreadNotificationsCount > 0 ? (
                    <Pressable
                      onPress={markAllNotificationsRead}
                      hitSlop={8}
                      accessibilityRole="button"
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                      <Text style={[styles.markAllText, { color: palette.primary }]}>
                        Mind olvasott
                      </Text>
                    </Pressable>
                  ) : undefined
                }
              />
            </View>

            <ScrollView contentContainerStyle={styles.notifList}>
              {userNotifications.length === 0 ? (
                <IOSGroupedCard style={styles.emptyCard}>
                  <View style={[styles.emptyIconCircle, { backgroundColor: palette.surfaceSubtle }]}>
                    <Ionicons
                      name="notifications-off-outline"
                      size={28}
                      color={palette.textMuted}
                    />
                  </View>
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    Nincs új értesítés
                  </Text>
                  <Text style={[styles.emptyBody, { color: palette.textMuted }]}>
                    A foglalásokkal és pályalezárásokkal kapcsolatos értesítések itt jelennek meg.
                  </Text>
                </IOSGroupedCard>
              ) : (
                <IOSGroupedCard>
                  {userNotifications.map((notif, idx) => {
                    const iconName =
                      notif.type === 'warning'
                        ? 'warning'
                        : notif.type === 'success'
                          ? 'checkmark-circle'
                          : 'information-circle';
                    const iconColor =
                      notif.type === 'warning'
                        ? palette.warning
                        : notif.type === 'success'
                          ? palette.success
                          : palette.primary;
                    const iconBg =
                      notif.type === 'warning'
                        ? palette.warningSoft
                        : notif.type === 'success'
                          ? palette.successSoft
                          : palette.primarySoft;

                    return (
                      <React.Fragment key={notif.id}>
                        {idx > 0 ? <IOSSeparator inset={60} /> : null}
                        <Pressable
                          onPress={() => markNotificationRead(notif.id)}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.notifRow,
                            { opacity: pressed ? 0.72 : 1 },
                          ]}>
                          <View style={[styles.notifIconCircle, { backgroundColor: iconBg }]}>
                            <Ionicons name={iconName} size={18} color={iconColor} />
                          </View>
                          <View style={styles.notifBody}>
                            <View style={styles.notifTitleRow}>
                              <Text
                                style={[
                                  styles.notifTitle,
                                  {
                                    color: palette.text,
                                    fontWeight: notif.read ? '500' : '700',
                                  },
                                ]}>
                                {notif.title}
                              </Text>
                              {!notif.read ? (
                                <View style={[styles.newPill, { backgroundColor: palette.primary }]} />
                              ) : null}
                            </View>
                            <Text style={[styles.notifMsg, { color: palette.textSecondary }]}>
                              {notif.message}
                            </Text>
                            <Text style={[styles.notifTime, IOSType.tabular, { color: palette.textMuted }]}>
                              {new Date(notif.createdAt).toLocaleString('hu-HU', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </Text>
                          </View>
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </IOSGroupedCard>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingBottom: Space.sm,
    paddingHorizontal: Space.lg,
  },
  inner: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  greetingWrap: {
    flexShrink: 1,
    gap: 2,
  },
  greeting: {
    fontSize: 19,
    fontWeight: '300',
    letterSpacing: -0.4,
  },
  greetingName: {
    fontWeight: '600',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  brandName: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  centerName: {
    fontSize: 13,
    fontWeight: '400',
    flexShrink: 1,
  },
  actionsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 4,
    borderRadius: Radius.full,
  },
  pointBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  pointBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '84%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  markAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  notifList: {
    padding: Space.lg,
    paddingBottom: Space.xxl,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: Space.xxl,
    paddingHorizontal: Space.xl,
    gap: Space.sm,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Space.xs,
  },
  emptyBody: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 20,
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: Space.lg,
    paddingVertical: 14,
    gap: Space.md,
  },
  notifIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  notifBody: {
    flex: 1,
    gap: 3,
  },
  notifTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  notifTitle: {
    fontSize: 15,
    flex: 1,
    letterSpacing: -0.2,
  },
  newPill: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  notifMsg: {
    fontSize: 14,
    lineHeight: 19,
  },
  notifTime: {
    fontSize: 12,
    marginTop: 2,
  },
});
