import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { computeVpdKpa, FarmColors, FarmFonts, FarmRadius, FarmShadow, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { TelemetrySample, useFarmCrew } from '@/store/farmcrew-store';

type TimeRangeKey = '12h' | '24h' | '48h' | 'week' | 'month';
type SensorLensKey = 'combined' | 'tds' | 'climate';

const TIME_RANGES: { key: TimeRangeKey; label: string; totalHours: number; sliceCount: number }[] = [
  { key: '12h', label: '12h', totalHours: 12, sliceCount: 24 },
  { key: '24h', label: '24h', totalHours: 24, sliceCount: 30 },
  { key: '48h', label: '48h', totalHours: 48, sliceCount: 34 },
  { key: 'week', label: '1 Minggu', totalHours: 168, sliceCount: 38 },
  { key: 'month', label: '1 Bulan', totalHours: 720, sliceCount: 40 },
];

const SENSOR_LENSES: { key: SensorLensKey; label: string }[] = [
  { key: 'combined', label: 'Kesehatan Bak (TDS + DHT22)' },
  { key: 'tds', label: 'Nutrisi AB Mix (Analog TDS)' },
  { key: 'climate', label: 'Iklim Kanopi (DHT22)' },
];

function buildDotColumns(count: number, maxCols: number): number[] {
  if (count <= 0) return [0];
  const capped = Math.min(count, maxCols * 3);
  const cols: number[] = [];
  let rem = capped;
  while (rem > 0 && cols.length < maxCols) {
    const height = Math.min(3, Math.max(1, Math.ceil(rem / (maxCols - cols.length))));
    cols.push(height);
    rem -= height;
  }
  return cols;
}

function getSampleBarState(
  sample: TelemetrySample,
  lens: SensorLensKey,
  emergencyLocked: boolean,
): { heightPct: number; color: string; ok: boolean } {
  if (emergencyLocked) {
    return { heightPct: 48, color: '#94A3B8', ok: false };
  }

  if (lens === 'tds') {
    const ok =
      sample.tdsPpm >= PRD_LIMITS.targetPpmMin && sample.tdsPpm <= PRD_LIMITS.targetPpmMax;
    const norm = Math.max(0.28, Math.min(1, (sample.tdsPpm - 380) / 800));
    return {
      heightPct: Math.round(norm * 100),
      color: ok ? FarmColors.dotOptimal : FarmColors.dotWarning,
      ok,
    };
  }

  if (lens === 'climate') {
    const ok =
      sample.temperature >= PRD_LIMITS.targetTempMin &&
      sample.temperature <= PRD_LIMITS.targetTempMax;
    const norm = Math.max(0.28, Math.min(1, (sample.temperature - 19) / 18));
    return {
      heightPct: Math.round(norm * 100),
      color: ok ? FarmColors.dotInfo : FarmColors.dotWarning,
      ok,
    };
  }

  const norm = Math.max(0.32, Math.min(1, sample.healthScore / 100));
  return {
    heightPct: Math.round(norm * 100),
    color: sample.inTarget ? FarmColors.dotOptimal : FarmColors.dotWarning,
    ok: sample.inTarget,
  };
}

export default function MonitoringScreen() {
  const insets = useSafeAreaInsets();
  const {
    activePod,
    telemetry,
    telemetryHistory,
    agentHistory,
    logs,
    healthScore,
    latestAgentRun,
    pendingApprovals,
    cooldownRemaining,
    interlockRemaining,
    emergencyLocked,
    runAgentTick,
    approveCommand,
    rejectCommand,
    setQuickSheetOpen,
  } = useFarmCrew();

  const [rangeKey, setRangeKey] = useState<TimeRangeKey>('12h');
  const [lensIndex, setLensIndex] = useState(0);
  const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState<string | null>(null);

  const activeRange = TIME_RANGES.find((r) => r.key === rangeKey) ?? TIME_RANGES[0];
  const activeLens = SENSOR_LENSES[lensIndex];

  const windowSamples = useMemo(
    () => telemetryHistory.slice(-activeRange.sliceCount),
    [activeRange.sliceCount, telemetryHistory],
  );

  const selectedSample = useMemo(
    () => windowSamples.find((s) => s.id === selectedSampleId) ?? null,
    [selectedSampleId, windowSamples],
  );

  // Real metrics derived strictly from TDS V1.0 + DHT22 + 3 Relays
  const stats = useMemo(() => {
    const count = Math.max(1, windowSamples.length);
    const tdsList = windowSamples.map((s) => s.tdsPpm);
    const tempList = windowSamples.map((s) => s.temperature);

    const minTds = Math.min(...tdsList);
    const maxTds = Math.max(...tdsList);
    const avgTds = Math.round(tdsList.reduce((acc, v) => acc + v, 0) / count);
    const tdsDrift = windowSamples.length >= 2
      ? windowSamples[windowSamples.length - 1].tdsPpm - windowSamples[0].tdsPpm
      : 0;

    const avgTemp = (tempList.reduce((acc, v) => acc + v, 0) / count).toFixed(1);
    const inTargetCount = windowSamples.filter((s) =>
      activeLens.key === 'tds'
        ? s.tdsPpm >= PRD_LIMITS.targetPpmMin && s.tdsPpm <= PRD_LIMITS.targetPpmMax
        : activeLens.key === 'climate'
          ? s.temperature >= PRD_LIMITS.targetTempMin && s.temperature <= PRD_LIMITS.targetTempMax
          : s.inTarget,
    ).length;

    const matchPct = Math.round((inTargetCount / count) * 100);
    const overallInTargetPct =
      windowSamples.filter((s) => s.inTarget).length / count;
    const optimalHours = Number((activeRange.totalHours * overallInTargetPct).toFixed(1));

    return {
      minTds,
      maxTds,
      avgTds,
      tdsDrift,
      avgTemp,
      matchPct,
      optimalHours,
    };
  }, [activeLens.key, activeRange.totalHours, windowSamples]);

  const dosingStats = useMemo(() => {
    const doseLogs = logs.filter(
      (l) => l.target === 'pump_dose' && (l.status === 'executed' || l.status === 'approved'),
    );
    const totalSec = doseLogs.reduce((acc, l) => acc + l.durationSec, 0);
    return { count: doseLogs.length, totalSec };
  }, [logs]);

  const agentCounts = useMemo(() => {
    let anomalies = 0;
    let executed = 0;
    let standby = 0;
    for (const run of agentHistory) {
      if (run.mandorVerdict === 'blocked' || run.mandorVerdict === 'pending_approval') {
        anomalies += 1;
      } else if (run.mandorVerdict === 'approved') {
        executed += 1;
      } else {
        standby += 1;
      }
    }
    return { anomalies, executed, standby };
  }, [agentHistory]);

  const orangeCols = useMemo(() => buildDotColumns(agentCounts.anomalies, 5), [agentCounts.anomalies]);
  const greenCols = useMemo(() => buildDotColumns(agentCounts.executed, 5), [agentCounts.executed]);
  const lightCols = useMemo(() => buildDotColumns(agentCounts.standby, 5), [agentCounts.standby]);

  const deltaBadge = useMemo(() => {
    if (emergencyLocked) return 'E-STOP';
    if (telemetry.tdsPpm < PRD_LIMITS.targetPpmMin) return 'TDS RENDAH';
    if (telemetry.temperature > PRD_LIMITS.targetTempMax) return 'SUHU TINGGI';
    return `${healthScore}% Skor`;
  }, [emergencyLocked, healthScore, telemetry.tdsPpm, telemetry.temperature]);

  const vpdKpa = useMemo(
    () => computeVpdKpa(telemetry.temperature, telemetry.humidity).toFixed(2),
    [telemetry.humidity, telemetry.temperature],
  );

  const cycleLens = (delta: number) => {
    setSelectedSampleId(null);
    setLensIndex((prev) => (prev + delta + SENSOR_LENSES.length) % SENSOR_LENSES.length);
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

  const activeRelaySummary = telemetry.pumpDoseOn
    ? 'Pompa Dosing ON'
    : telemetry.pumpCircOn
      ? interlockRemaining > 0
        ? `Sirkulasi Interlock ${interlockRemaining}d`
        : 'Pompa Sirkulasi ON'
      : telemetry.fanOn
        ? 'Cooling Fan ON'
        : telemetry.lightOn
          ? 'Grow Light 10W ON'
          : cooldownRemaining > 0
            ? `Cooldown ${cooldownRemaining}d`
            : '4 Relay Standby';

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

  const pendingAction = pendingApprovals[0] ?? null;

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
        {/* Top Nav */}
        <View style={styles.topNav}>
          {iconButton('chevron-back', handleBack, 'Kembali ke Status')}
          <Text style={styles.navTitle}>{activePod.name}</Text>
          {iconButton('options-outline', () => setQuickSheetOpen(true), 'Buka Aksi Cepat & Simulator')}
        </View>

        {/* Time-Range Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rangeRow}>
          {TIME_RANGES.map((item) => {
            const active = rangeKey === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  setSelectedSampleId(null);
                  setRangeKey(item.key);
                }}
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

        {/* Top Card: Real 2-Sensor Spectrum & Tap-to-Inspect */}
        <GlassCard variant="strong" style={styles.blockCard}>
          <View style={styles.blockHeader}>
            <View>
              <Text style={styles.blockTitle}>Pakcoy - Bak #01</Text>
              <Text style={styles.syncSub}>
                ESP32 {telemetry.esp32Status === 'online' ? 'Online' : 'Simulasi'} • Sync {telemetry.updatedAt}
              </Text>
            </View>
            <View style={styles.deltaPill}>
              <Text style={styles.deltaText}>{deltaBadge}</Text>
            </View>
          </View>

          {/* Interactive Spectrum Timeline (from telemetryHistory) */}
          <View style={styles.spectrumRow}>
            {windowSamples.map((sample) => {
              const bar = getSampleBarState(sample, activeLens.key, emergencyLocked);
              const isSelected = selectedSampleId === sample.id;
              return (
                <Pressable
                  key={sample.id}
                  onPress={() => setSelectedSampleId(isSelected ? null : sample.id)}
                  style={styles.spectrumBarHit}>
                  <View
                    style={[
                      styles.spectrumBar,
                      {
                        height: `${bar.heightPct}%`,
                        backgroundColor: bar.color,
                        opacity: selectedSampleId && !isSelected ? 0.45 : 1,
                      },
                      isSelected && styles.spectrumBarSelected,
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>

          {/* Tap-to-Inspect Readout OR Lens Summary */}
          {selectedSample ? (
            <View style={styles.inspectPill}>
              <Ionicons name="time-outline" size={14} color={FarmColors.emeraldDark} />
              <Text style={styles.inspectText} numberOfLines={1}>
                {selectedSample.timestamp} • {selectedSample.tdsPpm} ppm • {selectedSample.temperature.toFixed(1)}°C • {selectedSample.humidity}% RH
              </Text>
            </View>
          ) : (
            <View style={styles.lensStatsStrip}>
              {activeLens.key === 'tds' ? (
                <Text style={styles.lensStatsText}>
                  Min {stats.minTds} • Avg {stats.avgTds} • Max {stats.maxTds} ppm • Drift {stats.tdsDrift >= 0 ? `+${stats.tdsDrift}` : stats.tdsDrift} ppm
                </Text>
              ) : activeLens.key === 'climate' ? (
                <Text style={styles.lensStatsText}>
                  Avg {stats.avgTemp}°C • Kelembapan {telemetry.humidity}% • VPD {vpdKpa} kPa
                </Text>
              ) : (
                <Text style={styles.lensStatsText}>
                  Target {PRD_LIMITS.targetPpmMin}–{PRD_LIMITS.targetPpmMax} ppm • {PRD_LIMITS.targetTempMin}–{PRD_LIMITS.targetTempMax}°C
                </Text>
              )}
            </View>
          )}

          <View style={styles.matchRow}>
            <Text style={styles.matchLabel}>Target Match Rate</Text>
            <Text style={styles.matchValue}>{stats.matchPct}% dalam batas</Text>
          </View>

          {/* 3 Real Sensor Lens Selector */}
          <View style={styles.unitSelector}>
            <Pressable
              onPress={() => cycleLens(-1)}
              accessibilityLabel="Lensa sensor sebelumnya"
              style={({ pressed }) => [styles.unitArrowBtn, pressed && { opacity: 0.7 }]}>
              <Ionicons name="chevron-back" size={16} color={FarmColors.ink} />
            </Pressable>

            <Text numberOfLines={1} style={styles.unitLabel}>
              {activeLens.label}
            </Text>

            <Pressable
              onPress={() => cycleLens(1)}
              accessibilityLabel="Lensa sensor berikutnya"
              style={({ pressed }) => [styles.unitArrowBtn, pressed && { opacity: 0.7 }]}>
              <Ionicons name="chevron-forward" size={16} color={FarmColors.ink} />
            </Pressable>
          </View>
        </GlassCard>

        {/* Bottom Card: Stabilitas Lingkungan + Relay Dosing Tracking + Agent Dot Matrix + AI Insights */}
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

              <Path
                d="M158 58 C126 62, 106 48, 86 28 C76 18, 62 20, 56 26 C64 32, 74 34, 82 44 C98 62, 124 76, 158 76 Z"
                fill="url(#stemWood)"
                opacity="0.88"
              />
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
            <Text style={styles.cycleTitle}>Stabilitas Lingkungan</Text>
            <View style={styles.deltaPill}>
              <Text style={styles.deltaText}>{stats.matchPct}% optimal</Text>
            </View>
          </View>

          {/* Time-in-Target Hero Readout */}
          <View style={styles.heroReadoutRow}>
            <Text style={styles.heroBigNum}>{stats.optimalHours}</Text>
            <Text style={styles.heroUnit}>j dari {activeRange.totalHours}j ideal</Text>
          </View>

          {/* Live Sensor + Relay Dosing Chips */}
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
            <View style={styles.liveChip}>
              <Text style={styles.liveChipText}>VPD {vpdKpa} kPa</Text>
            </View>
            <View style={styles.liveChip}>
              <Text style={styles.liveChipText}>
                Dosing {dosingStats.totalSec}d ({dosingStats.count}×)
              </Text>
            </View>
            <View style={styles.liveChip}>
              <Text style={styles.liveChipText}>{activeRelaySummary}</Text>
            </View>
          </View>

          {/* 3-Cluster Dot Matrix from Real agentHistory */}
          <View style={styles.dotMatrixSection}>
            <View style={styles.dotMatrixRow}>
              <DotCluster columns={orangeCols} color={FarmColors.dotWarning} />
              <DotCluster columns={greenCols} color={FarmColors.limeMid} />
              <DotCluster columns={lightCols} color="rgba(255, 255, 255, 0.92)" />
            </View>
            <Text style={styles.dotLegend}>
              {agentCounts.anomalies} Anomali • {agentCounts.executed} Eksekusi • {agentCounts.standby} Standby (4 Agen AI)
            </Text>
          </View>

          {/* Inner Elevated Liquid Glass AI Insights Card with Smart CTA */}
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
              <View style={styles.insightInner}>
                <View style={styles.insightTitleRow}>
                  <Ionicons name="sparkles" size={16} color={FarmColors.emeraldDeep} />
                  <Text style={styles.insightTitle}>AI Insights</Text>
                </View>

                <Text style={styles.insightCopy}>
                  {pendingAction
                    ? `${pendingAction.reason} ${pendingAction.mandorNote}`
                    : `${latestAgentRun.agronomistPlan} ${latestAgentRun.observerSummary}`}
                </Text>

                {latestAgentRun.blockReason && !pendingAction ? (
                  <Text style={styles.blockNote}>{latestAgentRun.blockReason}</Text>
                ) : null}

                {scanStatus ? <Text style={styles.scanFeedback}>{scanStatus}</Text> : null}

                {pendingAction && !emergencyLocked ? (
                  <View style={styles.pendingBtnRow}>
                    <Pressable
                      onPress={() => {
                        rejectCommand(pendingAction.id);
                        setScanStatus('Rekomendasi ditolak oleh pengguna.');
                      }}
                      style={({ pressed }) => [styles.rejectBtn, pressed && { opacity: 0.82 }]}>
                      <Text style={styles.rejectText}>Tolak</Text>
                    </Pressable>
                    <Pressable
                      disabled={pendingAction.tool === 'dose_nutrient' && cooldownRemaining > 0}
                      onPress={() => {
                        approveCommand(pendingAction.id);
                        setScanStatus('Aksi disetujui & dikirim ke relay ESP32.');
                      }}
                      style={({ pressed }) => [
                        styles.rescanWrap,
                        FarmShadow,
                        pendingAction.tool === 'dose_nutrient' && cooldownRemaining > 0 && { opacity: 0.5 },
                        pressed && { opacity: 0.9 },
                      ]}>
                      <LinearGradient
                        colors={[FarmColors.limeMid, FarmColors.emeraldDeep]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.rescanBtn}>
                        <Text style={styles.rescanText}>
                          {pendingAction.tool === 'dose_nutrient' && cooldownRemaining > 0
                            ? `Tunggu ${cooldownRemaining}d`
                            : `Setujui (${pendingAction.durationSec} dtk)`}
                        </Text>
                      </LinearGradient>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={handleRescan}
                    style={({ pressed }) => [styles.rescanWrap, FarmShadow, pressed && { opacity: 0.9 }]}>
                    <LinearGradient
                      colors={[FarmColors.limeMid, FarmColors.emeraldDeep]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.rescanBtn}>
                      <Text style={styles.rescanText}>Re-Scan 4 Agen AI</Text>
                    </LinearGradient>
                  </Pressable>
                )}
              </View>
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
    gap: 10,
  },
  blockHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  blockTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 21,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.4,
  },
  syncSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    marginTop: 2,
  },
  deltaPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  deltaText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  spectrumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 46,
    gap: 3,
    marginTop: 4,
  },
  spectrumBarHit: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  spectrumBar: {
    width: '72%',
    minWidth: 2,
    borderRadius: 2,
  },
  spectrumBarSelected: {
    width: '100%',
    borderWidth: 1,
    borderColor: FarmColors.ink,
  },
  inspectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(218, 248, 184, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  inspectText: {
    flex: 1,
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  lensStatsStrip: {
    paddingVertical: 2,
  },
  lensStatsText: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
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
    fontSize: 12.5,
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
    gap: 11,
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
    marginTop: 2,
  },
  heroBigNum: {
    fontFamily: FarmFonts.mono,
    fontSize: 40,
    fontWeight: '600',
    color: '#19214D',
    letterSpacing: -1.4,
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
    paddingVertical: 3.5,
    borderRadius: FarmRadius.pill,
  },
  liveChipText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  dotMatrixSection: {
    gap: 6,
    paddingVertical: 4,
  },
  dotMatrixRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 14,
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
  dotLegend: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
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
  blockNote: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.dotWarning,
  },
  scanFeedback: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  pendingBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  rejectBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: FarmRadius.sm,
  },
  rejectText: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  rescanWrap: {
    alignSelf: 'flex-start',
    borderRadius: FarmRadius.sm,
    overflow: 'hidden',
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
