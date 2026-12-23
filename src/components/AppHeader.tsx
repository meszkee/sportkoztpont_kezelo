import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable } from '@/components/glass/GlassPrimitives';
import { IOSGroupedCard, IOSSeparator, IOSSheetHeader } from '@/components/ios/IOSPrimitives';
import {
  getGlassStyle,
  getWebBlurStyle,
  Glow,
  IOSType,
  Radius,
  ROLE_LABELS,
  Space,
} from '@/constants/designSystem';
import { PalyaLogo } from '@/components/night/PalyaLogo';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const { width, height: screenHeight } = useWindowDimensions();
  const isCompact = width < 430;
  const { palette, isDark } = useAppPalette();
  const {
    backendMode,
    isOnline,
    isUsingOfflineCache,
    isOfflineCacheExpired,
    offlineCacheExpiresAt,
    pendingSyncCount,
    isSyncing,
    syncNotice,
    dismissSyncNotice,
    syncNow,
    state,
    currentUser,
    userNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    setThemePreference,
  } = useAppStore();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifExpanded, setNotifExpanded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const defaultSheetHeight = Math.round(screenHeight * 0.64);
  const expandedSheetHeight = Math.round(screenHeight * 0.92);
  const sheetHeightAnim = useRef(new Animated.Value(defaultSheetHeight)).current;
  const notifExpandedRef = useRef(false);
  const defaultSheetHeightRef = useRef(defaultSheetHeight);
  const expandedSheetHeightRef = useRef(expandedSheetHeight);

  useEffect(() => {
    notifExpandedRef.current = notifExpanded;
  }, [notifExpanded]);

  useEffect(() => {
    defaultSheetHeightRef.current = defaultSheetHeight;
    expandedSheetHeightRef.current = expandedSheetHeight;
    if (notifOpen) {
      sheetHeightAnim.setValue(notifExpandedRef.current ? expandedSheetHeight : defaultSheetHeight);
    }
  }, [defaultSheetHeight, expandedSheetHeight, notifOpen, sheetHeightAnim]);

  useEffect(() => {
    if (isOnline || !offlineCacheExpiresAt) return;
    const id = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(id);
  }, [isOnline, offlineCacheExpiresAt]);

  const sheetAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (notifOpen) {
      setNotifExpanded(false);
      notifExpandedRef.current = false;
      sheetHeightAnim.setValue(defaultSheetHeightRef.current);
      sheetAnim.setValue(0);
      Animated.spring(sheetAnim, {
        toValue: 1,
        useNativeDriver: USE_NATIVE_DRIVER,
        speed: 20,
        bounciness: 5,
      }).start();
    }
  }, [notifOpen, sheetAnim, sheetHeightAnim]);

  const animateSheetExpanded = (expand: boolean) => {
    setNotifExpanded(expand);
    notifExpandedRef.current = expand;
    Animated.spring(sheetHeightAnim, {
      toValue: expand ? expandedSheetHeightRef.current : defaultSheetHeightRef.current,
      useNativeDriver: false,
      speed: 22,
      bounciness: 4,
    }).start();
  };

  const closeNotifications = () => {
    Animated.timing(sheetAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => {
      setNotifExpanded(false);
      notifExpandedRef.current = false;
      setNotifOpen(false);
    });
  };

  const sheetPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, gesture) =>
        Math.abs(gesture.dy) > 8 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderRelease: (_evt, gesture) => {
        if (gesture.dy < -35) {
          animateSheetExpanded(true);
        } else if (gesture.dy > 60) {
          if (notifExpandedRef.current) {
            animateSheetExpanded(false);
          } else {
            closeNotifications();
          }
        }
      },
    })
  ).current;

  const topPad = Platform.OS === 'web' ? 10 : Math.max(insets.top, Space.sm);
  const threshold = state.scoringRules?.restrictionThreshold ?? 50;
  const isRestricted = currentUser?.role === 'player' && currentUser.reliabilityPoints < threshold;

  const sheetTranslateY = sheetAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [48, 0],
  });

  const formatCacheRemaining = (): string | null => {
    if (!offlineCacheExpiresAt) return null;
    const ms = Date.parse(offlineCacheExpiresAt) - nowMs;
    if (!Number.isFinite(ms) || ms <= 0) return null;
    const hours = Math.floor(ms / (60 * 60 * 1000));
    if (hours >= 1) return `még ${hours} óráig`;
    const mins = Math.max(1, Math.ceil(ms / (60 * 1000)));
    return `még ${mins} percig`;
  };

  type BannerConfig = {
    bg: string;
    border: string;
    fg: string;
    icon: keyof typeof Ionicons.glyphMap;
    text: string;
    actionLabel?: string;
    onAction?: () => void;
    dismissable?: boolean;
    loading?: boolean;
  };

  const statusBanner: BannerConfig | null = (() => {
    if (isSyncing) {
      return {
        bg: palette.primarySoft,
        border: palette.freeBorder,
        fg: palette.primaryText,
        icon: 'sync-outline',
        text: `Szinkronizálás a szerverrel (${pendingSyncCount} függő művelet)...`,
        loading: true,
      };
    }
    if (!isOnline) {
      if (backendMode === 'supabase' && isOfflineCacheExpired) {
        return {
          bg: palette.dangerSoft,
          border: palette.conflictBorder,
          fg: palette.dangerText,
          icon: 'cloud-offline-outline',
          text: 'Az offline gyorsítótár lejárt (24 óra). Csatlakozz az internethez.',
          actionLabel: 'Újra',
          onAction: syncNow,
        };
      }
      if (backendMode === 'supabase') {
        const rem = formatCacheRemaining();
        const suffix = rem ? ` (${rem})` : '';
        return {
          bg: palette.warningSoft,
          border: palette.closedBorder,
          fg: palette.closedText,
          icon: 'cloud-offline-outline',
          text:
            pendingSyncCount > 0
              ? `Offline mód • ${pendingSyncCount} művelet vár szinkronizálásra${suffix}`
              : isUsingOfflineCache
                ? `Offline mód – gyorsítótárazott adatok${suffix}`
                : 'Offline mód – nincs internetkapcsolat',
          actionLabel: 'Frissítés',
          onAction: syncNow,
        };
      }
      return {
        bg: palette.warningSoft,
        border: palette.closedBorder,
        fg: palette.closedText,
        icon: 'cloud-offline-outline',
        text: 'Offline mód – helyi adattárolás aktív',
      };
    }
    if (backendMode === 'supabase' && pendingSyncCount > 0) {
      return {
        bg: palette.primarySoft,
        border: palette.freeBorder,
        fg: palette.primaryText,
        icon: 'cloud-upload-outline',
        text: `${pendingSyncCount} függő művelet vár szinkronizálásra`,
        actionLabel: 'Szinkronizálás',
        onAction: syncNow,
      };
    }
    if (syncNotice) {
      const isWarn = syncNotice.tone === 'warning';
      return {
        bg: isWarn ? palette.warningSoft : palette.successSoft,
        border: isWarn ? palette.closedBorder : palette.freeBorder,
        fg: isWarn ? palette.closedText : palette.primaryText,
        icon: isWarn ? 'alert-circle-outline' : 'cloud-done-outline',
        text: syncNotice.message,
        dismissable: true,
      };
    }
    return null;
  })();

  return (
    <>
      <View
        style={[
          styles.header,
          {
            paddingTop: topPad,
            paddingHorizontal: isCompact ? 12 : Space.lg,
            backgroundColor: palette.chromeBg,
            borderBottomColor: palette.separator,
          },
          getWebBlurStyle(24),
        ]}>
        <View style={styles.inner}>
          <View style={styles.brandRow} accessible accessibilityRole="header" accessibilityLabel="Pálya">
            <PalyaLogo size={isCompact ? 22 : 24} color={isDark ? Glow.lavender : palette.primary} />
          </View>

          <View style={[styles.rightActions, { gap: isCompact ? 6 : 8 }]}>
            <AnimatedPressable
              onPress={() => setThemePreference(isDark ? 'light' : 'dark')}
              accessibilityRole="button"
              accessibilityLabel={isDark ? 'Váltás világos módra' : 'Váltás sötét módra'}
              style={[
                styles.iconPillBtn,
                isCompact && styles.iconPillBtnCompact,
                {
                  backgroundColor: isDark ? palette.glassBgSubtle : palette.surfaceSubtle,
                  borderColor: isDark ? palette.glassStroke : palette.border,
                },
              ]}>
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={isCompact ? 16 : 18}
                color={palette.text}
              />
            </AnimatedPressable>

            {currentUser ? (
              <>
                {isCompact && currentUser.role === 'player' ? (
                  <View
                    style={[
                      styles.compactPointPill,
                      {
                        backgroundColor: isRestricted ? palette.warningSoft : palette.primarySoft,
                        borderColor: isRestricted ? palette.closedBorder : palette.freeBorder,
                      },
                    ]}>
                    <Ionicons
                      name={isRestricted ? 'shield-half' : 'shield-checkmark'}
                      size={12}
                      color={isRestricted ? palette.closedText : palette.primaryText}
                    />
                    <Text
                      style={[
                        styles.pointBadgeText,
                        IOSType.tabular,
                        { color: isRestricted ? palette.closedText : palette.primaryText },
                      ]}>
                      {currentUser.reliabilityPoints} pt
                    </Text>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.rolePill,
                      {
                        backgroundColor: isDark ? palette.glassBgSubtle : palette.surfaceSubtle,
                        borderColor: isDark ? palette.glassStroke : palette.border,
                      },
                    ]}>
                    <Text style={[styles.roleText, { color: palette.textSecondary }]}>
                      {ROLE_LABELS[currentUser.role]}
                    </Text>
                    {currentUser.role === 'player' ? (
                      <View
                        style={[
                          styles.pointBadge,
                          {
                            backgroundColor: isRestricted
                              ? palette.warningSoft
                              : palette.primarySoft,
                          },
                        ]}>
                        <Ionicons
                          name={isRestricted ? 'shield-half' : 'shield-checkmark'}
                          size={11}
                          color={isRestricted ? palette.closedText : palette.primaryText}
                        />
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
                )}

                <AnimatedPressable
                  onPress={() => setNotifOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Értesítések megnyitása, ${unreadNotificationsCount} olvasatlan`}
                  style={[
                    styles.iconPillBtn,
                    isCompact && styles.iconPillBtnCompact,
                    {
                      backgroundColor: isDark ? palette.glassBgSubtle : palette.surfaceSubtle,
                      borderColor: isDark ? palette.glassStroke : palette.border,
                    },
                  ]}>
                  <Ionicons
                    name={unreadNotificationsCount > 0 ? 'notifications' : 'notifications-outline'}
                    size={isCompact ? 17 : 19}
                    color={unreadNotificationsCount > 0 ? palette.primary : palette.text}
                  />
                  {unreadNotificationsCount > 0 ? (
                    <View style={[styles.unreadDot, { backgroundColor: palette.danger }]}>
                      <Text style={[styles.unreadText, IOSType.tabular]}>
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                      </Text>
                    </View>
                  ) : null}
                </AnimatedPressable>
              </>
            ) : null}
          </View>
        </View>

        {statusBanner ? (
          <View
            accessibilityRole="status"
            accessibilityLiveRegion="polite"
            style={[
              styles.offlineStrip,
              {
                backgroundColor: statusBanner.bg,
                borderColor: statusBanner.border,
              },
            ]}>
            {statusBanner.loading ? (
              <ActivityIndicator size="small" color={statusBanner.fg} />
            ) : (
              <Ionicons name={statusBanner.icon} size={15} color={statusBanner.fg} />
            )}
            <Text style={[styles.offlineText, { color: statusBanner.fg }]} numberOfLines={2}>
              {statusBanner.text}
            </Text>
            {statusBanner.actionLabel && statusBanner.onAction ? (
              <Pressable
                onPress={statusBanner.onAction}
                hitSlop={6}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.offlineActionBtn,
                  { borderColor: statusBanner.border, opacity: pressed ? 0.7 : 1 },
                ]}>
                <Text style={[styles.offlineActionText, { color: statusBanner.fg }]}>
                  {statusBanner.actionLabel}
                </Text>
              </Pressable>
            ) : null}
            {statusBanner.dismissable ? (
              <Pressable
                onPress={dismissSyncNotice}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Értesítés bezárása"
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                <Ionicons name="close" size={16} color={statusBanner.fg} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      <Modal
        visible={notifOpen}
        animationType="fade"
        transparent
        onRequestClose={closeNotifications}>
        <View style={[styles.modalOverlay, { backgroundColor: palette.scrim }, getWebBlurStyle(10)]}>
          <Animated.View
            style={[
              styles.modalSheet,
              getGlassStyle(isDark, 'strong'),
              {
                opacity: sheetAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.3, 1],
                }),
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}>
            <Animated.View
              style={{
                height: sheetHeightAnim,
                maxHeight: '100%',
              }}>
              <View
                {...sheetPanResponder.panHandlers}
                style={{ backgroundColor: palette.glassBgStrong }}>
                <Pressable
                  onPress={() => animateSheetExpanded(!notifExpanded)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    notifExpanded ? 'Értesítések összecsukása' : 'Értesítések kinyitása teljes magasságra'
                  }
                  style={styles.grabberTapZone}>
                  <View style={[styles.grabberPill, { backgroundColor: palette.surfaceMuted }]} />
                </Pressable>
                <IOSSheetHeader
                  title="Értesítések"
                  leftLabel="Bezárás"
                  showGrabber={false}
                  onClose={closeNotifications}
                  rightAction={
                    unreadNotificationsCount > 0 ? (
                      <Pressable
                        onPress={markAllNotificationsRead}
                        hitSlop={8}
                        accessibilityRole="button"
                        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                        <Text style={[styles.markAllText, { color: palette.primaryText }]}>
                          Mind olvasott
                        </Text>
                      </Pressable>
                    ) : undefined
                  }
                />
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={[
                  styles.notifList,
                  { paddingBottom: Math.max(insets.bottom + 28, 44) },
                ]}>
              {userNotifications.length === 0 ? (
                <IOSGroupedCard style={styles.emptyCard}>
                  <View style={[styles.emptyIconCircle, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons
                      name="notifications-off-outline"
                      size={28}
                      color={palette.primaryText}
                    />
                  </View>
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    Nincs új értesítés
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
                            !notif.read && { backgroundColor: palette.primarySoft },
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
            </Animated.View>
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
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
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  logoMark: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoMarkCompact: {
    width: 30,
    height: 30,
    borderRadius: 10,
  },
  brandTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  brandName: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  venueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  centerName: {
    fontSize: 11,
    fontWeight: '500',
    flexShrink: 1,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  compactPointPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  pointBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  pointBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  iconPillBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillBtnCompact: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  unreadDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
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
    maxHeight: '94%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  grabberTapZone: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 6,
    minHeight: 28,
  },
  grabberPill: {
    width: 42,
    height: 5,
    borderRadius: 3,
  },
  markAllText: {
    fontSize: 14,
    fontWeight: '700',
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
    width: 34,
    height: 34,
    borderRadius: 17,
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
  offlineStrip: {
    maxWidth: 1000,
    width: '100%',
    alignSelf: 'center',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  offlineText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  offlineActionBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  offlineActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
