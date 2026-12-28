import { Ionicons } from '@expo/vector-icons';
import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, FarmShadow, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { useFarmCrew } from '@/store/farmcrew-store';

type TimeRangeKey = '12h' | '24h' | '48h' | 'week' | 'month';

const TIME_RANGES: { key: TimeRangeKey; label: string; factor: number; hoursDone: number; totalHours: number }[] = [
  { key: '12h', label: '12h', factor: 1, hoursDone: 139, totalHours: 160 },
  { key: '24h', label: '24h', factor: 0.96, hoursDone: 142, totalHours: 160 },
  { key: '48h', label: '48h', factor: 0.93, hoursDone: 148, totalHours: 160 },
  { key: 'week', label: '1 Minggu', factor: 0.91, hoursDone: 152, totalHours: 160 },
  { key: 'month', label: '1 Bulan', factor: 0.95, hoursDone: 156, totalHours: 160 },
];

const BAR_COUNT = 52;

// 3-group dot-matrix pattern matching the reference card (cols of dot heights)
const ORANGE_COLS = [1, 2, 3, 2, 2, 2];
const GREEN_COLS = [1, 1, 2, 2, 1, 1];
const LIGHT_COLS = [2, 1, 1];

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function getSpectrumColor(index: number, total: number, healthRatio: number): string {
  const t = index / Math.max(1, total - 1);
  // Shift neutral zone slightly earlier when tank health is high
  const greenStart = 0.56 - (healthRatio - 0.5) * 0.22;

  if (t < 0.28) {
    const localT = t / 0.28;
    const r = lerpChannel(224, 214, localT);
    const g = lerpChannel(106, 156, localT);
    const b = lerpChannel(84, 118, localT);
    return `rgb(${r}, ${g}, ${b})`;
  }
  if (t < greenStart) {
    const localT = (t - 0.28) / Math.max(0.01, greenStart - 0.28);
    const r = lerpChannel(214, 174, localT);
    const g = lerpChannel(156, 192, localT);
    const b = lerpChannel(118, 166, localT);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const localT = (t - greenStart) / Math.max(0.01, 1 - greenStart);
  const r = lerpChannel(166, 98, localT);
  const g = lerpChannel(202, 176, localT);
  const b = lerpChannel(140, 42, localT);
  return `rgb(${r}, ${g}, ${b})`;
}

export default function MonitoringScreen() {
  const insets = useSafeAreaInsets();
  const {
    telemetry,
    healthScore,
    netpots,
    latestAgentRun,
    emergencyLocked,
    runAgentTick,
    setQuickSheetOpen,
  } = useFarmCrew();

  const [rangeKey, setRangeKey] = useState<TimeRangeKey>('12h');
  const [unitIndex, setUnitIndex] = useState(0); // 0 = whole tank, 1..6 = Netpot #1..#6
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  const unitLabels = useMemo(
    () => [
      'Pakcoy Bak #01 • 6 Netpot',
      ...netpots.map((np) => `${np.label} • Vigor ${np.vigorScore}%`),
    ],
    [netpots],
  );

  const activeRange = TIME_RANGES.find((r) => r.key === rangeKey) ?? TIME_RANGES[0];

  const matchRate = useMemo(() => {
    const unitOffset = unitIndex === 0 ? 0 : (unitIndex % 2 === 0 ? -1 : 1);
    const raw = Math.round(healthScore * activeRange.factor + unitOffset);
    return Math.max(40, Math.min(99, raw));
  }, [activeRange.factor, healthScore, unitIndex]);

  const deltaBadge = useMemo(() => {
    if (emergencyLocked) return 'STOP';
    if (telemetry.tdsPpm < PRD_LIMITS.targetPpmMin) return '-18%';
    if (telemetry.temperature > PRD_LIMITS.targetTempMax) return '-9%';
    return `+${Math.max(6, Math.round((healthScore - 75) * 0.75))}%`;
  }, [emergencyLocked, healthScore, telemetry.tdsPpm, telemetry.temperature]);

  const spectrumBars = useMemo(() => {
    const ratio = healthScore / 100;
    return Array.from({ length: BAR_COUNT }, (_, idx) => {
      const wave = Math.sin((idx + unitIndex * 3) * 0.32) * 3.5;
      const height = Math.round(28 + wave);
      return {
        idx,
        height,
        color: getSpectrumColor(idx, BAR_COUNT, ratio),
      };
    });
  }, [healthScore, unitIndex]);

  const cycleUnit = (delta: number) => {
    setUnitIndex((prev) => (prev + delta + unitLabels.length) % unitLabels.length);
  };

  const handleRescan = () => {
    runAgentTick();
    setScanStatus('Re-scan 4 Agen selesai — insight diperbarui.');
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const iconButton = (icon: keyof typeof Ionicons.glyphMap, onPress: () => void, label: string) => (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.topIconOuter, FarmShadow, pressed && { opacity: 0.78 }]}>
      <LiquidGlassSurface
        intensity={76}
        tintColor="rgba(255, 255, 255, 0.24)"
        androidFallbackColor="rgba(255, 255, 255, 0.78)"
        style={styles.topIconInner}>
        <Ionicons name={icon} size={19} color={FarmColors.ink} />
      </LiquidGlassSurface>
    </Pressable>
  );

  return (
    <View style={styles.root}>
      <AtmosphericBackdrop />

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 10, 20),
            paddingBottom: Math.max(insets.bottom + 28, 34),
          },
        ]}>
        {/* Top Nav Header (matching reference Sprout Monitoring) */}
        <View style={styles.topNav}>
          {iconButton('chevron-back', handleBack, 'Kembali ke Status')}
          <Text style={styles.navTitle}>Pakcoy Monitoring</Text>
          {iconButton('options-outline', () => setQuickSheetOpen(true), 'Buka Aksi Cepat & Simulator')}
        </View>

        {/* Horizontal Time-Range Pill Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rangeRow}>
          {TIME_RANGES.map((item) => {
            const active = rangeKey === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setRangeKey(item.key)}
                style={[styles.rangeChipOuter, FarmShadow]}>
                {active ? (
                  <LinearGradient
                    colors={[FarmColors.limeMid, FarmColors.emeraldDeep]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.rangeChipActive}>
                    <Text style={styles.rangeTextActive}>{item.label}</Text>
                  </LinearGradient>
                ) : (
                  <View style={styles.rangeChipInactive}>
                    <Text style={styles.rangeTextInactive}>{item.label}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Top Frosted Card: Tank Block & Spectrum Match Rate */}
        <GlassCard variant="strong" style={styles.blockCard}>
          <View style={styles.blockHeader}>
            <Text style={styles.blockTitle}>Pakcoy - Bak #01</Text>
            <View style={styles.deltaPill}>
              <Text style={styles.deltaText}>{deltaBadge}</Text>
            </View>
          </View>

          {/* Spectrum Vertical Bar Chart */}
          <View style={styles.spectrumWrap}>
            <Svg width="100%" height={40} viewBox={`0 0 ${BAR_COUNT * 6} 40`} preserveAspectRatio="none">
              {spectrumBars.map((bar) => (
                <Rect
                  key={bar.idx}
                  x={bar.idx * 6 + 1.5}
                  y={(40 - bar.height) / 2}
                  width={2.6}
                  height={bar.height}
                  rx={1.3}
                  fill={bar.color}
                />
              ))}
            </Svg>
          </View>

          <View style={styles.matchRow}>
            <Text style={styles.matchLabel}>Target Match Rate</Text>
            <Text style={styles.matchValue}>{matchRate}% hari ini</Text>
          </View>

          {/* Sub-unit selector bar (< Mossco Tree - A1201 >) */}
          <View style={styles.unitSelector}>
            <Pressable
              onPress={() => cycleUnit(-1)}
              accessibilityLabel="Unit sebelumnya"
              style={({ pressed }) => [styles.unitArrowBtn, pressed && { opacity: 0.7 }]}>
              <Ionicons name="chevron-back" size={16} color={FarmColors.ink} />
            </Pressable>

            <Text numberOfLines={1} style={styles.unitLabel}>
              {unitLabels[unitIndex]}
            </Text>

            <Pressable
              onPress={() => cycleUnit(1)}
              accessibilityLabel="Unit berikutnya"
              style={({ pressed }) => [styles.unitArrowBtn, pressed && { opacity: 0.7 }]}>
              <Ionicons name="chevron-forward" size={16} color={FarmColors.ink} />
            </Pressable>
          </View>
        </GlassCard>

        {/* Bottom Frosted Card: Photosynthesis / Nutrient Cycle + Dot Matrix + Botanical Branch + AI Insights */}
        <GlassCard style={styles.cycleCard}>
          {/* Decorative Pakcoy botanical branch entering from right edge */}
          <View pointerEvents="none" style={styles.branchArtwork}>
            <Svg width={155} height={155} viewBox="0 0 155 155">
              <Defs>
                <SvgLinearGradient id="branchLeafA" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#9FE153" />
                  <Stop offset="100%" stopColor="#35741E" />
                </SvgLinearGradient>
                <SvgLinearGradient id="branchLeafB" x1="0%" y1="0%" x2="100%" y2="100%">
                  <Stop offset="0%" stopColor="#77C344" />
                  <Stop offset="100%" stopColor="#265A17" />
                </SvgLinearGradient>
                <SvgLinearGradient id="stemWood" x1="0%" y1="50%" x2="100%" y2="50%">
                  <Stop offset="0%" stopColor="#6C8C57" />
                  <Stop offset="100%" stopColor="#3E5835" />
                </SvgLinearGradient>
              </Defs>

              {/* Main organic hydroponic stem from right edge */}
              <Path
                d="M158 58 C126 62, 106 48, 86 28 C76 18, 62 20, 56 26 C64 32, 74 34, 82 44 C98 62, 124 76, 158 76 Z"
                fill="url(#stemWood)"
                opacity="0.88"
              />
              {/* Sprouting botanical Pakcoy leaves along the stem */}
              <Path
                d="M84 44 C64 36, 42 46, 36 66 C56 72, 76 64, 84 44 Z"
                fill="url(#branchLeafA)"
              />
              <Path
                d="M108 62 C92 78, 92 100, 108 112 C122 98, 122 76, 108 62 Z"
                fill="url(#branchLeafB)"
              />
              <Path
                d="M66 28 C52 14, 34 18, 28 32 C42 40, 58 36, 66 28 Z"
                fill="url(#branchLeafA)"
              />
              <Path
                d="M78 48 Q58 53 42 63"
                stroke="#E4F9BD"
                strokeWidth="1.2"
                fill="none"
                opacity="0.7"
              />
            </Svg>
          </View>

          <View style={styles.cycleHeader}>
            <Text style={styles.cycleTitle}>Fotosintesis & Nutrisi</Text>
            <View style={styles.deltaPill}>
              <Text style={styles.deltaText}>+80%</Text>
            </View>
          </View>

          {/* Hero hours readout + live sensor chips */}
          <View style={styles.heroReadoutRow}>
            <Text style={styles.heroBigNum}>{activeRange.hoursDone}</Text>
            <Text style={styles.heroUnit}>j dari {activeRange.totalHours}j</Text>
          </View>

          <View style={styles.liveSubRow}>
            <View style={styles.liveChip}>
              <Text style={styles.liveChipText}>{telemetry.tdsPpm} ppm</Text>
            </View>
            <View style={styles.liveChip}>
              <Text style={styles.liveChipText}>{telemetry.temperature.toFixed(1)}°C</Text>
            </View>
            <View style={styles.liveChip}>
              <Text style={styles.liveChipText}>{telemetry.humidity}% RH</Text>
            </View>
          </View>

          {/* 3-Cluster Dot Matrix (Orange / Green / Frosted White) */}
          <View style={styles.dotMatrixRow}>
            <DotCluster columns={ORANGE_COLS} color={FarmColors.dotWarning} />
            <DotCluster columns={GREEN_COLS} color={FarmColors.limeMid} />
            <DotCluster columns={LIGHT_COLS} color="rgba(255, 255, 255, 0.92)" />
          </View>

          {/* Inner Elevated Liquid Glass AI Insights Card */}
          <View style={[styles.insightOuter, FarmShadow]}>
            <LiquidGlassSurface
              intensity={80}
              tintColor="rgba(255, 255, 255, 0.28)"
              sheenColors={[
                'rgba(255, 255, 255, 0.68)',
                'rgba(255, 255, 255, 0.38)',
                'rgba(255, 255, 255, 0.56)',
              ]}
              androidFallbackColor="rgba(255, 255, 255, 0.86)">
              <InsightBody
                summary={latestAgentRun.agronomistPlan}
                observer={latestAgentRun.observerSummary}
                scanStatus={scanStatus}
                onRescan={handleRescan}
              />
            </LiquidGlassSurface>
          </View>
        </GlassCard>
      </ScrollView>
    </View>
  );
}

