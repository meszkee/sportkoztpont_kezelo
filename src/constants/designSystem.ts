import { Platform, StyleSheet, ViewStyle } from 'react-native';

import { SportType, UserRole } from '@/types/domain';

export const Palette = {
  light: {
    canvas: '#EEF2EE',
    surface: 'rgba(255, 255, 255, 0.78)',
    surfaceElevated: 'rgba(255, 255, 255, 0.90)',
    surfaceSubtle: 'rgba(235, 240, 235, 0.72)',
    surfaceMuted: '#DCE2DC',
    chromeBg: 'rgba(246, 249, 246, 0.78)',
    separator: 'rgba(16, 25, 21, 0.09)',
    border: 'rgba(16, 25, 21, 0.09)',
    borderStrong: 'rgba(16, 25, 21, 0.20)',
    cardBorder: 'rgba(255, 255, 255, 0.85)',
    text: '#0E1914',
    textSecondary: '#3A4A42',
    textMuted: '#63736B',
    primary: '#0F7A52',
    primaryDark: '#0A5C3D',
    primarySoft: 'rgba(15, 122, 82, 0.12)',
    primaryText: '#0A6241',
    onPrimary: '#FFFFFF',
    // Glassmorphism tokens
    glassBg: 'rgba(255, 255, 255, 0.72)',
    glassBgStrong: 'rgba(255, 255, 255, 0.86)',
    glassBgSubtle: 'rgba(255, 255, 255, 0.50)',
    glassBorder: 'rgba(255, 255, 255, 0.85)',
    glassStroke: 'rgba(16, 25, 21, 0.08)',
    glassHighlight: 'rgba(255, 255, 255, 0.92)',
    darkGlassBg: 'rgba(14, 36, 28, 0.68)',
    darkGlassBorder: 'rgba(255, 255, 255, 0.18)',
    // Stadium Hero & Volt Court Lime accent
    heroBg: '#0E241C',
    heroSurface: '#16362A',
    heroText: '#FFFFFF',
    heroTextMuted: '#B2CBC0',
    heroBorder: 'rgba(200, 241, 53, 0.22)',
    accent: '#C8F135',
    accentText: '#0E241C',
    accentSoft: 'rgba(200, 241, 53, 0.20)',
    // Status tokens
    freeBg: 'rgba(15, 122, 82, 0.11)',
    freeBorder: 'rgba(15, 122, 82, 0.28)',
    freeText: '#0B6644',
    freeDot: '#0F7A52',
    ownBg: 'rgba(29, 95, 214, 0.11)',
    ownBorder: 'rgba(29, 95, 214, 0.28)',
    ownText: '#174EB6',
    ownDot: '#1D5FD6',
    bookedBg: 'rgba(104, 119, 111, 0.11)',
    bookedBorder: 'rgba(104, 119, 111, 0.22)',
    bookedText: '#55635C',
    bookedDot: '#7D8B84',
    conflictBg: 'rgba(217, 45, 32, 0.11)',
    conflictBorder: 'rgba(217, 45, 32, 0.28)',
    conflictText: '#B42318',
    conflictDot: '#D92D20',
    closedBg: 'rgba(217, 119, 6, 0.12)',
    closedBorder: 'rgba(217, 119, 6, 0.30)',
    closedText: '#9A4D00',
    closedDot: '#D97706',
    danger: '#D92D20',
    dangerText: '#B42318',
    dangerSoft: 'rgba(217, 45, 32, 0.12)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.14)',
    success: '#0F7A52',
    successSoft: 'rgba(15, 122, 82, 0.13)',
    scrim: 'rgba(7, 15, 12, 0.56)',
  },
  dark: {
    canvas: '#070D0B',
    surface: 'rgba(18, 32, 27, 0.68)',
    surfaceElevated: 'rgba(24, 42, 35, 0.84)',
    surfaceSubtle: 'rgba(255, 255, 255, 0.07)',
    surfaceMuted: '#243830',
    chromeBg: 'rgba(10, 19, 16, 0.78)',
    separator: 'rgba(255, 255, 255, 0.10)',
    border: 'rgba(255, 255, 255, 0.12)',
    borderStrong: 'rgba(255, 255, 255, 0.24)',
    cardBorder: 'rgba(255, 255, 255, 0.13)',
    text: '#F2F6F4',
    textSecondary: '#C8D6CF',
    textMuted: '#8CA096',
    primary: '#22C57E',
    primaryDark: '#16A366',
    primarySoft: 'rgba(34, 197, 126, 0.20)',
    primaryText: '#4ADE9A',
    onPrimary: '#061810',
    // Glassmorphism tokens
    glassBg: 'rgba(18, 32, 27, 0.66)',
    glassBgStrong: 'rgba(20, 36, 30, 0.84)',
    glassBgSubtle: 'rgba(255, 255, 255, 0.06)',
    glassBorder: 'rgba(255, 255, 255, 0.14)',
    glassStroke: 'rgba(255, 255, 255, 0.10)',
    glassHighlight: 'rgba(255, 255, 255, 0.20)',
    darkGlassBg: 'rgba(7, 15, 12, 0.72)',
    darkGlassBorder: 'rgba(210, 250, 70, 0.22)',
    // Stadium Hero & Volt Court Lime accent
    heroBg: '#0E2119',
    heroSurface: '#163227',
    heroText: '#FFFFFF',
    heroTextMuted: '#A8C2B7',
    heroBorder: 'rgba(210, 250, 70, 0.24)',
    accent: '#D2FA46',
    accentText: '#0E241C',
    accentSoft: 'rgba(210, 250, 70, 0.20)',
    // Status tokens
    freeBg: 'rgba(34, 197, 126, 0.17)',
    freeBorder: 'rgba(34, 197, 126, 0.36)',
    freeText: '#4ADE9A',
    freeDot: '#22C57E',
    ownBg: 'rgba(96, 165, 250, 0.18)',
    ownBorder: 'rgba(96, 165, 250, 0.38)',
    ownText: '#93C5FD',
    ownDot: '#60A5FA',
    bookedBg: 'rgba(140, 160, 150, 0.15)',
    bookedBorder: 'rgba(140, 160, 150, 0.28)',
    bookedText: '#B8C6BF',
    bookedDot: '#8CA096',
    conflictBg: 'rgba(248, 113, 113, 0.18)',
    conflictBorder: 'rgba(248, 113, 113, 0.38)',
    conflictText: '#FCA5A5',
    conflictDot: '#F87171',
    closedBg: 'rgba(251, 191, 36, 0.18)',
    closedBorder: 'rgba(251, 191, 36, 0.38)',
    closedText: '#FCD34D',
    closedDot: '#FBBF24',
    danger: '#F87171',
    dangerText: '#FCA5A5',
    dangerSoft: 'rgba(248, 113, 113, 0.20)',
    warning: '#FBBF24',
    warningSoft: 'rgba(251, 191, 36, 0.20)',
    success: '#22C57E',
    successSoft: 'rgba(34, 197, 126, 0.20)',
    scrim: 'rgba(0, 0, 0, 0.72)',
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
  sm: 12,
  md: 16,
  lg: 20,
  xl: 26,
  full: 9999,
} as const;

export const IOSType = StyleSheet.create({
  largeTitle: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    letterSpacing: -0.7,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.45,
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
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
    letterSpacing: -0.15,
  },
  callout: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  subhead: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '400',
    letterSpacing: -0.05,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  sectionHeader: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});

