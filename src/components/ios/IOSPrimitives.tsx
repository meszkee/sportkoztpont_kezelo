import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { AnimatedPressable } from '@/components/glass/GlassPrimitives';
import { getCardShadow, getGlassStyle, IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function IOSSectionHeader({
  title,
  rightLabel,
  action,
}: {
  title: string;
  rightLabel?: string;
  action?: { label: string; onPress: () => void };
}) {
  const { palette } = useAppPalette();

  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionTitleGroup}>
        <View style={[styles.sectionPillBar, { backgroundColor: palette.primary }]} />
        <Text style={[IOSType.sectionHeader, { color: palette.textMuted }]}>{title}</Text>
      </View>
      {rightLabel ? (
        <View
          style={[
            styles.rightPill,
            { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
          ]}>
          <Text style={[IOSType.caption, IOSType.tabular, { color: palette.textSecondary }]}>
            {rightLabel}
          </Text>
        </View>
      ) : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={[styles.sectionActionText, { color: palette.primaryText }]}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function IOSGroupedCard({
  children,
  style,
  elevated = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
}) {
  const { palette, isDark } = useAppPalette();

  return (
    <View
      style={[
        styles.groupedCard,
        getGlassStyle(isDark, elevated ? 'strong' : 'regular'),
        style,
      ]}>
      <View
        pointerEvents="none"
        style={[styles.topSpecular, { backgroundColor: palette.glassHighlight }]}
      />
      {children}
    </View>
  );
}

export function IOSSeparator({ inset = Space.lg }: { inset?: number }) {
  const { palette } = useAppPalette();
  return (
    <View
      style={[
        styles.separator,
        { backgroundColor: palette.separator, marginLeft: inset },
      ]}
    />
  );
}

export function IOSBanner({
  tone = 'info',
  icon,
  text,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  icon?: keyof typeof Ionicons.glyphMap;
  text: string;
}) {
  const { palette } = useAppPalette();

  const toneStyle = {
    info: {
      bg: palette.primarySoft,
      fg: palette.primaryText,
      bar: palette.primary,
      border: palette.freeBorder,
      defaultIcon: 'information-circle' as const,
    },
    success: {
      bg: palette.successSoft,
      fg: palette.freeText,
      bar: palette.success,
      border: palette.freeBorder,
      defaultIcon: 'checkmark-circle' as const,
    },
    warning: {
      bg: palette.warningSoft,
      fg: palette.closedText,
      bar: palette.warning,
      border: palette.closedBorder,
      defaultIcon: 'warning' as const,
    },
    danger: {
      bg: palette.dangerSoft,
      fg: palette.dangerText,
      bar: palette.danger,
      border: palette.conflictBorder,
      defaultIcon: 'alert-circle' as const,
    },
  }[tone];

  return (
    <View
      style={[
        styles.banner,
        {
          backgroundColor: toneStyle.bg,
          borderColor: toneStyle.border,
        },
      ]}
      accessibilityRole="alert">
      <View style={[styles.bannerAccentBar, { backgroundColor: toneStyle.bar }]} />
      <Ionicons name={icon ?? toneStyle.defaultIcon} size={19} color={toneStyle.fg} />
      <Text style={[styles.bannerText, { color: toneStyle.fg }]}>{text}</Text>
    </View>
  );
}

export function IOSSegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
}) {
  const { palette, isDark } = useAppPalette();
  const [trackWidth, setTrackWidth] = useState(0);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const pillWidth = trackWidth > 8 && options.length > 0 ? (trackWidth - 8) / options.length : 0;

  useEffect(() => {
    if (pillWidth <= 0) return;
    Animated.spring(slideAnim, {
      toValue: activeIdx * pillWidth,
      useNativeDriver: USE_NATIVE_DRIVER,
      speed: 24,
      bounciness: 6,
    }).start();
  }, [activeIdx, pillWidth, slideAnim]);

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[styles.segmentedTrack, getGlassStyle(isDark, 'subtle')]}
      accessibilityRole="tablist">
      {pillWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentedActivePill,
            {
              width: pillWidth,
              backgroundColor: isDark ? palette.heroSurface : palette.glassBgStrong,
              borderColor: palette.glassBorder,
              transform: [{ translateX: slideAnim }],
            },
            getCardShadow(isDark),
          ]}
        />
      ) : null}

      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.segmentedTab,
              pillWidth <= 0 &&
                active && [
                  {
                    backgroundColor: isDark ? palette.heroSurface : palette.glassBgStrong,
                    borderColor: palette.glassBorder,
                    borderWidth: 1,
                  },
                ],
              { opacity: pressed ? 0.78 : 1 },
            ]}>
            <Text
              numberOfLines={1}
              style={[
                styles.segmentedLabel,
                {
                  color: active ? palette.text : palette.textSecondary,
                  fontWeight: active ? '700' : '500',
                },
              ]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IOSSheetHeader({
  title,
  subtitle,
  onClose,
  leftLabel = 'Mégse',
  rightAction,
  showGrabber = true,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  leftLabel?: string;
  rightAction?: React.ReactNode;
  showGrabber?: boolean;
}) {
  const { palette } = useAppPalette();

  return (
    <View style={[styles.sheetHeaderWrap, { borderBottomColor: palette.separator }]}>
      {showGrabber ? (
        <View style={styles.grabberRow}>
          <View style={[styles.grabber, { backgroundColor: palette.surfaceMuted }]} />
        </View>
      ) : null}
      <View style={styles.sheetTitleRow}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={leftLabel}
          style={({ pressed }) => [styles.sheetSideLeft, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.sheetLeftLabel, { color: palette.primaryText }]}>{leftLabel}</Text>
        </Pressable>

        <View style={styles.sheetCenter}>
          <Text style={[IOSType.headline, { color: palette.text }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.sheetSideRight}>
          {rightAction ?? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Bezárás"
              hitSlop={8}
              style={({ pressed }) => [
                styles.sheetCloseCircle,
                {
                  backgroundColor: palette.surfaceSubtle,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <Ionicons name="close" size={18} color={palette.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

export function IOSButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  loading = false,
  fullWidth = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?:
    | 'primary'
    | 'tinted'
    | 'secondary'
    | 'destructive'
    | 'warning'
    | 'accent'
    | 'dark'
    | 'glass';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useAppPalette();

  const colors = {
    primary: { bg: palette.primary, fg: palette.onPrimary, border: 'transparent' },
    tinted: { bg: palette.primarySoft, fg: palette.primaryText, border: palette.freeBorder },
    secondary: { bg: palette.glassBgSubtle, fg: palette.text, border: palette.glassStroke },
    destructive: { bg: palette.dangerSoft, fg: palette.dangerText, border: palette.conflictBorder },
    warning: { bg: palette.warning, fg: '#FFFFFF', border: 'transparent' },
    accent: { bg: palette.accent, fg: palette.accentText, border: 'transparent' },
    dark: { bg: palette.heroBg, fg: palette.heroText, border: palette.heroBorder },
    glass: { bg: palette.darkGlassBg, fg: palette.heroText, border: palette.darkGlassBorder },
  }[variant];

  const isDisabled = disabled || loading;

  return (
    <AnimatedPressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      hitSlop={compact ? { top: 4, bottom: 4 } : undefined}
      containerStyle={[fullWidth && styles.buttonFull, style]}
      style={({ pressed }) => [
        styles.buttonBase,
        compact ? styles.buttonCompact : styles.buttonRegular,
        fullWidth && styles.buttonFull,
        {
          backgroundColor: isDisabled && variant === 'primary' ? palette.surfaceMuted : colors.bg,
          borderColor: colors.border,
          borderWidth: colors.border !== 'transparent' ? 1 : 0,
          opacity: isDisabled ? 0.55 : pressed ? 0.88 : 1,
        },
      ]}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={isDisabled && variant === 'primary' ? palette.textMuted : colors.fg}
        />
      ) : (
        <>
          {icon ? (
            <Ionicons
              name={icon}
              size={compact ? 16 : 18}
              color={isDisabled && variant === 'primary' ? palette.textMuted : colors.fg}
            />
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              compact ? styles.buttonTextCompact : styles.buttonTextRegular,
              {
                color: isDisabled && variant === 'primary' ? palette.textMuted : colors.fg,
              },
            ]}>
            {label}
          </Text>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.xs,
    marginBottom: 8,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionPillBar: {
    width: 6,
    height: 14,
    borderRadius: 3,
  },
  rightPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sectionActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  groupedCard: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  topSpecular: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: StyleSheet.hairlineWidth,
    opacity: 0.75,
    zIndex: 1,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.md,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bannerAccentBar: {
    width: 3,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.md,
    position: 'relative',
  },
  segmentedActivePill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  segmentedTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.sm,
    zIndex: 1,
  },
  segmentedLabel: {
    fontSize: 13,
  },
  sheetHeaderWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: Space.md,
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: Space.sm,
    paddingBottom: 6,
  },
  grabber: {
    width: 38,
    height: 5,
    borderRadius: 3,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    minHeight: 44,
    gap: Space.sm,
  },
  sheetSideLeft: {
    minWidth: 68,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  sheetLeftLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  sheetCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  sheetSideRight: {
    minWidth: 68,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  sheetCloseCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radius.md,
  },
  buttonRegular: {
    minHeight: 48,
    paddingHorizontal: Space.lg,
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: Space.md,
    borderRadius: Radius.sm,
  },
  buttonFull: {
    width: '100%',
  },
  buttonTextRegular: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  buttonTextCompact: {
    fontSize: 13,
    fontWeight: '700',
  },
});
