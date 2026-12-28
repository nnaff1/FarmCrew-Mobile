import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { FarmColors, FarmRadius, FarmShadow } from '@/constants/farmcrew-theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  variant?: 'default' | 'strong' | 'danger' | 'warning';
}

export function GlassCard({
  children,
  style,
  intensity = 78,
  variant = 'default',
}: GlassCardProps) {
  const sheenColors: readonly [string, string, ...string[]] =
    variant === 'warning'
      ? [
          'rgba(255, 249, 242, 0.72)',
          'rgba(255, 242, 228, 0.42)',
          'rgba(255, 246, 236, 0.56)',
        ]
      : variant === 'danger'
        ? [
            'rgba(255, 244, 244, 0.72)',
            'rgba(254, 232, 232, 0.42)',
            'rgba(255, 240, 240, 0.56)',
          ]
        : variant === 'strong'
          ? [
              'rgba(255, 255, 255, 0.68)',
              'rgba(255, 255, 255, 0.36)',
              'rgba(255, 255, 255, 0.48)',
            ]
          : [
              'rgba(255, 255, 255, 0.56)',
              'rgba(255, 255, 255, 0.22)',
              'rgba(255, 255, 255, 0.14)',
              'rgba(255, 255, 255, 0.34)',
            ];

  const borderStyle =
    variant === 'danger'
      ? styles.borderDanger
      : variant === 'warning'
        ? styles.borderWarning
        : styles.borderDefault;

  return (
    <View style={[styles.outer, FarmShadow, style]}>
      <LiquidGlassSurface
        intensity={intensity}
        sheenColors={sheenColors}
        tintColor={
          variant === 'warning'
            ? 'rgba(255, 240, 224, 0.42)'
            : variant === 'danger'
              ? 'rgba(254, 226, 226, 0.42)'
              : 'rgba(255, 255, 255, 0.24)'
        }
        androidFallbackColor={
          variant === 'strong'
            ? 'rgba(255, 255, 255, 0.84)'
            : 'rgba(255, 255, 255, 0.74)'
        }
        style={[styles.inner, borderStyle]}>
        {children}
      </LiquidGlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderRadius: FarmRadius.lg,
    overflow: 'hidden',
  },
  inner: {
    borderRadius: FarmRadius.lg,
    borderWidth: 1.2,
    padding: 16,
  },
  borderDefault: {
    borderColor: FarmColors.glassBorder,
  },
  borderDanger: {
    borderColor: FarmColors.dangerBorder,
  },
  borderWarning: {
    borderColor: 'rgba(234, 88, 12, 0.36)',
  },
});