export function getCardShadow(isDark: boolean): ViewStyle {
  if (isDark) {
    return (
      Platform.select<ViewStyle>({
        web: {
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
        } as ViewStyle,
        default: {},
      }) ?? {}
    );
  }
  return (
    Platform.select<ViewStyle>({
      web: {
        boxShadow: '0 2px 6px rgba(14, 25, 20, 0.04), 0 12px 28px rgba(14, 25, 20, 0.06)',
      } as ViewStyle,
      ios: {
        shadowColor: '#0E1914',
        shadowOpacity: 0.07,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 4 },
      },
      android: {
        elevation: 2,
      },
      default: {},
    }) ?? {}
  );
}

export function getWebBlurStyle(blurPx = 22): ViewStyle {
  if (Platform.OS !== 'web') return {};
  return {
    backdropFilter: `blur(${blurPx}px) saturate(180%)`,
    WebkitBackdropFilter: `blur(${blurPx}px) saturate(180%)`,
  } as ViewStyle;
}

export function getGlassStyle(
  isDark: boolean,
  strength: 'subtle' | 'regular' | 'strong' = 'regular'
): ViewStyle {
  const pal = isDark ? Palette.dark : Palette.light;
  const bg =
    strength === 'subtle'
      ? pal.glassBgSubtle
      : strength === 'strong'
        ? pal.glassBgStrong
        : pal.glassBg;
  const blur = strength === 'subtle' ? 14 : strength === 'strong' ? 28 : 22;

  return {
    backgroundColor: bg,
    borderWidth: 1,
    borderColor: pal.glassBorder,
    ...getWebBlurStyle(blur),
    ...getCardShadow(isDark),
  };
}

export function getHeroScrimStyle(): ViewStyle {
  return (
    Platform.select<ViewStyle>({
      web: {
        backgroundImage:
          'linear-gradient(180deg, rgba(7,15,12,0.16) 0%, rgba(7,15,12,0.46) 50%, rgba(7,15,12,0.92) 100%)',
      } as ViewStyle,
      default: {
        backgroundColor: 'rgba(7, 15, 12, 0.50)',
      },
    }) ?? {}
  );
}

export const SPORT_ACCENTS: Record<
  SportType,
  { color: string; darkColor: string; softBg: string; darkSoftBg: string }
> = {
  foci: {
    color: '#0F7A52',
    darkColor: '#34D399',
    softBg: 'rgba(15, 122, 82, 0.14)',
    darkSoftBg: 'rgba(52, 211, 153, 0.20)',
  },
  kosarlabda: {
    color: '#D95D24',
    darkColor: '#FB923C',
    softBg: 'rgba(217, 93, 36, 0.14)',
    darkSoftBg: 'rgba(251, 146, 60, 0.20)',
  },
  kezilabda: {
    color: '#1D5FD6',
    darkColor: '#60A5FA',
    softBg: 'rgba(29, 95, 214, 0.14)',
    darkSoftBg: 'rgba(96, 165, 250, 0.20)',
  },
  vizilabda: {
    color: '#0284C7',
    darkColor: '#38BDF8',
    softBg: 'rgba(2, 132, 199, 0.14)',
    darkSoftBg: 'rgba(56, 189, 248, 0.20)',
  },
  egyeb: {
    color: '#475569',
    darkColor: '#94A3B8',
    softBg: 'rgba(71, 85, 105, 0.14)',
    darkSoftBg: 'rgba(148, 163, 184, 0.20)',
  },
};

export function getSportAccent(
  sport: SportType,
  isDark: boolean
): { color: string; softBg: string } {
  const entry = SPORT_ACCENTS[sport] ?? SPORT_ACCENTS.egyeb;
  return {
    color: isDark ? entry.darkColor : entry.color,
    softBg: isDark ? entry.darkSoftBg : entry.softBg,
  };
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
