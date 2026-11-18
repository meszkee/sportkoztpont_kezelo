import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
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

  const topPad = Platform.OS === 'web' ? Space.md : Math.max(insets.top, Space.sm);

  return (
    <>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad,
            backgroundColor: palette.surface,
            borderBottomColor: palette.border,
          },
        ]}>
        <View style={styles.inner}>
          <View style={styles.brandRow}>
            <View style={[styles.logoMark, { backgroundColor: palette.primary }]}>
              <Ionicons name="tennisball-outline" size={18} color={palette.onPrimary} />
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

          {currentUser && (
            <View style={styles.rightActions}>
              <View
                style={[
                  styles.rolePill,
                  { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}>
                <Text style={[styles.roleText, { color: palette.textSecondary }]}>
                  {ROLE_LABELS[currentUser.role]}
                </Text>
                {currentUser.role === 'player' && (
                  <View
                    style={[
                      styles.pointBadge,
                      {
                        backgroundColor:
                          currentUser.reliabilityPoints < 50
                            ? palette.warningSoft
                            : palette.primarySoft,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.pointBadgeText,
                        {
                          color:
                            currentUser.reliabilityPoints < 50
                              ? palette.warning
                              : palette.primaryText,
                        },
                      ]}>
                      {currentUser.reliabilityPoints} pt
                    </Text>
                  </View>
                )}
              </View>

              <Pressable
                onPress={() => setNotifOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Értesítések megnyitása, ${unreadNotificationsCount} olvasatlan`}
                style={({ pressed }) => [
                  styles.bellBtn,
                  {
                    backgroundColor: palette.surfaceSubtle,
                    borderColor: palette.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}>
                <Ionicons name="notifications-outline" size={20} color={palette.text} />
                {unreadNotificationsCount > 0 && (
                  <View style={[styles.unreadDot, { backgroundColor: palette.danger }]}>
                    <Text style={styles.unreadText}>
                      {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
          )}
        </View>
      </View>

      <Modal
        visible={notifOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setNotifOpen(false)}>
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}>
            <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
              <View>
                <Text style={[styles.modalTitle, { color: palette.text }]}>Értesítési központ</Text>
                <Text style={[styles.modalSub, { color: palette.textMuted }]}>
                  Alkalmazáson belüli értesítések
                </Text>
              </View>
              <View style={styles.modalHeaderActions}>
                {unreadNotificationsCount > 0 && (
                  <Pressable
                    onPress={markAllNotificationsRead}
                    style={({ pressed }) => [
                      styles.markAllBtn,
                      { backgroundColor: palette.primarySoft, opacity: pressed ? 0.75 : 1 },
                    ]}>
                    <Text style={[styles.markAllText, { color: palette.primaryText }]}>
                      Mind olvasott
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => setNotifOpen(false)}
                  accessibilityLabel="Bezárás"
                  style={styles.closeBtn}>
                  <Ionicons name="close" size={22} color={palette.text} />
                </Pressable>
              </View>
            </View>

            <ScrollView contentContainerStyle={styles.notifList}>
              {userNotifications.length === 0 ? (
                <View style={styles.emptyWrap}>
                  <Ionicons
                    name="notifications-off-outline"
                    size={36}
                    color={palette.textMuted}
                  />
                  <Text style={[styles.emptyTitle, { color: palette.text }]}>
                    Nincs új értesítés
                  </Text>
                  <Text style={[styles.emptyBody, { color: palette.textMuted }]}>
                    A foglalásokkal és pályalezárásokkal kapcsolatos hírek itt jelennek meg.
                  </Text>
                </View>
              ) : (
                userNotifications.map((notif) => {
                  const iconName =
                    notif.type === 'warning'
                      ? 'warning-outline'
                      : notif.type === 'success'
                        ? 'checkmark-circle-outline'
                        : 'information-circle-outline';
                  const iconColor =
                    notif.type === 'warning'
                      ? palette.warning
                      : notif.type === 'success'
                        ? palette.success
                        : palette.primary;

                  return (
                    <Pressable
                      key={notif.id}
                      onPress={() => markNotificationRead(notif.id)}
                      style={[
                        styles.notifCard,
                        {
                          backgroundColor: notif.read ? palette.surface : palette.surfaceSubtle,
                          borderColor: notif.read ? palette.border : palette.primary,
                        },
                      ]}>
                      <Ionicons name={iconName} size={20} color={iconColor} style={styles.notifIcon} />
                      <View style={styles.notifBody}>
                        <View style={styles.notifTitleRow}>
                          <Text style={[styles.notifTitle, { color: palette.text }]}>
                            {notif.title}
                          </Text>
                          {!notif.read && (
                            <View style={[styles.newPill, { backgroundColor: palette.primary }]} />
                          )}
                        </View>
                        <Text style={[styles.notifMsg, { color: palette.textSecondary }]}>
                          {notif.message}
                        </Text>
                        <Text style={[styles.notifTime, { color: palette.textMuted }]}>
                          {new Date(notif.createdAt).toLocaleString('hu-HU', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })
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
    borderBottomWidth: 1,
    paddingBottom: Space.sm,
    paddingHorizontal: Space.lg,
  },
  inner: {
    maxWidth: 1040,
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
    gap: Space.sm,
    flexShrink: 1,
  },
  logoMark: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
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
    fontWeight: '500',
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Space.sm,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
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
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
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
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '82%',
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  modalSub: {
    fontSize: 12,
    marginTop: 2,
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  markAllBtn: {
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radius.sm,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '700',
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifList: {
    padding: Space.lg,
    gap: Space.sm,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: Space.xxl,
    gap: Space.sm,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyBody: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 280,
  },
  notifCard: {
    flexDirection: 'row',
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Space.md,
  },
  notifIcon: {
    marginTop: 2,
  },
  notifBody: {
    flex: 1,
    gap: 4,
  },
  notifTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  newPill: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  notifMsg: {
    fontSize: 13,
    lineHeight: 18,
  },
  notifTime: {
    fontSize: 11,
    marginTop: 2,
  },
});
