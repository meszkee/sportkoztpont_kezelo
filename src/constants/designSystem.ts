import { Platform, StyleSheet, ViewStyle } from 'react-native';

import { SportType, UserRole } from '@/types/domain';

export const Palette = {
  light: {
    canvas: '#F2F2F7',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    surfaceSubtle: '#EFEFF4',
    surfaceMuted: '#E5E5EA',
    chromeBg: 'rgba(249, 249, 249, 0.94)',
    separator: 'rgba(60, 60, 67, 0.14)',
    border: 'rgba(60, 60, 67, 0.12)',
    borderStrong: 'rgba(60, 60, 67, 0.24)',
    text: '#000000',
    textSecondary: '#48484A',
    textMuted: '#6E6E73',
    primary: '#007AFF',
    primaryDark: '#0062CC',
    primarySoft: 'rgba(0, 122, 255, 0.11)',
    primaryText: '#0066D6',
    onPrimary: '#FFFFFF',
    // Status tokens
    freeBg: 'rgba(52, 199, 89, 0.12)',
    freeBorder: 'rgba(52, 199, 89, 0.28)',
    freeText: '#1A7F37',
    freeDot: '#34C759',
    ownBg: 'rgba(0, 122, 255, 0.11)',
    ownBorder: 'rgba(0, 122, 255, 0.26)',
    ownText: '#0066D6',
    ownDot: '#007AFF',
    bookedBg: 'rgba(142, 142, 147, 0.12)',
    bookedBorder: 'rgba(142, 142, 147, 0.22)',
    bookedText: '#636366',
    bookedDot: '#8E8E93',
    conflictBg: 'rgba(255, 59, 48, 0.10)',
    conflictBorder: 'rgba(255, 59, 48, 0.26)',
    conflictText: '#C92A2A',
    conflictDot: '#FF3B30',
    closedBg: 'rgba(255, 149, 0, 0.12)',
    closedBorder: 'rgba(255, 149, 0, 0.28)',
    closedText: '#B25000',
    closedDot: '#FF9500',
    danger: '#FF3B30',
    dangerText: '#D70015',
    dangerSoft: 'rgba(255, 59, 48, 0.12)',
    warning: '#FF9500',
    warningSoft: 'rgba(255, 149, 0, 0.14)',
    success: '#34C759',
    successSoft: 'rgba(52, 199, 89, 0.14)',
    scrim: 'rgba(0, 0, 0, 0.42)',
  },
  dark: {
    canvas: '#000000',
    surface: '#1C1C1E',
    surfaceElevated: '#2C2C2E',
    surfaceSubtle: '#2C2C2E',
    surfaceMuted: '#3A3A3C',
    chromeBg: 'rgba(28, 28, 30, 0.94)',
    separator: 'rgba(84, 84, 88, 0.65)',
    border: 'rgba(84, 84, 88, 0.45)',
    borderStrong: 'rgba(84, 84, 88, 0.80)',
    text: '#FFFFFF',
    textSecondary: '#D1D1D6',
    textMuted: '#98989F',
    primary: '#0A84FF',
    primaryDark: '#409CFF',
    primarySoft: 'rgba(10, 132, 255, 0.20)',
    primaryText: '#64B5FF',
    onPrimary: '#FFFFFF',
    // Status tokens
    freeBg: 'rgba(48, 209, 88, 0.18)',
    freeBorder: 'rgba(48, 209, 88, 0.35)',
    freeText: '#5CE07D',
    freeDot: '#30D158',
    ownBg: 'rgba(10, 132, 255, 0.20)',
    ownBorder: 'rgba(10, 132, 255, 0.40)',
    ownText: '#64B5FF',
    ownDot: '#0A84FF',
    bookedBg: 'rgba(142, 142, 147, 0.18)',
    bookedBorder: 'rgba(142, 142, 147, 0.32)',
    bookedText: '#AEAEB2',
    bookedDot: '#8E8E93',
    conflictBg: 'rgba(255, 69, 58, 0.18)',
    conflictBorder: 'rgba(255, 69, 58, 0.38)',
    conflictText: '#FF6961',
    conflictDot: '#FF453A',
    closedBg: 'rgba(255, 159, 10, 0.18)',
    closedBorder: 'rgba(255, 159, 10, 0.38)',
    closedText: '#FFB340',
    closedDot: '#FF9F0A',
    danger: '#FF453A',
    dangerText: '#FF6961',
    dangerSoft: 'rgba(255, 69, 58, 0.20)',
    warning: '#FF9F0A',
    warningSoft: 'rgba(255, 159, 10, 0.20)',
    success: '#30D158',
    successSoft: 'rgba(48, 209, 88, 0.20)',
    scrim: 'rgba(0, 0, 0, 0.65)',
  },
} as const;

export type AppPalette = typeof Palette.light | typeof Palette.dark;

export const Space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radius = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 9999,
} as const;

export const IOSType = StyleSheet.create({
  largeTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  title3: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headline: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
    letterSpacing: -0.2,
  },
  callout: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: -0.15,
  },
  subhead: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  sectionHeader: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});

export function getCardShadow(isDark: boolean): ViewStyle {
  if (isDark) return {};
  return (
    Platform.select<ViewStyle>({
      web: {
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04), 0 6px 18px rgba(0, 0, 0, 0.04)',
      } as ViewStyle,
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.05,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 2 },
      },
      android: {
        elevation: 1,
      },
      default: {},
    }) ?? {}
  );
}

export function getWebBlurStyle(): ViewStyle {
  if (Platform.OS !== 'web') return {};
  return {
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
  } as ViewStyle;
}

export const SPORT_META: Record<
  SportType,
  { label: string; icon: 'football' | 'basketball' | 'handball' | 'water' | 'grid' }
> = {
  foci: { label: 'Foci', icon: 'football' },
  kosarlabda: { label: 'Kosárlabda', icon: 'basketball' },
  kezilabda: { label: 'Kézilabda', icon: 'handball' },
  vizilabda: { label: 'Vízilabda', icon: 'water' },
  egyeb: { label: 'Egyéb terem', icon: 'grid' },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  player: 'Játékos',
  receptionist: 'Recepciós',
  manager: 'Vezető',
};
