import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import {
  getCardShadow,
  getFloatingShadow,
  getWebBlurStyle,
  IOSType,
  Radius,
  Space,
} from '@/constants/designSystem';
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
      <Text style={[IOSType.sectionHeader, { color: palette.text }]}>{title}</Text>
      {rightLabel ? (
        <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
          {rightLabel}
        </Text>
      ) : null}
      {action ? (
        <Pressable
          onPress={action.onPress}
          hitSlop={8}
          accessibilityRole="button"
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
          <Text style={[styles.sectionActionText, { color: palette.text }]}>
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Editorial headline: light words + bold emphasis, e.g. "Foglald le a **következő** meccsed." */
export function SplitTitle({
  parts,
  color,
  size = 34,
  style,
}: {
  parts: Array<string | { bold: string }>;
  color?: string;
  size?: number;
  style?: StyleProp<TextStyle>;
}) {
  const { palette } = useAppPalette();
  return (
    <Text
      accessibilityRole="header"
      style={[
        IOSType.displayLight,
        { color: color ?? palette.text, fontSize: size, lineHeight: Math.round(size * 1.16) },
        style,
      ]}>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <Text key={i}>{p}</Text>
        ) : (
          <Text key={i} style={IOSType.displayBold}>
            {p.bold}
          </Text>
        )
      )}
    </Text>
  );
}

/** Dark gradient card used for the featured content (selected court, booking summary, login hero). */
export function HeroCard({
  children,
  style,
  watermark,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Large faded icon in the background, acts as a silhouette. */
  watermark?: React.ReactNode;
}) {
  const { palette, isDark } = useAppPalette();
  return (
    <View style={[styles.heroWrap, getFloatingShadow(isDark), style]}>
      <LinearGradient
        colors={[palette.heroFrom, palette.heroTo]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {watermark ? (
        <View pointerEvents="none" style={styles.heroWatermark}>
          {watermark}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Frosted capsule chip. `tone="hero"` is for use on top of a HeroCard. */
export function GlassChip({
  label,
  icon,
  tone = 'light',
  uppercase = false,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: 'light' | 'hero';
  uppercase?: boolean;
}) {
  const { palette } = useAppPalette();
  const onHero = tone === 'hero';
  const fg = onHero ? palette.onHero : palette.textSecondary;
  return (
    <View
      style={[
        styles.glassChip,
        {
          backgroundColor: onHero ? palette.heroChip : palette.surfaceElevated,
          borderColor: onHero ? palette.heroChipBorder : palette.border,
        },
      ]}>
      {icon ? <Ionicons name={icon} size={13} color={fg} /> : null}
      <Text
        numberOfLines={1}
        style={[
          uppercase ? IOSType.overline : styles.glassChipText,
          IOSType.tabular,
          { color: fg },
        ]}>
        {label}
      </Text>
    </View>
  );
}

/** Round icon button (search, bell, calendar…) in a frosted circle. */
export function CircleIconButton({
  icon,
  onPress,
  accessibilityLabel,
  badge,
  size = 44,
  active = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  accessibilityLabel: string;
  badge?: string | null;
  size?: number;
  active?: boolean;
}) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={4}
      style={({ pressed }) => [
        styles.circleBtn,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: active ? palette.primary : palette.surfaceElevated,
          opacity: pressed ? 0.72 : 1,
        },
      ]}>
      <Ionicons
        name={icon}
        size={Math.round(size * 0.44)}
        color={active ? palette.onPrimary : palette.text}
      />
      {badge ? (
        <View style={[styles.circleBadge, { backgroundColor: palette.danger }]}>
          <Text style={[styles.circleBadgeText, IOSType.tabular]}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Initials avatar. */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const { palette } = useAppPalette();
  const initials = name
    .replace(/^Dr\.\s*/i, '')
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, overflow: 'hidden' },
      ]}>
      <LinearGradient
        colors={[palette.accent, palette.heroTo]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Text style={[styles.avatarText, { fontSize: Math.round(size * 0.36) }]}>{initials}</Text>
    </View>
  );
}

/** Brand mark: slanted "P" in an ink tile. */
export function BrandMark({ size = 36, inverted = false }: { size?: number; inverted?: boolean }) {
  const { palette } = useAppPalette();
  const bg = inverted ? palette.onHero : palette.primary;
  const fg = inverted ? palette.heroTo : palette.onPrimary;
  return (
    <View
      style={[
        styles.brandMark,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg },
      ]}>
      <Text style={[styles.brandMarkText, { color: fg, fontSize: size * 0.62 }]}>P</Text>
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
      style={[styles.segmentedTrack, { backgroundColor: palette.surfaceElevated }]}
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
                { backgroundColor: palette.primary },
                getCardShadow(isDark),
              ],
              { opacity: pressed ? 0.78 : 1 },
            ]}>
            <Text
              numberOfLines={1}
              style={[
                styles.segmentedLabel,
                {
                  color: active ? palette.onPrimary : palette.textSecondary,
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
  leadingArrow = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'tinted' | 'secondary' | 'destructive' | 'warning';
  icon?: keyof typeof Ionicons.glyphMap;
  /** Shows a round arrow knob on the left ("swipe to start" look). */
  leadingArrow?: boolean;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette } = useAppPalette();

  const colors = {
    primary: { bg: palette.primary, fg: palette.onPrimary },
    tinted: { bg: palette.accentSoft, fg: palette.ownText },
    secondary: { bg: palette.surfaceElevated, fg: palette.text },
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
        leadingArrow && !compact && styles.buttonWithKnob,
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
          {leadingArrow && !compact ? (
            <View
              style={[
                styles.buttonKnob,
                {
                  backgroundColor:
                    isDisabled && variant === 'primary' ? palette.surfaceSubtle : colors.fg,
                },
              ]}>
              <Ionicons
                name="arrow-forward"
                size={20}
                color={isDisabled && variant === 'primary' ? palette.textMuted : colors.bg}
              />
            </View>
          ) : null}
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
    paddingHorizontal: 2,
    marginBottom: 4,
  },
  sectionActionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  groupedCard: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  heroWrap: {
    borderRadius: Radius.xl,
    overflow: 'hidden',
  },
  heroWatermark: {
    position: 'absolute',
    right: -24,
    bottom: -30,
    opacity: 0.09,
  },
  glassChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  glassChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  circleBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  circleBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  brandMark: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  brandMarkText: {
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: -1,
    marginLeft: 2,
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
    padding: 4,
    borderRadius: Radius.full,
    gap: 2,
  },
  segmentedTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.full,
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
    borderRadius: Radius.full,
  },
  buttonRegular: {
    minHeight: 56,
    paddingHorizontal: Space.xl,
  },
  buttonWithKnob: {
    paddingLeft: 64,
  },
  buttonKnob: {
    position: 'absolute',
    left: 6,
    top: 6,
    bottom: 6,
    width: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: Space.md,
    borderRadius: Radius.full,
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
