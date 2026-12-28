import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Full-screen greenhouse botanical photo background with a balanced luminous top veil
 * so headers & hero specimen stay airy and readable while lower frosted glass cards
 * refract the lush green greenhouse foliage beneath.
 */
export function AtmosphericBackdrop() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image
        source={require('@/assets/images/greenhouse-bg.jpg')}
        contentFit="cover"
        contentPosition="center"
        blurRadius={3}
        style={StyleSheet.absoluteFill}
      />

      {/* Luminous skylight veil at top transitioning to clear bokeh greens below */}
      <LinearGradient
        colors={[
          'rgba(246, 250, 244, 0.84)',
          'rgba(240, 247, 237, 0.56)',
          'rgba(232, 242, 228, 0.22)',
          'rgba(18, 36, 20, 0.14)',
        ]}
        locations={[0, 0.30, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
