import { Platform } from 'react-native';

export const FarmColors = {
  // Clean botanical canvas with rich color depth for glassmorphism
  canvasTop: '#F1F7ED',
  canvasMid: '#DCECD4',
  canvasBottom: '#B8D8B2',
  backdropMoss: '#2E7D43',
  backdropSage: '#78C850',

  // True translucent frosted glass surfaces (paired with BlurView over photo backdrop)
  glassSurface: 'rgba(255, 255, 255, 0.58)',
  glassSurfaceStrong: 'rgba(255, 255, 255, 0.72)',
  glassSurfaceSubtle: 'rgba(255, 255, 255, 0.46)',
  glassBorder: 'rgba(255, 255, 255, 0.88)',
  glassBorderMuted: 'rgba(255, 255, 255, 0.68)',

  // Deep high-contrast text hierarchy so text stays razor-sharp on glass
  ink: '#0A170E',
  inkSecondary: '#1E3325',
  inkMuted: '#3B5242',

  // Botanical lime-to-emerald accents
  limeBright: '#B8EE3B',
  limeMid: '#76CB20',
  emeraldDeep: '#35851C',
  emeraldDark: '#1F5810',
  mintGlow: 'rgba(163, 230, 53, 0.32)',

  // Semantic status dots & badges
  dotOptimal: '#4EB314',
  dotWarning: '#EA580C',
  dotInfo: '#0284C7',
  dotNeutral: '#1E3325',
  dotDanger: '#DC2626',

  // Safety / Emergency Stop
  dangerBg: '#DC2626',
  dangerBgDark: '#991B1B',
  dangerSoft: 'rgba(220, 38, 38, 0.14)',
  dangerBorder: 'rgba(220, 38, 38, 0.34)',

  warningSoft: 'rgba(234, 88, 12, 0.15)',
  infoSoft: 'rgba(2, 132, 199, 0.15)',
  optimalSoft: 'rgba(78, 179, 20, 0.16)',
} as const;

export const FarmShadow = Platform.select({
  ios: {
    shadowColor: '#0D2414',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
  },
  android: {
    elevation: 5,
  },
  default: {
    boxShadow: '0px 12px 30px rgba(13, 36, 20, 0.10), inset 0px 1px 0px rgba(255, 255, 255, 0.90)',
  },
});

export const DockShadow = Platform.select({
  ios: {
    shadowColor: '#0A2011',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
  },
  android: {
    elevation: 10,
  },
  default: {
    boxShadow: '0px 14px 34px rgba(10, 32, 17, 0.16)',
  },
});

export const FarmFonts = {
  sans: 'PlusJakartaSans',
  mono: 'JetBrainsMono',
} as const;

export const FarmRadius = {
  sm: 12,
  md: 18,
  lg: 24,
  xl: 30,
  pill: 999,
} as const;

export const PRD_LIMITS = {
  targetPpmMin: 800,
  targetPpmMax: 1050,
  targetTempMin: 24,
  targetTempMax: 28,
  maxDoseSec: 5,
  cooldownSec: 120,
  interlockCircSec: 15,
  watchdogSec: 10,
  netpotCount: 6,
  tankDimensions: '26 × 21 × 18 cm',
  tankCapacityLiters: 6.5,
} as const;
