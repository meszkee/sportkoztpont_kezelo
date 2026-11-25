import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { getCardShadow, IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette } from '@/context/AppStoreContext';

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
      <Text style={[IOSType.sectionHeader, { color: palette.textMuted }]}>{title}</Text>
      {rightLabel ? (
        <Text style={[IOSType.caption, IOSType.tabular, { color: palette.textMuted }]}>
          {rightLabel}
        </Text>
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
        {
          backgroundColor: elevated ? palette.surfaceElevated : palette.surface,
        },
        getCardShadow(isDark),
        style,
      ]}>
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
      defaultIcon: 'information-circle' as const,
    },
    success: {
      bg: palette.successSoft,
      fg: palette.freeText,
      defaultIcon: 'checkmark-circle' as const,
    },
    warning: {
      bg: palette.warningSoft,
      fg: palette.closedText,
      defaultIcon: 'warning' as const,
    },
    danger: {
      bg: palette.dangerSoft,
      fg: palette.dangerText,
      defaultIcon: 'alert-circle' as const,
    },
  }[tone];

  return (
    <View style={[styles.banner, { backgroundColor: toneStyle.bg }]} accessibilityRole="alert">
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

  return (
    <View
      style={[styles.segmentedTrack, { backgroundColor: palette.surfaceSubtle }]}
      accessibilityRole="tablist">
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
              active && [
                styles.segmentedTabActive,
                {
                  backgroundColor: isDark ? palette.surfaceMuted : palette.surface,
                },
                getCardShadow(isDark),
              ],
              { opacity: pressed ? 0.78 : 1 },
            ]}>
            <Text
              numberOfLines={1}
              style={[
                styles.segmentedLabel,
                {
                  color: active ? palette.text : palette.textSecondary,
                  fontWeight: active ? '600' : '500',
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
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  leftLabel?: string;
  rightAction?: React.ReactNode;
}) {
  const { palette } = useAppPalette();

  return (
    <View style={[styles.sheetHeaderWrap, { borderBottomColor: palette.separator }]}>
      <View style={styles.grabberRow}>
        <View style={[styles.grabber, { backgroundColor: palette.surfaceMuted }]} />
      </View>
      <View style={styles.sheetTitleRow}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={leftLabel}
          style={({ pressed }) => [styles.sheetSideLeft, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.sheetLeftLabel, { color: palette.primary }]}>{leftLabel}</Text>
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
  variant?: 'primary' | 'tinted' | 'secondary' | 'destructive' | 'warning';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useAppPalette();

  const colors = {
    primary: { bg: palette.primary, fg: palette.onPrimary },
    tinted: { bg: palette.primarySoft, fg: palette.primaryText },
    secondary: { bg: palette.surfaceSubtle, fg: palette.text },
    destructive: { bg: palette.dangerSoft, fg: palette.dangerText },
    warning: { bg: palette.warning, fg: '#FFFFFF' },
  }[variant];

  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled }}
      hitSlop={compact ? { top: 4, bottom: 4 } : undefined}
      style={({ pressed }) => [
        styles.buttonBase,
        compact ? styles.buttonCompact : styles.buttonRegular,
        fullWidth && styles.buttonFull,
        {
          backgroundColor: isDisabled && variant === 'primary' ? palette.surfaceMuted : colors.bg,
          opacity: isDisabled ? 0.55 : pressed ? 0.78 : 1,
        },
        style,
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    marginBottom: 6,
  },
  sectionActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  groupedCard: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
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
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radius.sm,
    gap: 2,
  },
  segmentedTab: {
    flex: 1,
    minHeight: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Space.sm,
  },
  segmentedTabActive: {},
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
    width: 36,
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
    fontWeight: '500',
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
    width: 32,
    height: 32,
    borderRadius: 16,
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
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  buttonTextCompact: {
    fontSize: 13,
    fontWeight: '600',
  },
});