function DotCluster({ columns, color }: { columns: number[]; color: string }) {
  return (
    <View style={styles.clusterRow}>
      {columns.map((count, colIdx) => (
        <View key={colIdx} style={styles.dotCol}>
          {Array.from({ length: count }, (_, rowIdx) => (
            <View key={rowIdx} style={[styles.matrixDot, { backgroundColor: color }]} />
          ))}
        </View>
      ))}
    </View>
  );
}

function InsightBody({
  summary,
  observer,
  scanStatus,
  onRescan,
}: {
  summary: string;
  observer: string;
  scanStatus: string | null;
  onRescan: () => void;
}) {
  return (
    <View style={styles.insightInner}>
      <View style={styles.insightTitleRow}>
        <Ionicons name="sparkles" size={16} color={FarmColors.emeraldDeep} />
        <Text style={styles.insightTitle}>AI Insights</Text>
      </View>

      <Text style={styles.insightCopy}>
        {summary} {observer}
      </Text>

      {scanStatus ? <Text style={styles.scanFeedback}>{scanStatus}</Text> : null}

      <Pressable
        onPress={onRescan}
        style={({ pressed }) => [styles.rescanWrap, FarmShadow, pressed && { opacity: 0.9 }]}>
        <LinearGradient
          colors={[FarmColors.limeMid, FarmColors.emeraldDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.rescanBtn}>
          <Text style={styles.rescanText}>Jadwalkan Re-Scan AI</Text>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    height: '100%',
    minHeight: 0,
  },
  scrollView: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    paddingHorizontal: 18,
    gap: 14,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topIconOuter: {
    width: 44,
    height: 44,
    borderRadius: 15,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.92)',
  },
  topIconInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 17,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.2,
  },
  rangeRow: {
    gap: 8,
    paddingVertical: 2,
  },
  rangeChipOuter: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  rangeChipActive: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 14,
  },
  rangeChipInactive: {
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.56)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  rangeTextActive: {
    fontFamily: FarmFonts.mono,
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  rangeTextInactive: {
    fontFamily: FarmFonts.mono,
    fontSize: 12,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
  },
  blockCard: {
    gap: 12,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  blockTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 22,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.5,
  },
  deltaPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  deltaText: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  spectrumWrap: {
    marginTop: 2,
    paddingVertical: 2,
  },
  matchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matchLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
  },
  matchValue: {
    fontFamily: FarmFonts.mono,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  unitSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(15, 28, 19, 0.05)',
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.65)',
  },
  unitArrowBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    paddingHorizontal: 8,
  },
  cycleCard: {
    position: 'relative',
    gap: 12,
  },
  branchArtwork: {
    position: 'absolute',
    right: -12,
    top: 10,
    opacity: 0.95,
  },
  cycleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cycleTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  heroReadoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 4,
  },
  heroBigNum: {
    fontFamily: FarmFonts.mono,
    fontSize: 42,
    fontWeight: '600',
    color: '#19214D',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: {
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  liveSubRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  liveChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  liveChipText: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  dotMatrixRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 14,
    paddingVertical: 6,
  },
  clusterRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
  },
  dotCol: {
    gap: 4,
    justifyContent: 'flex-end',
  },
  matrixDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  insightOuter: {
    borderRadius: FarmRadius.md,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    marginTop: 2,
  },
  insightInner: {
    padding: 15,
    gap: 10,
  },
  insightTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  insightTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 13.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  insightCopy: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '400',
    color: FarmColors.inkSecondary,
    lineHeight: 19,
  },
  scanFeedback: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  rescanWrap: {
    alignSelf: 'flex-start',
    borderRadius: FarmRadius.sm,
    overflow: 'hidden',
    marginTop: 2,
  },
  rescanBtn: {
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: FarmRadius.sm,
  },
  rescanText: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
