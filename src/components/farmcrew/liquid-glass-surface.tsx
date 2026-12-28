import { BlurView } from 'expo-blur';
import {
  GlassStyle,
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

interface LiquidGlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  glassStyle?: GlassStyle;
  tintColor?: string;
  sheenColors?: readonly [string, string, ...string[]];
  androidFallbackColor?: string;
}

export function supportsNativeLiquidGlass(): boolean {
  return (
    Platform.OS === 'ios' &&
    isLiquidGlassAvailable() &&
    isGlassEffectAPIAvailable()
  );
}

/**
 * Unified Liquid Glass surface:
 * - Native Apple Liquid Glass (`GlassView`) on iOS 26+
 * - High-clarity refractive `BlurView` (`tint="default"`, `saturate(180%)`) + specular
 *   liquid sheen on Web & earlier iOS
 * - Luminous translucent glass fallback on Android
 */
export function LiquidGlassSurface({
  children,
  style,
  intensity = 80,
  glassStyle = 'regular',
  tintColor = 'rgba(255, 255, 255, 0.24)',
  sheenColors = [
    'rgba(255, 255, 255, 0.54)',
    'rgba(255, 255, 255, 0.14)',
    'rgba(255, 255, 255, 0.04)',
    'rgba(255, 255, 255, 0.28)',
  ],
  androidFallbackColor = 'rgba(255, 255, 255, 0.78)',
}: LiquidGlassSurfaceProps) {
  const specularOverlay = (
    <LinearGradient
      pointerEvents="none"
      colors={sheenColors}
      locations={sheenColors.length === 4 ? [0, 0.28, 0.72, 1] : undefined}
      start={{ x: 0.1, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
  );

  if (supportsNativeLiquidGlass()) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        tintColor={tintColor}
        colorScheme="light"
        style={[styles.base, style]}>
        {specularOverlay}
        {children}
      </GlassView>
    );
  }

  if (Platform.OS === 'ios' || Platform.OS === 'web') {
    return (
      <BlurView
        intensity={intensity}
        tint="default"
        style={[
          styles.base,
          Platform.OS === 'web' && { backgroundColor: tintColor },
          style,
        ]}>
        {specularOverlay}
        {children}
      </BlurView>
    );
  }

  return (
    <View style={[styles.base, { backgroundColor: androidFallbackColor }, style]}>
      {specularOverlay}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    position: 'relative',
    overflow: 'hidden',
  },
});
