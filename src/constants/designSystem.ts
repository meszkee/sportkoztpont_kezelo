import { Platform, StyleSheet, ViewStyle } from 'react-native';

import { SportType, UserRole } from '@/types/domain';

/**
 * "Studio" design language: cool misty blue-grey canvas, near-black ink accents,
 * slate-blue highlight for the active selection and dark gradient hero cards.
 */
export const Palette = {
  light: {
    canvas: '#E4EAF1',
    canvasTop: '#D3DDE8',
    surface: '#F3F6F9',
    surfaceElevated: '#FFFFFF',
    surfaceSubtle: '#DCE3EB',
    surfaceMuted: '#C9D2DD',
    chromeBg: 'rgba(243, 246, 249, 0.86)',
    separator: 'rgba(20, 30, 45, 0.09)',
    border: 'rgba(20, 30, 45, 0.08)',
    borderStrong: 'rgba(20, 30, 45, 0.18)',
    text: '#10161D',
    textSecondary: '#3A4552',
    textMuted: '#6A7685',
    primary: '#141A22',
    primaryDark: '#000000',
    primarySoft: 'rgba(20, 26, 34, 0.07)',
    primaryText: '#141A22',
    onPrimary: '#F2F5F8',
    accent: '#5E7490',
    accentSoft: 'rgba(94, 116, 144, 0.16)',
    onAccent: '#FFFFFF',
    heroFrom: '#3A4756',
    heroTo: '#0E1319',
    onHero: '#F2F5F8',
    onHeroMuted: 'rgba(242, 245, 248, 0.66)',
    heroChip: 'rgba(255, 255, 255, 0.13)',
    heroChipBorder: 'rgba(255, 255, 255, 0.16)',
    // Status tokens
    freeBg: 'rgba(46, 160, 98, 0.12)',
    freeBorder: 'rgba(46, 160, 98, 0.26)',
    freeText: '#1F6E46',
    freeDot: '#3BAA6E',
    ownBg: 'rgba(94, 116, 144, 0.16)',
    ownBorder: 'rgba(94, 116, 144, 0.32)',
    ownText: '#3F5470',
    ownDot: '#5E7490',
    bookedBg: 'rgba(106, 118, 133, 0.12)',
    bookedBorder: 'rgba(106, 118, 133, 0.22)',
    bookedText: '#5A6573',
    bookedDot: '#8A95A3',
    conflictBg: 'rgba(214, 69, 65, 0.10)',
    conflictBorder: 'rgba(214, 69, 65, 0.26)',
    conflictText: '#B23530',
    conflictDot: '#D64541',
    closedBg: 'rgba(222, 138, 30, 0.13)',
    closedBorder: 'rgba(222, 138, 30, 0.28)',
    closedText: '#9A5A0C',
    closedDot: '#DE8A1E',
    danger: '#D64541',
    dangerText: '#B23530',
    dangerSoft: 'rgba(214, 69, 65, 0.11)',
    warning: '#DE8A1E',
    warningSoft: 'rgba(222, 138, 30, 0.14)',
    success: '#3BAA6E',
    successSoft: 'rgba(59, 170, 110, 0.14)',
    scrim: 'rgba(10, 14, 20, 0.45)',
  },
  dark: {
    canvas: '#0B0F14',
    canvasTop: '#151D27',
    surface: '#141A22',
    surfaceElevated: '#1B232D',
    surfaceSubtle: '#1E2731',
    surfaceMuted: '#2B3541',
    chromeBg: 'rgba(20, 26, 34, 0.86)',
    separator: 'rgba(200, 215, 230, 0.10)',
    border: 'rgba(200, 215, 230, 0.10)',
    borderStrong: 'rgba(200, 215, 230, 0.22)',
    text: '#EEF2F6',
    textSecondary: '#C3CCD6',
    textMuted: '#8995A3',
    primary: '#E9EEF3',
    primaryDark: '#FFFFFF',
    primarySoft: 'rgba(233, 238, 243, 0.10)',
    primaryText: '#E9EEF3',
    onPrimary: '#0B0F14',
    accent: '#8BA1BC',
    accentSoft: 'rgba(139, 161, 188, 0.20)',
    onAccent: '#0B0F14',
    heroFrom: '#2E3946',
    heroTo: '#0D1217',
    onHero: '#F2F5F8',
    onHeroMuted: 'rgba(242, 245, 248, 0.64)',
    heroChip: 'rgba(255, 255, 255, 0.10)',
    heroChipBorder: 'rgba(255, 255, 255, 0.14)',
    // Status tokens
    freeBg: 'rgba(76, 196, 130, 0.16)',
    freeBorder: 'rgba(76, 196, 130, 0.34)',
    freeText: '#7AD9A4',
    freeDot: '#4CC482',
    ownBg: 'rgba(139, 161, 188, 0.20)',
    ownBorder: 'rgba(139, 161, 188, 0.40)',
    ownText: '#B4C6DB',
    ownDot: '#8BA1BC',
    bookedBg: 'rgba(137, 149, 163, 0.16)',
    bookedBorder: 'rgba(137, 149, 163, 0.30)',
    bookedText: '#A9B3BF',
    bookedDot: '#7D8896',
    conflictBg: 'rgba(240, 98, 90, 0.18)',
    conflictBorder: 'rgba(240, 98, 90, 0.38)',
    conflictText: '#F4847D',
    conflictDot: '#F0625A',
    closedBg: 'rgba(240, 165, 60, 0.18)',
    closedBorder: 'rgba(240, 165, 60, 0.38)',
    closedText: '#F5BE6E',
    closedDot: '#F0A53C',
    danger: '#F0625A',
    dangerText: '#F4847D',
    dangerSoft: 'rgba(240, 98, 90, 0.18)',
    warning: '#F0A53C',
    warningSoft: 'rgba(240, 165, 60, 0.18)',
    success: '#4CC482',
    successSoft: 'rgba(76, 196, 130, 0.18)',
    scrim: 'rgba(0, 0, 0, 0.62)',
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
  xs: 10,
  sm: 14,
  md: 18,
  lg: 24,
  xl: 30,
  full: 9999,
} as const;

/** Bottom space screens leave free for the floating tab bar. */
export const FLOATING_TAB_BAR_SPACE = 112;

export const IOSType = StyleSheet.create({
  /** Editorial headline: wrap bold words in a nested <Text style={displayBold}>. */
  displayLight: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '300',
    letterSpacing: -1,
  },
  displayBold: {
    fontWeight: '700',
    letterSpacing: -1,
  },
  largeTitle: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  title2: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: -0.6,
  },
  title3: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.4,
  },
  headline: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.3,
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
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '500',
    letterSpacing: -0.4,
  },
  overline: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.8,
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
        boxShadow: '0 1px 2px rgba(20, 30, 45, 0.04), 0 10px 28px rgba(20, 30, 45, 0.07)',
      } as ViewStyle,
      ios: {
        shadowColor: '#14202D',
        shadowOpacity: 0.08,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 6 },
      },
      android: {
        elevation: 2,
      },
      default: {},
    }) ?? {}
  );
}

export function getFloatingShadow(isDark: boolean): ViewStyle {
  return (
    Platform.select<ViewStyle>({
      web: {
        boxShadow: isDark
          ? '0 12px 36px rgba(0, 0, 0, 0.55)'
          : '0 12px 36px rgba(20, 30, 45, 0.16)',
      } as ViewStyle,
      ios: {
        shadowColor: '#000000',
        shadowOpacity: isDark ? 0.5 : 0.14,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 8,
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
