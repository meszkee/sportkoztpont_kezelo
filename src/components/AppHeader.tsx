import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IOSGroupedCard, IOSSeparator, IOSSheetHeader } from '@/components/ios/IOSPrimitives';
import { getWebBlurStyle, IOSType, Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const { palette } = useAppPalette();
  const {
    state,
    currentUser,
    userNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);

  const topPad = Platform.OS === 'web' ? 10 : Math.max(insets.top, Space.sm);
  const isRestricted = currentUser?.role === 'player' && currentUser.reliabilityPoints < 50;

  return (
    <>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad,
            backgroundColor: palette.chromeBg,
            borderBottomColor: palette.separator,
          },
          getWebBlurStyle(),
        ]}>
        <View style={styles.inner}>
          <View style={styles.brandRow}>
            <View style={[styles.logoMark, { backgroundColor: palette.primary }]}>
              <Ionicons name="tennisball" size={16} color={palette.onPrimary} />
            </View>
            <View style={styles.brandTextWrap}>
              <Text style={[styles.brandName, { color: palette.text }]} numberOfLines={1}>
                PályaPont
              </Text>
              <Text style={[styles.centerName, { color: palette.textMuted }]} numberOfLines={1}>
                {state.center.name}
              </Text>
            </View>
          </View>

          {currentUser ? (
            <View style={styles.rightActions}>
              <View style={[styles.rolePill, { backgroundColor: palette.surfaceSubtle }]}>
                <Text style={[styles.roleText, { color: palette.textSecondary }]}>
                  {ROLE_LABELS[currentUser.role]}
                </Text>
                {currentUser.role === 'player' ? (
                  <View
                    style={[
                      styles.pointBadge,
                      {
                        backgroundColor: isRestricted ? palette.warningSoft : palette.primarySoft,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.pointBadgeText,
                        IOSType.tabular,
                        { color: isRestricted ? palette.closedText : palette.primaryText },
                      ]}>
                      {currentUser.reliabilityPoints} pt
                    </Text>
                  </View>
                ) : null}
              </View>

              <Pressable
                onPress={() => setNotifOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Értesítések megnyitása, ${unreadNotificationsCount} olvasatlan`}
                style={({ pressed }) => [
                  styles.bellBtn,
                  {
                    backgroundColor: palette.surfaceSubtle,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}>
                <Ionicons
                  name={unreadNotificationsCount > 0 ? 'notifications' : 'notifications-outline'}
                  size={19}
                  color={unreadNotificationsCount > 0 ? palette.primary : palette.text}
                />
                {unreadNotificationsCount > 0 ? (
                  <View style={[styles.unreadDot, { backgroundColor: palette.danger }]}>
                    <Text style={[styles.unreadText, IOSType.tabular]}>
                      {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
    paddingHorizontal: Space.lg,
  },
  inner: {
    maxWidth: 1000,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  logoMark: {
    width: 30,
    height: 30,
    borderRadius: Radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTextWrap: {
    flexShrink: 1,
  },
  brandName: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  centerName: {
    fontSize: 12,
    fontWeight: '400',
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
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
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 10,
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
