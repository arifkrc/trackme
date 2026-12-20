import { Platform } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  bgGradientTop: string;
  bgGradientBottom: string;
  surface: string;
  surfaceElevated: string;
  surfaceSoft: string;
  surfaceTint: string;
  blue: string;
  blueMid: string;
  blueDeep: string;
  blueNavy: string;
  blueSky: string;
  blueLight: string;
  blueSoft: string;
  ink: string;
  inkSecondary: string;
  muted: string;
  mutedLight: string;
  border: string;
  borderSoft: string;
  gridLine: string;
  amber: string;
  amberBg: string;
  amberBorder: string;
  amberText: string;
  emerald: string;
  emeraldBg: string;
  emeraldSoft: string;
  rose: string;
  roseBg: string;
  roseSoft: string;
  danger: string;
  white: string;
  dockTint: string;
  dockBorder: string;
  dockFallbackTop: string;
  dockFallbackBottom: string;
  dropletTop: string;
  dropletMid: string;
  dropletBottom: string;
  dropletBorder: string;
  scrim: string;
  modalOverlay: string;
  spiralEmpty: string;
  spiralFutureStroke: string;
  spiralFutureFill: string;
  spiralCenterGlow: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#F4F8FF',
  bgGradientTop: '#E8F2FF',
  bgGradientBottom: '#F8FBFF',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSoft: '#EDF4FF',
  surfaceTint: '#F8FBFF',
  blue: '#007AFF',
  blueMid: '#2563EB',
  blueDeep: '#1D4ED8',
  blueNavy: '#1E40AF',
  blueSky: '#38BDF8',
  blueLight: '#DBEAFE',
  blueSoft: '#EFF6FF',
  ink: '#0F172A',
  inkSecondary: '#334155',
  muted: '#64748B',
  mutedLight: '#94A3B8',
  border: '#DCE9FD',
  borderSoft: '#EEF2F7',
  gridLine: '#E2EBF8',
  amber: '#F59E0B',
  amberBg: '#FFFBEB',
  amberBorder: '#FDE68A',
  amberText: '#B45309',
  emerald: '#10B981',
  emeraldBg: '#ECFDF5',
  emeraldSoft: 'rgba(16, 185, 129, 0.14)',
  rose: '#E11D48',
  roseBg: '#FFF1F2',
  roseSoft: 'rgba(225, 29, 72, 0.12)',
  danger: '#EF4444',
  white: '#FFFFFF',
  dockTint: 'rgba(238, 246, 255, 0.56)',
  dockBorder: 'rgba(255, 255, 255, 0.92)',
  dockFallbackTop: 'rgba(255, 255, 255, 0.88)',
  dockFallbackBottom: 'rgba(235, 244, 255, 0.78)',
  dropletTop: 'rgba(255, 255, 255, 0.96)',
  dropletMid: 'rgba(213, 234, 255, 0.65)',
  dropletBottom: 'rgba(0, 122, 255, 0.16)',
  dropletBorder: 'rgba(255, 255, 255, 0.96)',
  scrim: 'rgba(15, 23, 42, 0.18)',
  modalOverlay: 'rgba(15, 23, 42, 0.42)',
  spiralEmpty: '#CBD5E1',
  spiralFutureStroke: '#DCE8FA',
  spiralFutureFill: 'rgba(255, 255, 255, 0.72)',
  spiralCenterGlow: '#EFF6FF',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#0B1120',
  bgGradientTop: '#0F1A33',
  bgGradientBottom: '#080D18',
  surface: '#111A2E',
  surfaceElevated: '#16223A',
  surfaceSoft: '#192642',
  surfaceTint: '#141F36',
  blue: '#3898FF',
  blueMid: '#2563EB',
  blueDeep: '#1D4ED8',
  blueNavy: '#0F2557',
  blueSky: '#5AC8FA',
  blueLight: '#1E3A6E',
  blueSoft: 'rgba(56, 152, 255, 0.15)',
  ink: '#F8FAFC',
  inkSecondary: '#CBD5E1',
  muted: '#94A3B8',
  mutedLight: '#64748B',
  border: '#1F2F4D',
  borderSoft: '#1A2740',
  gridLine: '#1D2B44',
  amber: '#FBBF24',
  amberBg: 'rgba(251, 191, 36, 0.14)',
  amberBorder: 'rgba(251, 191, 36, 0.32)',
  amberText: '#FCD34D',
  emerald: '#34D399',
  emeraldBg: 'rgba(52, 211, 153, 0.16)',
  emeraldSoft: 'rgba(52, 211, 153, 0.18)',
  rose: '#FB7185',
  roseBg: 'rgba(251, 113, 133, 0.14)',
  roseSoft: 'rgba(251, 113, 133, 0.16)',
  danger: '#F87171',
  white: '#FFFFFF',
  dockTint: 'rgba(17, 26, 46, 0.65)',
  dockBorder: 'rgba(148, 197, 255, 0.22)',
  dockFallbackTop: 'rgba(22, 34, 58, 0.90)',
  dockFallbackBottom: 'rgba(12, 20, 38, 0.84)',
  dropletTop: 'rgba(90, 200, 250, 0.28)',
  dropletMid: 'rgba(56, 152, 255, 0.18)',
  dropletBottom: 'rgba(37, 99, 235, 0.28)',
  dropletBorder: 'rgba(147, 197, 253, 0.34)',
  scrim: 'rgba(0, 0, 0, 0.45)',
  modalOverlay: 'rgba(2, 6, 23, 0.68)',
  spiralEmpty: '#2B3B59',
  spiralFutureStroke: '#1D2B45',
  spiralFutureFill: 'rgba(22, 34, 58, 0.55)',
  spiralCenterGlow: '#162646',
};

export const COLORS = LIGHT_PALETTE;

export function getPalette(mode: ThemeMode): ThemePalette {
  return mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export function getCardShadow(mode: ThemeMode) {
  return Platform.select({
    ios: {
      shadowColor: mode === 'dark' ? '#000000' : '#0F2D6E',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: mode === 'dark' ? 0.32 : 0.07,
      shadowRadius: 16,
    },
    android: {
      elevation: mode === 'dark' ? 5 : 3,
    },
    default: {
      shadowColor: mode === 'dark' ? '#000000' : '#0F2D6E',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: mode === 'dark' ? 0.32 : 0.07,
      shadowRadius: 16,
    },
  });
}

export const CARD_SHADOW = getCardShadow('light');
