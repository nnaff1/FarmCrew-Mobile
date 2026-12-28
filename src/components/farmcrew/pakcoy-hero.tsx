import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient as SvgLinearGradient,
  Path,
  Polyline,
  RadialGradient,
  Stop,
} from 'react-native-svg';

import { FarmColors, FarmFonts, FarmShadow } from '@/constants/farmcrew-theme';

export type HeroFocusKey = 'canopy' | 'nutrient' | 'circulation' | 'netpots';

interface PakcoyHeroProps {
  healthScore: number;
  tdsPpm: number;
  temperature: number;
  humidity: number;
  pumpCircOn: boolean;
  pumpDoseOn: boolean;
  fanOn: boolean;
  lightOn: boolean;
  activeFocus: HeroFocusKey;
  emergencyLocked: boolean;
}

const RING_SIZE = 104;
const STROKE_WIDTH = 9;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function PakcoyHero({
  healthScore,
  tdsPpm,
  temperature,
  humidity,
  pumpCircOn,
  pumpDoseOn,
  fanOn,
  lightOn,
  activeFocus,
  emergencyLocked,
}: PakcoyHeroProps) {
  const scanY = useSharedValue(24);

  useEffect(() => {
    scanY.value = withRepeat(
      withSequence(
        withTiming(174, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
        withTiming(24, { duration: 2400, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [scanY]);

  const scanStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanY.value }],
  }));

  const progress = Math.max(0.05, Math.min(1, healthScore / 100));
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  const ringColorStart = emergencyLocked
    ? '#EF4444'
    : healthScore >= 80
      ? '#BAFA3E'
      : healthScore >= 60
        ? '#FBBF24'
        : '#F97316';
  const ringColorEnd = emergencyLocked
    ? '#DC2626'
    : healthScore >= 80
      ? '#4EA620'
      : healthScore >= 60
        ? '#F59E0B'
        : '#EA580C';

  const calloutContent = getCalloutContent(activeFocus, {
    tdsPpm,
    temperature,
    humidity,
    pumpCircOn,
    pumpDoseOn,
    fanOn,
    lightOn,
  });

  const calloutCardInner = (
    <View style={styles.calloutTextInner}>
      <Text style={styles.calloutTitle}>{calloutContent.title}</Text>
      <Text style={styles.calloutSub}>{calloutContent.subtitle}</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Central botanical Pakcoy SVG specimen */}
      <View style={styles.plantStage}>
        <Svg width={236} height={224} viewBox="0 0 236 224">
          <Defs>
            <RadialGradient id="aura" cx="50%" cy="52%" r="48%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
              <Stop offset="60%" stopColor="#E9F7DC" stopOpacity="0.58" />
              <Stop offset="100%" stopColor="#E9F7DC" stopOpacity="0" />
            </RadialGradient>
            <SvgLinearGradient id="leafOuterL" x1="15%" y1="0%" x2="90%" y2="100%">
              <Stop offset="0%" stopColor="#77C344" />
              <Stop offset="100%" stopColor="#2F6E1E" />
            </SvgLinearGradient>
            <SvgLinearGradient id="leafOuterR" x1="85%" y1="0%" x2="10%" y2="100%">
              <Stop offset="0%" stopColor="#8AD14C" />
              <Stop offset="100%" stopColor="#377B23" />
            </SvgLinearGradient>
            <SvgLinearGradient id="leafSideL" x1="10%" y1="10%" x2="90%" y2="95%">
              <Stop offset="0%" stopColor="#9CE252" />
              <Stop offset="100%" stopColor="#468F28" />
            </SvgLinearGradient>
            <SvgLinearGradient id="leafHero" x1="25%" y1="0%" x2="75%" y2="100%">
              <Stop offset="0%" stopColor="#B4F05B" />
              <Stop offset="48%" stopColor="#66B634" />
              <Stop offset="100%" stopColor="#35741E" />
            </SvgLinearGradient>
            <SvgLinearGradient id="stemBase" x1="50%" y1="0%" x2="50%" y2="100%">
              <Stop offset="0%" stopColor="#EDF7DE" />
              <Stop offset="55%" stopColor="#FAFDF5" />
              <Stop offset="100%" stopColor="#D7E7C8" />
            </SvgLinearGradient>
          </Defs>

          {/* Luminous studio aura (warmer full-spectrum tint when Grow Light 10W is ON) */}
          <Circle cx="118" cy="112" r="102" fill="url(#aura)" />
          {lightOn ? (
            <Ellipse cx="118" cy="36" rx="54" ry="18" fill="#FCE7F3" opacity="0.34" />
          ) : null}

          {/* Outer lush Pakcoy leaves */}
          <Path
            d="M99 150 C60 130, 30 82, 48 46 C66 20, 102 44, 112 90 C116 112, 111 136, 99 150 Z"
            fill="url(#leafOuterL)"
          />
          <Path
            d="M136 150 C174 130, 202 80, 184 44 C166 18, 130 44, 120 92 C116 112, 122 136, 136 150 Z"
            fill="url(#leafOuterR)"
          />

          {/* Secondary mid-layer leaf */}
          <Path
            d="M104 152 C74 138, 52 98, 64 68 C78 46, 106 62, 112 104 Z"
            fill="url(#leafSideL)"
            opacity="0.92"
          />

          {/* Center-hero large glossy Pakcoy leaf */}
          <Path
            d="M114 156 C80 134, 62 68, 90 22 C118 14, 158 56, 152 114 C149 140, 134 152, 114 156 Z"
            fill="url(#leafHero)"
          />
          {/* Subtle leaf specular sheen */}
          <Path
            d="M96 34 C112 32, 136 58, 138 96 C126 74, 106 52, 96 34 Z"
            fill="#FFFFFF"
            opacity="0.16"
          />
          {/* Crisp midrib and lateral veins */}
          <Path
            d="M114 151 Q113 88 94 31"
            stroke="#E4F9BD"
            strokeWidth="2.3"
            strokeLinecap="round"
            fill="none"
            opacity="0.9"
          />
          <Path
            d="M111 112 Q91 96 80 73 M114 93 Q131 79 142 60 M108 75 Q95 62 88 47 M111 128 Q130 118 141 102"
            stroke="#E4F9BD"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
            opacity="0.6"
          />

          {/* Jade-white Pakcoy stem base */}
          <Path
            d="M91 141 C89 164, 99 180, 118 180 C137 180, 147 164, 145 141 C134 149, 102 149, 91 141 Z"
            fill="url(#stemBase)"
          />
          <Path
            d="M102 145 C101 163, 108 176, 118 176 C128 176, 135 163, 134 145"
            fill="none"
            stroke="#C7DFB3"
            strokeWidth="1.25"
          />

          {/* Hydroponic root filaments & gentle water meniscus glow */}
          <Path
            d="M113 180 Q107 196 101 207 M118 181 Q118 199 120 211 M123 180 Q129 195 135 206"
            stroke="#8FB39A"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.75"
          />
          <Ellipse cx="118" cy="211" rx="34" ry="5" fill="#77C3A8" opacity="0.24" />
        </Svg>

        {/* Animated lime scan line */}
        <Animated.View pointerEvents="none" style={[styles.scanBeamWrap, scanStyle]}>
          <LinearGradient
            colors={['rgba(163, 230, 53, 0)', 'rgba(184, 244, 58, 0.50)', 'rgba(163, 230, 53, 0)']}
            style={styles.scanGlow}
          />
          <View style={styles.scanLine} />
        </Animated.View>
      </View>

      {/* Top-Right Frosted Circular Health Score Ring */}
      <View style={[styles.ringCard, FarmShadow]}>
        <View style={styles.ringInnerBackdrop}>
          <Svg width={RING_SIZE} height={RING_SIZE} style={styles.ringSvg}>
            <Defs>
              <SvgLinearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={ringColorStart} />
                <Stop offset="100%" stopColor={ringColorEnd} />
              </SvgLinearGradient>
            </Defs>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke="rgba(125, 209, 36, 0.16)"
              strokeWidth={STROKE_WIDTH}
              fill="rgba(255, 255, 255, 0.78)"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RADIUS}
              stroke="url(#scoreGrad)"
              strokeWidth={STROKE_WIDTH}
              strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
          <View style={styles.ringCenterText}>
            <Text style={styles.ringPercent}>{healthScore}%</Text>
            <Text style={styles.ringLabel}>Tank Health</Text>
          </View>
        </View>
      </View>

      {/* Bottom-Left Callout Node + Frosted Pill */}
      <View pointerEvents="none" style={styles.calloutOverlay}>
        <Svg width={155} height={74} viewBox="0 0 155 74" style={styles.calloutSvg}>
          <Polyline
            points="146,10 92,10 66,44"
            fill="none"
            stroke="rgba(255,255,255,0.95)"
            strokeWidth="2"
          />
          <Circle cx="146" cy="10" r="5" fill="#FFFFFF" />
          <Circle cx="146" cy="10" r="2.4" fill={FarmColors.limeMid} />
        </Svg>

        <View style={styles.calloutRow}>
          <View style={[styles.calloutCircle, FarmShadow]}>
            <LinearGradient
              colors={['#EFFBE0', '#C8EE9B']}
              style={styles.calloutInnerCircle}>
              <Ionicons name={calloutContent.icon} size={18} color={FarmColors.emeraldDark} />
            </LinearGradient>
          </View>

          <View style={[styles.calloutTextOuter, FarmShadow]}>
            {Platform.OS === 'ios' || Platform.OS === 'web' ? (
              <BlurView intensity={48} tint="light" style={styles.calloutBlur}>
                {calloutCardInner}
              </BlurView>
            ) : (
              <View style={styles.calloutBlur}>{calloutCardInner}</View>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

function getCalloutContent(
  focus: HeroFocusKey,
  data: {
    tdsPpm: number;
    temperature: number;
    humidity: number;
    pumpCircOn: boolean;
    pumpDoseOn: boolean;
    fanOn: boolean;
    lightOn: boolean;
  },
): { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap } {
  switch (focus) {
    case 'nutrient':
      return {
        title: 'Nutrisi AB Mix',
        subtitle: `${data.tdsPpm} ppm`,
        icon: 'water',
      };
    case 'circulation':
      return {
        title: '4 Kanal Relay',
        subtitle: data.pumpDoseOn
          ? 'Dosing Aktif'
          : data.pumpCircOn
            ? 'Sirkulasi ON'
            : data.fanOn
              ? 'Fan ON'
              : data.lightOn
                ? 'Grow Light ON'
                : 'Standby',
        icon: 'sync',
      };
    case 'netpots':
      return {
        title: 'Pakcoy',
        subtitle: '6 Netpot • 6.5L',
        icon: 'leaf',
      };
    case 'canopy':
    default:
      return {
        title: 'Kanopi',
        subtitle: `${data.temperature.toFixed(1)}°C • ${data.humidity}%`,
        icon: 'sunny',
      };
  }
}

const styles = StyleSheet.create({
  container: {
    height: 228,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginTop: 2,
  },
  plantStage: {
    width: 236,
    height: 224,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  scanBeamWrap: {
    position: 'absolute',
    top: 0,
    left: 28,
    right: 28,
    height: 22,
    justifyContent: 'center',
  },
  scanGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 12,
  },
  scanLine: {
    height: 2,
    backgroundColor: 'rgba(196, 250, 74, 0.94)',
    borderRadius: 2,
  },
  ringCard: {
    position: 'absolute',
    top: 8,
    right: 4,
    borderRadius: RING_SIZE / 2,
  },
  ringInnerBackdrop: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSvg: {
    transform: [{ rotate: '-90deg' }],
  },
  ringCenterText: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPercent: {
    fontFamily: FarmFonts.mono,
    fontSize: 21,
    fontWeight: '600',
    color: FarmColors.ink,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  ringLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    marginTop: 1,
  },
  calloutOverlay: {
    position: 'absolute',
    left: 2,
    bottom: 16,
    width: 185,
  },
  calloutSvg: {
    position: 'absolute',
    top: -34,
    left: 10,
  },
  calloutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  calloutCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    padding: 3,
  },
  calloutInnerCircle: {
    flex: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutTextOuter: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
  },
  calloutBlur: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
  },
  calloutTextInner: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  calloutTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  calloutSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
});
