import { SportType, UserRole } from '@/types/domain';

export const Palette = {
  light: {
    canvas: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceSubtle: '#F1F5F9',
    surfaceMuted: '#E2E8F0',
    border: '#E2E8F0',
    borderStrong: '#CBD5E1',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    primary: '#0D9488',
    primaryDark: '#0F766E',
    primarySoft: '#CCFBF1',
    primaryText: '#0F766E',
    onPrimary: '#FFFFFF',
    // Status tokens
    freeBg: '#ECFDF5',
    freeBorder: '#A7F3D0',
    freeText: '#047857',
    ownBg: '#EFF6FF',
    ownBorder: '#BFDBFE',
    ownText: '#1D4ED8',
    bookedBg: '#F1F5F9',
    bookedBorder: '#CBD5E1',
    bookedText: '#475569',
    conflictBg: '#FEF2F2',
    conflictBorder: '#FECACA',
    conflictText: '#B91C1C',
    closedBg: '#FFFBEB',
    closedBorder: '#FDE68A',
    closedText: '#B45309',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    success: '#059669',
    successSoft: '#D1FAE5',
  },
  dark: {
    canvas: '#0B1120',
    surface: '#111827',
    surfaceSubtle: '#1E293B',
    surfaceMuted: '#334155',
    border: '#1F2937',
    borderStrong: '#334155',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    primary: '#14B8A6',
    primaryDark: '#0D9488',
    primarySoft: '#134E4A',
    primaryText: '#5EEAD4',
    onPrimary: '#042F2E',
    // Status tokens
    freeBg: '#064E3B',
    freeBorder: '#047857',
    freeText: '#6EE7B7',
    ownBg: '#1E3A8A',
    ownBorder: '#2563EB',
    ownText: '#93C5FD',
    bookedBg: '#1E293B',
    bookedBorder: '#334155',
    bookedText: '#94A3B8',
    conflictBg: '#450A0A',
    conflictBorder: '#991B1B',
    conflictText: '#FCA5A5',
    closedBg: '#451A03',
    closedBorder: '#92400E',
    closedText: '#FCD34D',
    danger: '#EF4444',
    dangerSoft: '#450A0A',
    warning: '#F59E0B',
    warningSoft: '#451A03',
    success: '#10B981',
    successSoft: '#064E3B',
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
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
} as const;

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
