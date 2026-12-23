import { Platform, StyleSheet, ViewStyle } from 'react-native';

import { SportType, UserRole } from '@/types/domain';

export const Palette = {
  light: {
    canvas: '#EEF2FA',
    surface: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.86)' : '#FFFFFF',
    surfaceElevated: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.96)' : '#FFFFFF',
    surfaceSubtle: '#F1F5FB',
    surfaceMuted: '#DCE3F0',
    chromeBg: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.88)' : '#FFFFFF',
    separator: 'rgba(15, 23, 42, 0.08)',
    border: 'rgba(15, 23, 42, 0.10)',
    borderStrong: 'rgba(15, 23, 42, 0.20)',
    cardBorder: 'rgba(15, 23, 42, 0.08)',
    text: '#0F172A',
    textSecondary: '#334155',
    textMuted: '#64748B',
    primary: '#2F56D9',
    primaryDark: '#2447C2',
    primarySoft: 'rgba(47, 86, 217, 0.11)',
    primaryText: '#2447C2',
    onPrimary: '#FFFFFF',
    // Glassmorphism tokens (opaque on native to avoid Android elevation bleed)
    glassBg: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.84)' : '#FFFFFF',
    glassBgStrong: Platform.OS === 'web' ? 'rgba(255, 255, 255, 0.95)' : '#FFFFFF',
    glassBgSubtle: Platform.OS === 'web' ? 'rgba(241, 245, 251, 0.82)' : '#F4F7FC',
    glassBorder: 'rgba(15, 23, 42, 0.09)',
    glassStroke: 'rgba(15, 23, 42, 0.11)',
    glassHighlight: 'rgba(255, 255, 255, 0.95)',
    darkGlassBg: 'rgba(12, 28, 54, 0.68)',
    darkGlassBorder: 'rgba(255, 255, 255, 0.18)',
    // Stadium Hero & Volt Court Lime accent
    heroBg: '#0C1C36',
    heroSurface: '#13294A',
    heroText: '#FFFFFF',
    heroTextMuted: '#A9B3CF',
    heroBorder: 'rgba(255, 138, 42, 0.22)',
    accent: '#FF8A2A',
    accentText: '#0C1C36',
    accentSoft: 'rgba(255, 138, 42, 0.20)',
    // Status tokens
    freeBg: 'rgba(47, 86, 217, 0.11)',
    freeBorder: 'rgba(47, 86, 217, 0.28)',
    freeText: '#2447C2',
    freeDot: '#2F56D9',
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
    success: '#2F56D9',
    successSoft: 'rgba(47, 86, 217, 0.13)',
    scrim: 'rgba(7, 15, 12, 0.56)',
  },
  dark: {
    // Éjszakai csarnok – sötét téma
    canvas: '#070B14',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceElevated: '#0E1524',
    surfaceSubtle: 'rgba(255, 255, 255, 0.04)',
    surfaceMuted: '#1B2540',
    chromeBg: 'rgba(7, 11, 20, 0.86)',
    separator: 'rgba(255, 255, 255, 0.07)',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.18)',
    cardBorder: 'rgba(255, 255, 255, 0.08)',
    text: '#EEF2FF',
    textSecondary: '#C3CBE3',
    textMuted: '#8D98B8',
    primary: '#3D6BFF',
    primaryDark: '#2F56D9',
    primarySoft: 'rgba(61, 107, 255, 0.18)',
    primaryText: '#8FB4FF',
    onPrimary: '#FFFFFF',
    // Glass tokens
    glassBg: 'rgba(10, 18, 34, 0.75)',
    glassBgStrong: 'rgba(10, 18, 34, 0.92)',
    glassBgSubtle: 'rgba(255, 255, 255, 0.04)',
    glassBorder: 'rgba(255, 255, 255, 0.09)',
    glassStroke: 'rgba(255, 255, 255, 0.08)',
    glassHighlight: 'rgba(255, 255, 255, 0.12)',
    darkGlassBg: 'rgba(7, 11, 20, 0.7)',
    darkGlassBorder: 'rgba(143, 168, 255, 0.25)',
    // Hero & kiemelés
    heroBg: '#0C1C36',
    heroSurface: '#13294A',
    heroText: '#FFFFFF',
    heroTextMuted: '#A9B3CF',
    heroBorder: 'rgba(78, 130, 255, 0.35)',
    accent: '#FF8A2A',
    accentText: '#1A0E03',
    accentSoft: 'rgba(255, 138, 42, 0.16)',
    // Status tokens
    freeBg: 'rgba(255, 138, 42, 0.12)',
    freeBorder: 'rgba(255, 138, 42, 0.4)',
    freeText: '#FFB27A',
    freeDot: '#FF8A2A',
    ownBg: 'rgba(61, 107, 255, 0.18)',
    ownBorder: 'rgba(143, 168, 255, 0.4)',
    ownText: '#B9C9FF',
    ownDot: '#5C84FF',
    bookedBg: 'rgba(255, 255, 255, 0.04)',
    bookedBorder: 'rgba(255, 255, 255, 0.06)',
    bookedText: '#5B6785',
    bookedDot: '#3A4560',
    conflictBg: 'rgba(248, 113, 113, 0.16)',
    conflictBorder: 'rgba(248, 113, 113, 0.36)',
    conflictText: '#FCA5A5',
    conflictDot: '#F87171',
    closedBg: 'rgba(255, 255, 255, 0.03)',
    closedBorder: 'rgba(255, 255, 255, 0.14)',
    closedText: '#8D98B8',
    closedDot: '#5B6785',
    danger: '#FF7A6B',
    dangerText: '#FF9C8F',
    dangerSoft: 'rgba(255, 122, 107, 0.16)',
    warning: '#FF8A2A',
    warningSoft: 'rgba(255, 138, 42, 0.16)',
    success: '#5C84FF',
    successSoft: 'rgba(92, 132, 255, 0.18)',
    scrim: 'rgba(3, 6, 12, 0.72)',
  },
} as const;

