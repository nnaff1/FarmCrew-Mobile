import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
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
  const reducedMotion = useReducedMotion();
  const scanY = useSharedValue(22);
  const breeze = useSharedValue(0);
  const breath = useSharedValue(0);
  const waterPulse = useSharedValue(0);
  const inspectTilt = useSharedValue(0);

  const cycleMs = fanOn ? 1850 : 3400;
  const activeWater = pumpCircOn || pumpDoseOn;

  useEffect(() => {
    if (reducedMotion) {
      scanY.value = 96;
      breeze.value = 0;
      breath.value = 0;
      waterPulse.value = 0;
      return;
    }

    scanY.value = withRepeat(
      withSequence(
        withTiming(168, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
        withTiming(22, { duration: 2500, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );

    breeze.value = withRepeat(
      withSequence(
        withTiming(1, { duration: cycleMs, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: cycleMs, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );

    breath.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );

    waterPulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: activeWater ? 950 : 2100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: activeWater ? 950 : 2100, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [activeWater, breath, breeze, cycleMs, reducedMotion, scanY, waterPulse]);

  const scanStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanY.value }],
  }));

  const stage3dStyle = useAnimatedStyle(() => {
    const idleYaw = breeze.value * (fanOn ? 3.8 : 1.6);
    const pressYaw = inspectTilt.value * 8;
    const pressPitch = inspectTilt.value * 4;
    const pressScale = 1 + inspectTilt.value * 0.04;
    return {
      transform: [
        { perspective: 720 },
        { rotateY: `${idleYaw + pressYaw}deg` },
        { rotateX: `${interpolate(breath.value, [0, 1], [-1.2, 1.5]) + pressPitch}deg` },
        { translateY: interpolate(breath.value, [0, 1], [1.5, -2.5]) },
        { scale: pressScale },
      ],
    };
  });

  const backCrownStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 720 },
      { rotateY: `${breeze.value * (fanOn ? -5.5 : -2.2)}deg` },
      { rotateZ: `${breeze.value * (fanOn ? -2.4 : -0.9)}deg` },
      { scale: interpolate(breath.value, [0, 1], [0.99, 1.015]) },
    ],
  }));

  const midRosetteStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 720 },
      { rotateY: `${breeze.value * (fanOn ? 4.2 : 1.8)}deg` },
      { rotateZ: `${breeze.value * (fanOn ? 1.8 : 0.7)}deg` },
      { translateY: interpolate(breath.value, [0, 1], [0.8, -1.6]) },
    ],
  }));

  const frontLeafStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 720 },
      { rotateX: `${interpolate(breath.value, [0, 1], [1.5, -2.4])}deg` },
      { rotateY: `${breeze.value * (fanOn ? 6.4 : 2.6)}deg` },
      { rotateZ: `${breeze.value * (fanOn ? 1.4 : 0.5)}deg` },
    ],
  }));

  const meniscusStyle = useAnimatedStyle(() => ({
    opacity: interpolate(waterPulse.value, [0, 1], [activeWater ? 0.34 : 0.16, activeWater ? 0.78 : 0.34]),
    transform: [{ scaleX: interpolate(waterPulse.value, [0, 1], [0.94, activeWater ? 1.12 : 1.03]) }],
  }));

  const handlePressIn = () => {
    if (reducedMotion) return;
    inspectTilt.value = withSpring(1, { damping: 14, stiffness: 180 });
  };

  const handlePressOut = () => {
    if (reducedMotion) return;
    inspectTilt.value = withSpring(0, { damping: 16, stiffness: 150 });
  };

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
      {/* Lightweight 3D Multi-Layer Botanical Pakcoy Stage */}
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityLabel="Spesimen 3D Pakcoy hidroponik"
        style={styles.plantStage}>
        <Animated.View style={[styles.stageInner, stage3dStyle]}>
          {/* Layer 0: Studio Aura, Water Meniscus & Grow Light Rim */}
          <Svg width={236} height={224} viewBox="0 0 236 224" style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="studioAura" cx="50%" cy="48%" r="48%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
                <Stop offset="56%" stopColor="#E4F7D2" stopOpacity="0.54" />
                <Stop offset="100%" stopColor="#E4F7D2" stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="floorShadow" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor="#1B3E17" stopOpacity="0.24" />
                <Stop offset="70%" stopColor="#1B3E17" stopOpacity="0.08" />
                <Stop offset="100%" stopColor="#1B3E17" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Circle cx="118" cy="110" r="104" fill="url(#studioAura)" />
            {lightOn ? (
              <Ellipse cx="118" cy="30" rx="58" ry="20" fill="#FDE68A" opacity="0.28" />
            ) : null}
            <Ellipse cx="118" cy="208" rx="48" ry="9" fill="url(#floorShadow)" />
          </Svg>

          {/* Animated Hydroponic Water Ripple Ring */}
          <Animated.View pointerEvents="none" style={[styles.meniscusRing, meniscusStyle]} />

          {/* Layer 1: Back Crown Leaves (Deep Cupped 3D Shadow Layer) */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, backCrownStyle]}>
            <Svg width={236} height={224} viewBox="0 0 236 224">
              <Defs>
                <SvgLinearGradient id="backLeafLeft" x1="12%" y1="0%" x2="88%" y2="100%">
                  <Stop offset="0%" stopColor="#65B832" />
                  <Stop offset="52%" stopColor="#357A20" />
                  <Stop offset="100%" stopColor="#1C4912" />
                </SvgLinearGradient>
                <SvgLinearGradient id="backLeafRight" x1="88%" y1="0%" x2="12%" y2="100%">
                  <Stop offset="0%" stopColor="#72C63A" />
                  <Stop offset="52%" stopColor="#3D8724" />
                  <Stop offset="100%" stopColor="#1F5014" />
                </SvgLinearGradient>
                <SvgLinearGradient id="backCrownTop" x1="50%" y1="0%" x2="50%" y2="100%">
                  <Stop offset="0%" stopColor="#8ED948" />
                  <Stop offset="65%" stopColor="#469226" />
                  <Stop offset="100%" stopColor="#265A17" />
                </SvgLinearGradient>
              </Defs>

              {/* Center rear tall leaf */}
              <Path
                d="M104 142 C88 106, 86 44, 118 16 C150 42, 148 106, 132 142 Z"
                fill="url(#backCrownTop)"
              />
              {/* Left rear cupped leaf + underside fold */}
              <Path
                d="M98 148 C56 134, 22 86, 38 44 C52 14, 90 32, 108 86 C113 108, 109 132, 98 148 Z"
                fill="url(#backLeafLeft)"
              />
              <Path
                d="M42 54 C52 38, 76 46, 94 84"
                stroke="#A8E865"
                strokeWidth="1.4"
                strokeLinecap="round"
                fill="none"
                opacity="0.48"
              />
              {/* Right rear cupped leaf + rim light */}
              <Path
                d="M138 148 C180 132, 212 84, 194 42 C180 14, 142 32, 126 88 C122 110, 126 132, 138 148 Z"
                fill="url(#backLeafRight)"
              />
              <Path
                d="M190 50 C178 36, 154 48, 138 86"
                stroke="#B8F274"
                strokeWidth="1.5"
                strokeLinecap="round"
                fill="none"
                opacity="0.52"
              />
            </Svg>
          </Animated.View>

          {/* Layer 2: Mid Rosette Leaves, Cast Shadows & Hydroponic Roots */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, midRosetteStyle]}>
            <Svg width={236} height={224} viewBox="0 0 236 224">
              <Defs>
                <SvgLinearGradient id="midLeafL" x1="15%" y1="0%" x2="90%" y2="100%">
                  <Stop offset="0%" stopColor="#9FE44E" />
                  <Stop offset="48%" stopColor="#58AA2C" />
                  <Stop offset="100%" stopColor="#2A6319" />
                </SvgLinearGradient>
                <SvgLinearGradient id="midLeafR" x1="85%" y1="0%" x2="10%" y2="100%">
                  <Stop offset="0%" stopColor="#AEED59" />
                  <Stop offset="50%" stopColor="#62B531" />
                  <Stop offset="100%" stopColor="#306E1D" />
                </SvgLinearGradient>
                <SvgLinearGradient id="petioleShadeL" x1="0%" y1="0%" x2="100%" y2="50%">
                  <Stop offset="0%" stopColor="#DCECCF" />
                  <Stop offset="55%" stopColor="#F8FCF3" />
                  <Stop offset="100%" stopColor="#B8D2A7" />
                </SvgLinearGradient>
                <SvgLinearGradient id="petioleShadeR" x1="100%" y1="0%" x2="0%" y2="50%">
                  <Stop offset="0%" stopColor="#DCECCF" />
                  <Stop offset="55%" stopColor="#F7FBF1" />
                  <Stop offset="100%" stopColor="#B5CFA3" />
                </SvgLinearGradient>
              </Defs>

              {/* Soft ambient occlusion cast shadows behind front leaves */}
              <Path
                d="M84 148 C62 128, 52 94, 70 64 C84 88, 96 118, 96 148 Z"
                fill="#12320C"
                opacity="0.22"
              />
              <Path
                d="M150 148 C172 128, 182 94, 164 64 C150 88, 138 118, 138 148 Z"
                fill="#12320C"
                opacity="0.22"
              />

              {/* Mid left & right overlapping leaves */}
              <Path
                d="M101 149 C64 134, 44 90, 58 56 C74 34, 106 54, 112 104 Z"
                fill="url(#midLeafL)"
              />
              <Path
                d="M134 149 C171 134, 190 90, 176 56 C160 34, 128 54, 122 104 Z"
                fill="url(#midLeafR)"
              />

              {/* Sculpted white-jade outer stalks curving into bulb */}
              <Path
                d="M82 132 C80 156, 91 174, 108 176 C100 164, 96 148, 98 134 Z"
                fill="url(#petioleShadeL)"
              />
              <Path
                d="M154 132 C156 156, 145 174, 128 176 C136 164, 140 148, 138 134 Z"
                fill="url(#petioleShadeR)"
              />

              {/* Trailing aerated hydroponic root filaments */}
              <Path
                d="M106 184 Q99 197 95 208 M112 186 Q109 201 107 212 M118 186 Q119 202 121 214 M124 185 Q129 200 133 211 M130 183 Q136 196 141 206"
                stroke="#9EC2A8"
                strokeWidth="1.45"
                strokeLinecap="round"
                fill="none"
                opacity="0.78"
              />
            </Svg>
          </Animated.View>

          {/* Layer 3: Front Hero Glossy Leaf, Specular Droplets & 3D Netpot Basket */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, frontLeafStyle]}>
            <Svg width={236} height={224} viewBox="0 0 236 224">
              <Defs>
                <SvgLinearGradient id="heroLeafGrad" x1="20%" y1="0%" x2="82%" y2="100%">
                  <Stop offset="0%" stopColor="#CAF764" />
                  <Stop offset="34%" stopColor="#81D43D" />
                  <Stop offset="76%" stopColor="#469924" />
                  <Stop offset="100%" stopColor="#286117" />
                </SvgLinearGradient>
                <SvgLinearGradient id="heroHighlight" x1="25%" y1="0%" x2="70%" y2="100%">
                  <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
                  <Stop offset="55%" stopColor="#E9FFBC" stopOpacity="0.14" />
                  <Stop offset="100%" stopColor="#E9FFBC" stopOpacity="0" />
                </SvgLinearGradient>
                <SvgLinearGradient id="frontStalk" x1="15%" y1="0%" x2="85%" y2="100%">
                  <Stop offset="0%" stopColor="#F0F8E4" />
                  <Stop offset="48%" stopColor="#FFFFFF" />
                  <Stop offset="100%" stopColor="#C9DDBB" />
                </SvgLinearGradient>
                <SvgLinearGradient id="netpotBody" x1="0%" y1="0%" x2="100%" y2="0%">
                  <Stop offset="0%" stopColor="#CFDCD2" />
                  <Stop offset="35%" stopColor="#FFFFFF" />
                  <Stop offset="72%" stopColor="#F4F8F4" />
                  <Stop offset="100%" stopColor="#B8C9BD" />
                </SvgLinearGradient>
              </Defs>

              {/* Center overlapping 3D hero leaf */}
              <Path
                d="M114 152 C78 130, 62 66, 91 21 C119 13, 160 54, 152 114 C149 139, 134 150, 114 152 Z"
                fill="url(#heroLeafGrad)"
              />
              {/* Specular glossy light-wrap across curved surface */}
              <Path
                d="M95 28 C115 24, 140 54, 142 96 C128 70, 108 48, 95 28 Z"
                fill="url(#heroHighlight)"
              />
              {/* Crisp 3D midrib & branching veins */}
              <Path
                d="M115 151 Q113 88 94 29"
                stroke="#ECFFD1"
                strokeWidth="2.8"
                strokeLinecap="round"
                fill="none"
                opacity="0.95"
              />
              <Path
                d="M112 115 Q90 98 78 73 M114 96 Q133 81 144 61 M109 76 Q95 62 88 46 M111 129 Q132 119 143 103 M105 56 Q97 46 93 36"
                stroke="#ECFFD1"
                strokeWidth="1.25"
                strokeLinecap="round"
                fill="none"
                opacity="0.68"
              />
              {/* Subtle specular water droplets on leaf */}
              <Circle cx="101" cy="68" r="2.2" fill="#FFFFFF" opacity="0.72" />
              <Circle cx="129" cy="92" r="1.6" fill="#FFFFFF" opacity="0.62" />

              {/* Bulbous 3D center jade-white petiole */}
              <Path
                d="M94 139 C92 158, 101 172, 118 172 C135 172, 144 158, 142 139 C132 147, 104 147, 94 139 Z"
                fill="url(#frontStalk)"
              />
              <Path
                d="M106 144 C106 158, 111 167, 118 167 C125 167, 130 158, 130 144"
                fill="none"
                stroke="#C5DCB3"
                strokeWidth="1.2"
              />

              {/* Sleek 3D White Hydroponic Netpot Basket */}
              <Path
                d="M84 162 L152 162 L144 185 C142 189, 134 191, 118 191 C102 191, 94 189, 92 185 Z"
                fill="url(#netpotBody)"
              />
              <Ellipse cx="118" cy="162" rx="35" ry="4.5" fill="#F8FBF7" stroke="#DCE6DE" strokeWidth="1" />
              {/* Vertical netpot aeration slots */}
              <Path
                d="M97 168 L99 184 M107 168 L108 186 M118 168 L118 186 M129 168 L128 186 M139 168 L137 184"
                stroke="#A5B8AA"
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.55"
              />
            </Svg>
          </Animated.View>
        </Animated.View>

        {/* Animated lime scan line */}
        <Animated.View pointerEvents="none" style={[styles.scanBeamWrap, scanStyle]}>
          <LinearGradient
            colors={['rgba(163, 230, 53, 0)', 'rgba(184, 244, 58, 0.50)', 'rgba(163, 230, 53, 0)']}
            style={styles.scanGlow}
          />
          <View style={styles.scanLine} />
        </Animated.View>
      </Pressable>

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
            : fanLabel(data.fanOn, data.lightOn),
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

function fanLabel(fanOn: boolean, lightOn: boolean): string {
  if (fanOn) return 'Fan ON';
  if (lightOn) return 'Grow Light ON';
  return 'Standby';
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
  stageInner: {
    width: 236,
    height: 224,
    position: 'relative',
  },
  meniscusRing: {
    position: 'absolute',
    bottom: 10,
    left: 72,
    width: 92,
    height: 14,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(119, 195, 168, 0.72)',
    backgroundColor: 'rgba(119, 195, 168, 0.16)',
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
