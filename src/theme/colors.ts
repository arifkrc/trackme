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
  segmentTrack: string;
  segmentPill: string;
  segmentPillBorder: string;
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
  emeraldBorder: string;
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
  bg: '#F7F7F5',
  bgGradientTop: '#F7F7F5',
  bgGradientBottom: '#F7F7F5',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceSoft: '#F3F6FA',
  surfaceTint: '#F8FAFC',
  segmentTrack: '#F2F5F9',
  segmentPill: '#FFFFFF',
  segmentPillBorder: '#E4E9F1',
  blue: '#0B63E5',
  blueMid: '#1D6FE8',
  blueDeep: '#094EB8',
  blueNavy: '#1E3A8A',
  blueSky: '#38BDF8',
  blueLight: '#DBEAFE',
  blueSoft: 'rgba(11, 99, 229, 0.09)',
  ink: '#0F172A',
  inkSecondary: '#334155',
  muted: '#64748B',
  mutedLight: '#94A3B8',
  border: '#E6EAF0',
  borderSoft: '#EFF2F7',
  gridLine: '#E8ECF2',
  amber: '#D97706',
  amberBg: '#FFFBEB',
  amberBorder: '#FDE68A',
  amberText: '#B45309',
  emerald: '#059669',
  emeraldBg: '#ECFDF5',
  emeraldSoft: 'rgba(5, 150, 105, 0.13)',
  emeraldBorder: 'rgba(5, 150, 105, 0.36)',
  rose: '#E11D48',
  roseBg: '#FFF1F2',
  roseSoft: 'rgba(225, 29, 72, 0.11)',
  danger: '#E11D48',
  white: '#FFFFFF',
  dockTint: 'rgba(236, 245, 255, 0.72)',
  dockBorder: 'rgba(15, 58, 138, 0.16)',
  dockFallbackTop: 'rgba(255, 255, 255, 0.92)',
  dockFallbackBottom: 'rgba(232, 243, 255, 0.86)',
  dropletTop: 'rgba(255, 255, 255, 0.96)',
  dropletMid: 'rgba(213, 234, 255, 0.65)',
  dropletBottom: 'rgba(0, 122, 255, 0.16)',
  dropletBorder: 'rgba(255, 255, 255, 0.96)',
  scrim: 'rgba(15, 23, 42, 0.16)',
  modalOverlay: 'rgba(15, 23, 42, 0.40)',
  spiralEmpty: '#CBD5E1',
  spiralFutureStroke: '#DCE3EC',
  spiralFutureFill: 'rgba(255, 255, 255, 0.78)',
  spiralCenterGlow: '#F1F5FA',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#0F1115',
  bgGradientTop: '#0F1115',
  bgGradientBottom: '#0F1115',
  surface: '#181C24',
  surfaceElevated: '#1E232D',
  surfaceSoft: '#232936',
  surfaceTint: '#1C212B',
  segmentTrack: '#131720',
  segmentPill: '#283040',
  segmentPillBorder: '#3A455A',
  blue: '#3B82F6',
  blueMid: '#2563EB',
  blueDeep: '#1D4ED8',
  blueNavy: '#172554',
  blueSky: '#60A5FA',
  blueLight: '#1E3A5F',
  blueSoft: 'rgba(59, 130, 246, 0.16)',
  ink: '#F8FAFC',
  inkSecondary: '#D6DEE8',
  muted: '#94A3B8',
  mutedLight: '#64748B',
  border: '#2A3140',
  borderSoft: '#222835',
  gridLine: '#262D3B',
  amber: '#FBBF24',
  amberBg: 'rgba(251, 191, 36, 0.12)',
  amberBorder: 'rgba(251, 191, 36, 0.28)',
  amberText: '#FCD34D',
  emerald: '#34D399',
  emeraldBg: 'rgba(52, 211, 153, 0.14)',
  emeraldSoft: 'rgba(52, 211, 153, 0.16)',
  emeraldBorder: 'rgba(52, 211, 153, 0.38)',
  rose: '#FB7185',
  roseBg: 'rgba(251, 113, 133, 0.13)',
  roseSoft: 'rgba(251, 113, 133, 0.15)',
  danger: '#FB7185',
  white: '#FFFFFF',
  dockTint: 'rgba(17, 28, 52, 0.78)',
  dockBorder: 'rgba(147, 197, 253, 0.34)',
  dockFallbackTop: 'rgba(24, 38, 66, 0.93)',
  dockFallbackBottom: 'rgba(14, 24, 46, 0.89)',
  dropletTop: 'rgba(90, 200, 250, 0.28)',
  dropletMid: 'rgba(56, 152, 255, 0.18)',
  dropletBottom: 'rgba(37, 99, 235, 0.28)',
  dropletBorder: 'rgba(147, 197, 253, 0.34)',
  scrim: 'rgba(0, 0, 0, 0.45)',
  modalOverlay: 'rgba(0, 0, 0, 0.68)',
  spiralEmpty: '#334155',
  spiralFutureStroke: '#2D3546',
  spiralFutureFill: 'rgba(28, 33, 43, 0.68)',
  spiralCenterGlow: '#1F2633',
};

export const COLORS = LIGHT_PALETTE;

export function getPalette(mode: ThemeMode): ThemePalette {
  return mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

export function getCardShadow(mode: ThemeMode) {
  return Platform.select({
    ios: {
      shadowColor: mode === 'dark' ? '#000000' : '#111827',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: mode === 'dark' ? 0.22 : 0.04,
      shadowRadius: 8,
    },
    android: {
      elevation: mode === 'dark' ? 3 : 1,
    },
    default: {
      shadowColor: mode === 'dark' ? '#000000' : '#111827',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: mode === 'dark' ? 0.22 : 0.04,
      shadowRadius: 8,
    },
  });
}

export const CARD_SHADOW = getCardShadow('light');