export const Fonts = {
  light: 'AlbertSans_300Light',
  regular: 'AlbertSans_400Regular',
  medium: 'AlbertSans_500Medium',
  semibold: 'AlbertSans_600SemiBold',
  bold: 'AlbertSans_700Bold',
  /** Időpontok, nagy számok */
  serif: 'InstrumentSerif_400Regular',
  /** Logó felirat */
  logo: 'Urbanist_700Bold',
} as const;

/** Kék, izzó keretes gomb / kiemelés (Éjszakai csarnok) */
export const Glow = {
  border: 'rgba(78, 130, 255, 0.85)',
  fill: '#0A1122',
  icon: '#4C8DFF',
  lavender: '#B8BFDA',
  alabaster: '#E5E4E2',
} as const;

export function getGlowStyle(): ViewStyle {
  return (
    Platform.select<ViewStyle>({
      web: {
        boxShadow: '0 0 0 1px rgba(61,107,255,0.12), 0 0 18px rgba(61,107,255,0.35), inset 0 0 14px rgba(61,107,255,0.18)',
      } as ViewStyle,
      default: {
        shadowColor: '#3D6BFF',
        shadowOpacity: 0.55,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 0 },
        elevation: 6,
      },
    }) ?? {}
  );
}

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
    fontFamily: 'AlbertSans_300Light',
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '300',
    letterSpacing: -1,
  },
  title2: {
    fontFamily: 'AlbertSans_400Regular',
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '400',
    letterSpacing: -0.45,
  },
  title3: {
    fontFamily: 'AlbertSans_600SemiBold',
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headline: {
    fontFamily: 'AlbertSans_600SemiBold',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  body: {
    fontFamily: 'AlbertSans_400Regular',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
    letterSpacing: -0.15,
  },
  callout: {
    fontFamily: 'AlbertSans_500Medium',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  subhead: {
    fontFamily: 'AlbertSans_400Regular',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '400',
    letterSpacing: -0.05,
  },
  footnote: {
    fontFamily: 'AlbertSans_500Medium',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  caption: {
    fontFamily: 'AlbertSans_500Medium',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  sectionHeader: {
    fontFamily: 'AlbertSans_700Bold',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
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
        elevation: 0,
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
    color: '#2F56D9',
    darkColor: '#34D399',
    softBg: 'rgba(47, 86, 217, 0.14)',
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
