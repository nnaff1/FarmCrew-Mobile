import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { HeroFocusKey, PakcoyHero } from '@/components/farmcrew/pakcoy-hero';
import { FarmColors, FarmFonts, FarmRadius, FarmShadow, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { useFarmCrew } from '@/store/farmcrew-store';

const FOCUS_PILLS: {
  key: HeroFocusKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'canopy', label: 'Kanopi', icon: 'sunny-outline' },
  { key: 'nutrient', label: 'Nutrisi', icon: 'water-outline' },
  { key: 'circulation', label: 'Aktuator', icon: 'sync-outline' },
  { key: 'netpots', label: '6 Netpot', icon: 'leaf-outline' },
];

function clampRatio(val: number, min: number, max: number): number {
  return Math.max(0.08, Math.min(1, (val - min) / (max - min)));
}

export default function StatusScreen() {
  const insets = useSafeAreaInsets();
  const {
    activePod,
    telemetry,
    autonomyMode,
    healthScore,
    pendingApprovals,
    cooldownRemaining,
    interlockRemaining,
    emergencyLocked,
    evaporationAlert,
    sensorAnomaly,
    doseDryRunLocked,
    netpots,
    setPodSheetOpen,
    acknowledgeEvaporationTopUp,
    resetDryRunLock,
    triggerEmergencyStop,
    clearEmergencyLock,
  } = useFarmCrew();

  const [activeFocus, setActiveFocus] = useState<HeroFocusKey>('canopy');

  const activeActuatorsCount =
    (telemetry.pumpCircOn ? 1 : 0) +
    (telemetry.pumpDoseOn ? 1 : 0) +
    (telemetry.fanOn ? 1 : 0) +
    (telemetry.lightOn ? 1 : 0);

  const ppmOutOfRange =
    telemetry.tdsPpm < PRD_LIMITS.targetPpmMin || telemetry.tdsPpm > PRD_LIMITS.targetPpmMax;
  const tempOutOfRange =
    telemetry.temperature < PRD_LIMITS.targetTempMin ||
    telemetry.temperature > PRD_LIMITS.targetTempMax;
  const vpdOutOfRange =
    telemetry.vpdKpa < PRD_LIMITS.vpdMinKpa || telemetry.vpdKpa > PRD_LIMITS.vpdMaxKpa;

  const connLabel =
    telemetry.esp32Status === 'online'
      ? 'ESP32 Online'
      : telemetry.esp32Status === 'simulation'
        ? 'Simulation'
        : 'ESP32 Offline';

  const connDotColor =
    telemetry.esp32Status === 'online'
      ? FarmColors.dotOptimal
      : telemetry.esp32Status === 'simulation'
        ? FarmColors.dotInfo
        : FarmColors.dotDanger;

  const ppmRatio = clampRatio(telemetry.tdsPpm, 400, 1200);
  const tempRatio = clampRatio(telemetry.temperature, 20, 36);
  const humRatio = clampRatio(telemetry.humidity, 35, 95);
  const vpdRatio = clampRatio(telemetry.vpdKpa, 0.1, 2.2);

  const vpdStatusText =
    telemetry.vpdKpa < PRD_LIMITS.vpdMinKpa
      ? 'Terlalu Lembap (<0.4)'
      : telemetry.vpdKpa > PRD_LIMITS.vpdMaxKpa
        ? 'Transpirasi Tinggi (>1.5)'
        : 'Optimal 0.4–1.5 kPa';

  const isViewer = activePod.role === 'viewer';

  const pillTrackContent = (
    <View style={styles.pillTrackInner}>
      {FOCUS_PILLS.map((pill) => {
        const active = activeFocus === pill.key;
        return (
          <Pressable
            key={pill.key}
            onPress={() => setActiveFocus(pill.key)}
            style={[styles.pillItem, active && styles.pillItemActive]}>
            <View style={[styles.pillIconCircle, active && styles.pillIconCircleActive]}>
              <Ionicons
                name={pill.icon}
                size={13}
                color={active ? FarmColors.emeraldDark : FarmColors.inkSecondary}
              />
            </View>
            <Text
              numberOfLines={1}
              style={[styles.pillLabel, active && styles.pillLabelActive]}>
              {pill.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
            paddingBottom: Math.max(insets.bottom + 106, 120),
          },
        ]}>
        {/* Header with Farm Pod Switcher & Pairing */}
        <View style={styles.header}>
          <Pressable
            onPress={() => setPodSheetOpen(true)}
            style={styles.headerTitleArea}>
            <View style={styles.titleRow}>
              <Text style={styles.tankTitle} numberOfLines={1}>
                {activePod.name}
              </Text>
              <Ionicons name="chevron-down" size={18} color={FarmColors.ink} />
            </View>

            <View style={styles.statusGlassChip}>
              <View style={[styles.connDot, { backgroundColor: connDotColor }]} />
              <Text style={styles.subtitleText}>{connLabel}</Text>
              <Text style={styles.subtitleDivider}>•</Text>
              <Text style={styles.subtitleMode}>
                {autonomyMode.charAt(0).toUpperCase() + autonomyMode.slice(1)} • {activePod.role.toUpperCase()}
              </Text>
            </View>
          </Pressable>

          <View style={styles.headerRightActions}>
            <Pressable
              onPress={() => setPodSheetOpen(true)}
              accessibilityLabel="Hubungkan alat ESP32"
              style={({ pressed }) => [styles.pairPillBtn, FarmShadow, pressed && { opacity: 0.78 }]}>
              <Ionicons
                name={activePod.paired ? 'hardware-chip-outline' : 'add'}
                size={15}
                color={FarmColors.emeraldDark}
              />
              <Text style={styles.pairPillText}>
                {activePod.paired ? activePod.claimCode : '+ Alat'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/agents')}
              accessibilityLabel="Lihat persetujuan tertunda dan penalaran agen"
              style={({ pressed }) => [styles.bellOuter, FarmShadow, pressed && { opacity: 0.78 }]}>
              <LiquidGlassSurface
                intensity={76}
                tintColor="rgba(255, 255, 255, 0.24)"
                androidFallbackColor="rgba(255, 255, 255, 0.78)"
                style={styles.bellInner}>
                <Ionicons name="notifications-outline" size={20} color={FarmColors.ink} />
              </LiquidGlassSurface>
              {(pendingApprovals.length > 0 || emergencyLocked || evaporationAlert || doseDryRunLocked || sensorAnomaly) && (
                <View style={styles.bellBadgeDot} />
              )}
            </Pressable>
          </View>
        </View>

        {/* Botanical Pakcoy Specimen Hero + Circular Tank Health Gauge */}
        <PakcoyHero
          healthScore={healthScore}
          tdsPpm={telemetry.tdsPpm}
          temperature={telemetry.temperature}
          humidity={telemetry.humidity}
          pumpCircOn={telemetry.pumpCircOn}
          pumpDoseOn={telemetry.pumpDoseOn}
          fanOn={telemetry.fanOn}
          lightOn={telemetry.lightOn}
          activeFocus={activeFocus}
          emergencyLocked={emergencyLocked}
        />

        {/* Liquid Glass Horizontal Pill Selector */}
        <View style={[styles.pillTrackOuter, FarmShadow]}>
          <LiquidGlassSurface
            intensity={76}
            tintColor="rgba(255, 255, 255, 0.22)"
            androidFallbackColor="rgba(255, 255, 255, 0.72)">
            {pillTrackContent}
          </LiquidGlassSurface>
        </View>

        {/* PRD v2.0 Intelligence Alerts */}
        {sensorAnomaly ? (
          <GlassCard variant="danger" style={styles.bannerCard}>
            <View style={styles.bannerRow}>
              <View style={styles.dangerIconBox}>
                <Ionicons name="warning" size={19} color={FarmColors.dotDanger} />
              </View>
              <View style={styles.bannerTextWrap}>
                <Text style={styles.bannerTitle}>Anomali Sensor (Sanity Check)</Text>
                <Text style={styles.bannerSub}>
                  TDS 0 ppm / DHT22 invalid. Mandor memblokir eksekusi otomatis.
                </Text>
              </View>
            </View>
          </GlassCard>
        ) : null}

        {doseDryRunLocked ? (
          <GlassCard variant="warning" style={styles.bannerCard}>
            <View style={styles.bannerRow}>
              <View style={styles.bannerIconBox}>
                <Ionicons name="lock-closed" size={18} color={FarmColors.dotWarning} />
              </View>
              <View style={styles.bannerTextWrap}>
                <Text style={styles.bannerTitle}>Pompa 2 Terkunci (Anti Dry-Run)</Text>
                <Text style={styles.bannerSub}>
                  2× dosing gagal menaikkan +15 ppm. Cek botol stok AB Mix.
                </Text>
              </View>
              <Pressable onPress={resetDryRunLock} style={styles.bannerActionChip}>
                <Text style={styles.bannerActionText}>Buka Kunci</Text>
              </Pressable>
            </View>
          </GlassCard>
        ) : null}

        {evaporationAlert && !sensorAnomaly ? (
          <GlassCard variant="warning" style={styles.bannerCard}>
            <View style={styles.bannerRow}>
              <View style={styles.bannerIconBox}>
                <Ionicons name="water-outline" size={19} color={FarmColors.dotWarning} />
              </View>
              <View style={styles.bannerTextWrap}>
                <Text style={styles.bannerTitle}>Penguapan Terdeteksi — Top-Up Air</Text>
                <Text style={styles.bannerSub}>
                  PPM naik tanpa dosing. Tambahkan air tawar manual ke bak 6,5L.
                </Text>
              </View>
              <Pressable onPress={acknowledgeEvaporationTopUp} style={styles.bannerActionChip}>
                <Text style={styles.bannerActionText}>Sudah Top-Up</Text>
              </Pressable>
            </View>
          </GlassCard>
        ) : null}

        {pendingApprovals.length > 0 && !emergencyLocked ? (
          <Pressable onPress={() => router.push('/agents')}>
            <GlassCard variant="warning" style={styles.bannerCard}>
              <View style={styles.bannerRow}>
                <View style={styles.bannerIconBox}>
                  <Ionicons name="alert-circle" size={20} color={FarmColors.dotWarning} />
                </View>
                <View style={styles.bannerTextWrap}>
                  <Text style={styles.bannerTitle}>
                    {pendingApprovals.length} Persetujuan Tertunda
                  </Text>
                  <Text style={styles.bannerSub} numberOfLines={1}>
                    {pendingApprovals[0].reason}
                  </Text>
                </View>
                <View style={styles.bannerActionChip}>
                  <Text style={styles.bannerActionText}>Tinjau</Text>
                </View>
              </View>
            </GlassCard>
          </Pressable>
        ) : null}

        {/* 2x2 Liquid Glass Bento Grid (PRD v2.0 Sec 9.2: TDS, Suhu, Kelembapan, VPD) */}
        <View style={styles.bentoGrid}>
          {/* Card 1: TDS / PPM */}
          <Pressable onPress={() => router.push('/monitoring')} style={styles.bentoCell}>
            <GlassCard
              style={[
                styles.bentoCard,
                activeFocus === 'nutrient' && styles.bentoHighlight,
              ]}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardHeaderRow}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: sensorAnomaly
                          ? FarmColors.dotDanger
                          : ppmOutOfRange
                            ? FarmColors.dotWarning
                            : FarmColors.dotOptimal,
                      },
                    ]}
                  />
                  <Text style={styles.cardTitle}>TDS Nutrisi</Text>
                </View>
                <View style={styles.miniGlassIcon}>
                  <Ionicons name="water" size={13} color={FarmColors.emeraldDeep} />
                </View>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricValue}>{telemetry.tdsPpm}</Text>
                <Text style={styles.metricUnit}>ppm</Text>
              </View>

              <View style={styles.rangeTrack}>
                <View
                  style={[
                    styles.rangeFill,
                    {
                      width: `${Math.round(ppmRatio * 100)}%`,
                      backgroundColor: ppmOutOfRange
                        ? FarmColors.dotWarning
                        : FarmColors.dotOptimal,
                    },
                  ]}
                />
              </View>
              <Text style={styles.cardSub}>
                Target {PRD_LIMITS.targetPpmMin}–{PRD_LIMITS.targetPpmMax} ppm
              </Text>
            </GlassCard>
          </Pressable>

          {/* Card 2: Temperature */}
          <Pressable onPress={() => router.push('/monitoring')} style={styles.bentoCell}>
            <GlassCard
              style={[
                styles.bentoCard,
                activeFocus === 'canopy' && styles.bentoHighlight,
              ]}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardHeaderRow}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: tempOutOfRange
                          ? FarmColors.dotWarning
                          : FarmColors.dotOptimal,
                      },
                    ]}
                  />
                  <Text style={styles.cardTitle}>Suhu Kanopi</Text>
                </View>
                <View style={styles.miniGlassIcon}>
                  <Ionicons name="thermometer" size={13} color={FarmColors.dotWarning} />
                </View>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricValue}>{telemetry.temperature.toFixed(1)}</Text>
                <Text style={styles.metricUnit}>°C</Text>
              </View>

              <View style={styles.rangeTrack}>
                <View
                  style={[
                    styles.rangeFill,
                    {
                      width: `${Math.round(tempRatio * 100)}%`,
                      backgroundColor: tempOutOfRange
                        ? FarmColors.dotWarning
                        : FarmColors.dotOptimal,
                    },
                  ]}
                />
              </View>
              <Text style={styles.cardSub}>
                Target {PRD_LIMITS.targetTempMin}–{PRD_LIMITS.targetTempMax}°C
              </Text>
            </GlassCard>
          </Pressable>

          {/* Card 3: Humidity */}
          <Pressable onPress={() => router.push('/monitoring')} style={styles.bentoCell}>
            <GlassCard style={styles.bentoCard}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardHeaderRow}>
                  <View style={[styles.statusDot, { backgroundColor: FarmColors.dotInfo }]} />
                  <Text style={styles.cardTitle}>Kelembapan</Text>
                </View>
                <View style={styles.miniGlassIcon}>
                  <Ionicons name="cloudy" size={13} color={FarmColors.dotInfo} />
                </View>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricValue}>{telemetry.humidity}</Text>
                <Text style={styles.metricUnit}>%</Text>
              </View>

              <View style={styles.rangeTrack}>
                <View
                  style={[
                    styles.rangeFill,
                    {
                      width: `${Math.round(humRatio * 100)}%`,
                      backgroundColor: FarmColors.dotInfo,
                    },
                  ]}
                />
              </View>
              <Text style={styles.cardSub}>Sensor DHT22 • Kanopi</Text>
            </GlassCard>
          </Pressable>

          {/* Card 4: Real-Time VPD (PRD v2.0 Sec 6.2 & 9.2) */}
          <Pressable onPress={() => router.push('/monitoring')} style={styles.bentoCell}>
            <GlassCard style={styles.bentoCard}>
              <View style={styles.cardTopRow}>
                <View style={styles.cardHeaderRow}>
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: vpdOutOfRange
                          ? FarmColors.dotWarning
                          : FarmColors.dotOptimal,
                      },
                    ]}
                  />
                  <Text style={styles.cardTitle}>VPD Kanopi</Text>
                </View>
                <View style={styles.miniGlassIcon}>
                  <Ionicons name="leaf" size={13} color={FarmColors.emeraldDeep} />
                </View>
              </View>

              <View style={styles.metricRow}>
                <Text style={styles.metricValue}>{telemetry.vpdKpa.toFixed(2)}</Text>
                <Text style={styles.metricUnit}>kPa</Text>
              </View>

              <View style={styles.rangeTrack}>
                <View
                  style={[
                    styles.rangeFill,
                    {
                      width: `${Math.round(vpdRatio * 100)}%`,
                      backgroundColor: vpdOutOfRange
                        ? FarmColors.dotWarning
                        : FarmColors.dotOptimal,
                    },
                  ]}
                />
              </View>
              <Text style={styles.cardSub} numberOfLines={1}>
                {vpdStatusText}
              </Text>
            </GlassCard>
          </Pressable>
        </View>

        {/* 4-Channel Actuators Strip (Sirkulasi, Dosing, Fan, Grow Light 10W) */}
        <GlassCard
          style={[
            styles.actuatorStripCard,
            activeFocus === 'circulation' && styles.bentoHighlight,
          ]}>
          <View style={styles.netpotHeader}>
            <View style={styles.cardHeaderRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: emergencyLocked
                      ? FarmColors.dotDanger
                      : activeActuatorsCount > 0
                        ? FarmColors.dotOptimal
                        : FarmColors.dotNeutral,
                  },
                ]}
              />
              <Text style={styles.cardTitle}>
                4 Aktuator Relay ({emergencyLocked ? 0 : activeActuatorsCount}/4 aktif)
              </Text>
            </View>
            <Text style={styles.guardStatusMeta}>
              {interlockRemaining > 0
                ? `Interlock ${interlockRemaining}d`
                : cooldownRemaining > 0
                  ? `Cooldown ${cooldownRemaining}d`
                  : 'Mandor Siap'}
            </Text>
          </View>

          <View style={styles.actuatorRow}>
            <ActuatorBadge label="Sirkulasi" on={telemetry.pumpCircOn} icon="sync" />
            <ActuatorBadge label="Dosing" on={telemetry.pumpDoseOn} icon="water" locked={doseDryRunLocked} />
            <ActuatorBadge label="Fan" on={telemetry.fanOn} icon="snow" />
            <ActuatorBadge label="Grow Light" on={telemetry.lightOn} icon="sunny" />
          </View>
        </GlassCard>

        {/* 6 Netpot Pakcoy Strip */}
        <Pressable onPress={() => router.push('/monitoring')}>
          <GlassCard style={styles.netpotCard}>
            <View style={styles.netpotHeader}>
              <View style={styles.cardHeaderRow}>
                <View style={[styles.statusDot, { backgroundColor: FarmColors.dotOptimal }]} />
                <Text style={styles.cardTitle}>6 Titik Tanam Pakcoy</Text>
              </View>
              <View style={styles.monitorLinkPill}>
                <Text style={styles.netpotMeta}>Monitor</Text>
                <Ionicons name="chevron-forward" size={13} color={FarmColors.emeraldDark} />
              </View>
            </View>

            <View style={styles.netpotRow}>
              {netpots.map((np) => (
                <View key={np.id} style={styles.netpotBadge}>
                  <Ionicons
                    name="leaf"
                    size={15}
                    color={np.status === 'optimal' ? FarmColors.emeraldDeep : FarmColors.dotWarning}
                  />
                  <Text style={styles.netpotNum}>#{np.id}</Text>
                  <Text style={styles.netpotVigor}>{np.vigorScore}%</Text>
                </View>
              ))}
            </View>
          </GlassCard>
        </Pressable>

        {/* High-Contrast EMERGENCY STOP Bar (PRD FR-06 & Sec 9.2) */}
        {emergencyLocked ? (
          <Pressable
            disabled={isViewer}
            onPress={clearEmergencyLock}
            style={({ pressed }) => [
              styles.recoverButton,
              FarmShadow,
              isViewer && { opacity: 0.55 },
              pressed && { opacity: 0.9 },
            ]}>
            <Ionicons name="shield-checkmark" size={18} color="#FFFFFF" />
            <Text style={styles.eStopButtonText}>
              {isViewer ? 'TERKUNCI (VIEWER READ-ONLY)' : 'SISTEM TERKUNCI (E-STOP) — KETUK PULIHKAN'}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            disabled={isViewer}
            onPress={triggerEmergencyStop}
            style={({ pressed }) => [
              styles.eStopButton,
              FarmShadow,
              isViewer && { opacity: 0.55 },
              pressed && { opacity: 0.88 },
            ]}>
            <Ionicons name="hand-left" size={18} color="#FFFFFF" />
            <Text style={styles.eStopButtonText}>
              {isViewer ? 'EMERGENCY STOP (KHUSUS OPERATOR)' : 'EMERGENCY STOP — PUTUS 4 RELAY'}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function ActuatorBadge({
  label,
  on,
  icon,
  locked = false,
}: {
  label: string;
  on: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  locked?: boolean;
}) {
  return (
    <View style={[styles.actuatorItem, on && styles.actuatorItemActive, locked && styles.actuatorItemLocked]}>
      <Ionicons
        name={locked ? 'lock-closed' : icon}
        size={14}
        color={locked ? FarmColors.dotWarning : on ? FarmColors.emeraldDark : FarmColors.inkSecondary}
      />
      <Text
        numberOfLines={1}
        style={[
          styles.actuatorItemLabel,
          on && styles.actuatorItemLabelActive,
          locked && { color: '#9A3412' },
        ]}>
        {label}
      </Text>
      <Text style={styles.actuatorStateText}>{locked ? 'LOCK' : on ? 'ON' : 'OFF'}</Text>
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
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerTitleArea: {
    flex: 1,
    gap: 5,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  tankTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 21,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.4,
    flexShrink: 1,
  },
  statusGlassChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.56)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: FarmRadius.pill,
  },
  connDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  subtitleText: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  subtitleDivider: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    color: FarmColors.inkMuted,
  },
  subtitleMode: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  pairPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(218, 248, 184, 0.78)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 13,
  },
  pairPillText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  bellOuter: {
    width: 42,
    height: 42,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    position: 'relative',
  },
  bellInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: FarmColors.dangerBg,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  pillTrackOuter: {
    borderRadius: FarmRadius.pill,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  pillTrackInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    gap: 4,
  },
  pillItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: FarmRadius.pill,
    gap: 5,
  },
  pillItemActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  pillIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(229, 240, 224, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillIconCircleActive: {
    backgroundColor: '#E3F7C7',
  },
  pillLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  pillLabelActive: {
    color: FarmColors.ink,
    fontWeight: '600',
  },
  bannerCard: {
    borderRadius: FarmRadius.md,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(234, 88, 12, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTextWrap: {
    flex: 1,
  },
  bannerTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  bannerSub: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    marginTop: 1,
  },
  bannerActionChip: {
    backgroundColor: FarmColors.dotWarning,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: FarmRadius.pill,
  },
  bannerActionText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -6,
  },
  bentoCell: {
    width: '50%',
    padding: 6,
  },
  bentoCard: {
    minHeight: 136,
  },
  bentoHighlight: {
    borderWidth: 1.5,
    borderColor: FarmColors.limeMid,
    borderRadius: FarmRadius.lg,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  cardTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  miniGlassIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
    marginTop: 14,
  },
  metricValue: {
    fontFamily: FarmFonts.mono,
    fontSize: 27,
    fontWeight: '600',
    color: FarmColors.ink,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
  },
  metricUnit: {
    fontFamily: FarmFonts.mono,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  rangeTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(15, 28, 19, 0.08)',
    marginTop: 10,
    overflow: 'hidden',
  },
  rangeFill: {
    height: '100%',
    borderRadius: 2,
  },
  cardSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    marginTop: 6,
  },
  actuatorStripCard: {
    marginTop: 2,
  },
  guardStatusMeta: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  actuatorRow: {
    flexDirection: 'row',
    gap: 6,
  },
  actuatorItem: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.48)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  actuatorItemActive: {
    backgroundColor: 'rgba(206, 246, 166, 0.70)',
    borderColor: FarmColors.limeMid,
  },
  actuatorItemLocked: {
    backgroundColor: 'rgba(255, 237, 213, 0.76)',
    borderColor: FarmColors.dotWarning,
  },
  actuatorItemLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  actuatorItemLabelActive: {
    color: FarmColors.emeraldDark,
  },
  actuatorStateText: {
    fontFamily: FarmFonts.mono,
    fontSize: 9.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  netpotCard: {
    marginTop: 2,
  },
  netpotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  netpotMeta: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  monitorLinkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(218, 248, 184, 0.72)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  netpotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  netpotBadge: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.50)',
    borderRadius: 13,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  netpotNum: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  netpotVigor: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    fontVariant: ['tabular-nums'],
  },
  eStopButton: {
    backgroundColor: FarmColors.dangerBg,
    borderRadius: FarmRadius.pill,
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  recoverButton: {
    backgroundColor: FarmColors.emeraldDark,
    borderRadius: FarmRadius.pill,
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  eStopButtonText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});
