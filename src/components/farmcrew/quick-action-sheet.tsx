import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { FarmColors, FarmFonts, FarmRadius, FarmShadow, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { SimScenario, useFarmCrew } from '@/store/farmcrew-store';

const DOSE_OPTIONS = [1, 2, 3, 5, 6] as const;

export function QuickActionSheet() {
  const {
    activePod,
    quickSheetOpen,
    setQuickSheetOpen,
    runAgentTick,
    triggerManualActuator,
    triggerScenario,
    simulateDryRunCheck,
    scenario,
    cooldownRemaining,
    interlockRemaining,
    telemetry,
    emergencyLocked,
    doseDryRunLocked,
    triggerEmergencyStop,
    clearEmergencyLock,
  } = useFarmCrew();

  const [doseDuration, setDoseDuration] = useState<number>(2);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isViewer = activePod.role === 'viewer';

  const handleManual = (target: 'pump_circ' | 'pump_dose' | 'fan' | 'light') => {
    const res =
      target === 'pump_dose'
        ? triggerManualActuator(target, doseDuration)
        : triggerManualActuator(target);
    setFeedback({ ok: res.ok, text: res.message });
  };

  const handleScenario = (next: SimScenario) => {
    triggerScenario(next);
    const messages: Record<SimScenario, string> = {
      normal: 'Simulasi: Profil Normal (920 ppm, 26.2°C, VPD 1.09 kPa).',
      nutrient_low: 'Simulasi: Nutrient Low (450 ppm) — 4 Agen AI mengevaluasi.',
      heatwave: 'Simulasi: Heatwave (33°C) — 4 Agen AI mengevaluasi.',
      evaporation: 'Simulasi: Penguapan (1110 ppm, 29.8°C) — Top-Up Air Alert aktif.',
      sensor_anomaly: 'Simulasi: Anomali Sensor (0 ppm) — Mandor blokir eksekusi.',
    };
    setFeedback({ ok: next !== 'sensor_anomaly', text: messages[next] });
  };

  const isMandorTest = doseDuration > PRD_LIMITS.maxDoseSec;
  const estGainPpm = doseDuration * 55;
  const projectedPpm = Math.min(1300, telemetry.tdsPpm + estGainPpm);
  const projectedOverdose = !isMandorTest && projectedPpm > PRD_LIMITS.targetPpmMax;
  const projectedSafe =
    !isMandorTest &&
    projectedPpm >= PRD_LIMITS.targetPpmMin &&
    projectedPpm <= PRD_LIMITS.targetPpmMax;

  const cooldownPct = Math.round((cooldownRemaining / PRD_LIMITS.cooldownSec) * 100);
  const interlockPct = Math.round((interlockRemaining / PRD_LIMITS.interlockCircSec) * 100);
  const doseDisabled =
    isViewer || emergencyLocked || doseDryRunLocked || (cooldownRemaining > 0 && !isMandorTest);

  return (
    <Modal
      visible={quickSheetOpen}
      animationType="slide"
      transparent
      onRequestClose={() => setQuickSheetOpen(false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setQuickSheetOpen(false)} />
        <View style={[styles.sheetOuter, LiquidSheetShadow]}>
          <LiquidGlassSurface
            intensity={88}
            glassStyle="regular"
            tintColor="rgba(255, 255, 255, 0.22)"
            sheenColors={[
              'rgba(255, 255, 255, 0.62)',
              'rgba(255, 255, 255, 0.16)',
              'rgba(255, 255, 255, 0.06)',
              'rgba(255, 255, 255, 0.34)',
            ]}
            androidFallbackColor="rgba(244, 249, 241, 0.90)"
            style={styles.sheetGlass}>
            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetInner}>
              <View style={styles.handle} />

              <View style={styles.headerRow}>
                <View>
                  <Text style={styles.title}>Aksi Cepat & Simulator</Text>
                  <Text style={styles.subtitle}>
                    {activePod.name} • 4 Kanal Relay & Agen AI
                  </Text>
                </View>
                <Pressable
                  onPress={() => setQuickSheetOpen(false)}
                  style={styles.closeBtn}>
                  <Ionicons name="close" size={20} color={FarmColors.ink} />
                </Pressable>
              </View>

              {feedback ? (
                <View style={[styles.feedbackPill, !feedback.ok && styles.feedbackPillWarn]}>
                  <Ionicons
                    name={feedback.ok ? 'information-circle' : 'shield-outline'}
                    size={16}
                    color={feedback.ok ? FarmColors.emeraldDark : FarmColors.dotWarning}
                  />
                  <Text style={[styles.feedbackText, !feedback.ok && styles.feedbackTextWarn]}>
                    {feedback.text}
                  </Text>
                </View>
              ) : null}

              {/* Trigger 4-Agent Tick */}
              <Pressable
                onPress={() => {
                  runAgentTick();
                  setFeedback({
                    ok: true,
                    text: 'Siklus evaluasi 4 Agen (Pengamat → Mandor) selesai dijalankan.',
                  });
                }}
                style={({ pressed }) => [styles.primaryBtnWrap, FarmShadow, pressed && { opacity: 0.9 }]}>
                <LinearGradient
                  colors={[FarmColors.limeMid, FarmColors.emeraldDeep]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryBtn}>
                  <Ionicons name="sparkles" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Jalankan Siklus 4 Agen AI (/agent/tick)</Text>
                </LinearGradient>
              </Pressable>

              <Pressable
                onPress={() => {
                  setQuickSheetOpen(false);
                  router.push('/monitoring');
                }}
                style={({ pressed }) => [styles.monitorShortcutBtn, pressed && { opacity: 0.84 }]}>
                <Ionicons name="analytics-outline" size={16} color={FarmColors.emeraldDark} />
                <Text style={styles.monitorShortcutText}>Buka Monitoring Bak #01 (2 Sensor & AI)</Text>
                <Ionicons name="chevron-forward" size={16} color={FarmColors.emeraldDark} />
              </Pressable>

              {/* #3: Dosing Duration Selector & #6: Pre-Action Impact Preview */}
              <Text style={styles.sectionLabel}>Durasi Dosing & Estimasi Bak 6,5L</Text>
              <View style={styles.durationRow}>
                {DOSE_OPTIONS.map((sec) => {
                  const active = doseDuration === sec;
                  const isOverLimit = sec > PRD_LIMITS.maxDoseSec;
                  return (
                    <Pressable
                      key={sec}
                      onPress={() => setDoseDuration(sec)}
                      style={[
                        styles.durationChip,
                        active && (isOverLimit ? styles.durationChipWarnActive : styles.durationChipActive),
                      ]}>
                      <Text
                        style={[
                          styles.durationChipText,
                          active && (isOverLimit ? styles.durationTextWarn : styles.durationTextActive),
                        ]}>
                        {isOverLimit ? `Uji ${sec}d` : `${sec} dtk`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={[styles.previewCard, (isMandorTest || projectedOverdose) && styles.previewCardWarn]}>
                <View style={styles.previewRow}>
                  <Ionicons
                    name={isMandorTest || projectedOverdose ? 'alert-circle-outline' : 'flask-outline'}
                    size={16}
                    color={isMandorTest || projectedOverdose ? FarmColors.dotWarning : FarmColors.emeraldDark}
                  />
                  <Text
                    style={[
                      styles.previewText,
                      (isMandorTest || projectedOverdose) && styles.previewTextWarn,
                    ]}>
                    {isMandorTest
                      ? `Uji Guardrail Mandor: ${doseDuration} dtk > batas keras ${PRD_LIMITS.maxDoseSec} dtk (akan diblokir)`
                      : `Estimasi: +${estGainPpm} ppm → ~${projectedPpm} ppm (${
                          projectedOverdose
                            ? 'Risiko > 1.050 ppm'
                            : projectedSafe
                              ? 'Zona Target Ideal'
                              : 'Masih di bawah 800 ppm'
                        })`}
                  </Text>
                </View>
              </View>

              {/* 4-Channel Manual Controls (2x2 Grid: Sirkulasi, Dosing, Fan, Grow Light 10W) */}
              <Text style={styles.sectionLabel}>Kontrol Manual 4 Kanal (ESP32)</Text>
              <View style={styles.actionGrid}>
                <Pressable
                  disabled={doseDisabled}
                  onPress={() => handleManual('pump_dose')}
                  style={[
                    styles.actionTile,
                    isMandorTest && styles.actionTileTest,
                    doseDisabled && styles.actionTileDisabled,
                  ]}>
                  <View style={styles.tileIconBadge}>
                    <Ionicons
                      name={doseDryRunLocked ? 'lock-closed' : isMandorTest ? 'shield-outline' : 'water'}
                      size={18}
                      color={FarmColors.dotWarning}
                    />
                  </View>
                  <Text style={styles.actionTitle}>
                    {isMandorTest ? `Uji ${doseDuration} dtk` : `Dosing ${doseDuration} dtk`}
                  </Text>
                  <Text style={styles.actionSub}>
                    {doseDryRunLocked
                      ? 'Dry-Run Lock'
                      : telemetry.pumpDoseOn
                        ? 'Menetes...'
                        : cooldownRemaining > 0 && !isMandorTest
                          ? `Cooldown ${cooldownRemaining}d`
                          : isMandorTest
                            ? 'Tes Blokir'
                            : 'Max 5 dtk'}
                  </Text>
                  {cooldownRemaining > 0 ? (
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.max(4, cooldownPct)}%`, backgroundColor: FarmColors.dotWarning },
                        ]}
                      />
                    </View>
                  ) : null}
                </Pressable>

                <Pressable
                  disabled={isViewer || emergencyLocked}
                  onPress={() => handleManual('pump_circ')}
                  style={[styles.actionTile, (isViewer || emergencyLocked) && styles.actionTileDisabled]}>
                  <View style={styles.tileIconBadge}>
                    <Ionicons name="sync" size={18} color={FarmColors.dotInfo} />
                  </View>
                  <Text style={styles.actionTitle}>Sirkulasi 15 dtk</Text>
                  <Text style={styles.actionSub}>
                    {interlockRemaining > 0
                      ? `Aktif ${interlockRemaining}d`
                      : telemetry.pumpCircOn
                        ? 'Sedang Aktif'
                        : 'Homogenisasi'}
                  </Text>
                  {interlockRemaining > 0 ? (
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.max(6, interlockPct)}%`, backgroundColor: FarmColors.dotInfo },
                        ]}
                      />
                    </View>
                  ) : null}
                </Pressable>

                <Pressable
                  disabled={isViewer || emergencyLocked}
                  onPress={() => handleManual('fan')}
                  style={[styles.actionTile, (isViewer || emergencyLocked) && styles.actionTileDisabled]}>
                  <View style={styles.tileIconBadge}>
                    <Ionicons name="snow" size={18} color={FarmColors.emeraldDeep} />
                  </View>
                  <Text style={styles.actionTitle}>Cooling Fan</Text>
                  <Text style={styles.actionSub}>{telemetry.fanOn ? 'Status: ON' : 'Status: OFF'}</Text>
                </Pressable>

                <Pressable
                  disabled={isViewer || emergencyLocked}
                  onPress={() => handleManual('light')}
                  style={[
                    styles.actionTile,
                    telemetry.lightOn && styles.actionTileActiveLight,
                    (isViewer || emergencyLocked) && styles.actionTileDisabled,
                  ]}>
                  <View style={styles.tileIconBadge}>
                    <Ionicons
                      name={telemetry.lightOn ? 'sunny' : 'sunny-outline'}
                      size={18}
                      color="#D97706"
                    />
                  </View>
                  <Text style={styles.actionTitle}>Grow Light</Text>
                  <Text style={styles.actionSub}>
                    {telemetry.lightOn ? '10W: ON' : '10W: OFF'}
                  </Text>
                </Pressable>
              </View>

              {/* PRD v2.0 Scenario Simulator */}
              <Text style={styles.sectionLabel}>Scenario Simulator (PRD v2.0)</Text>
              <View style={styles.scenarioGrid}>
                {(
                  [
                    { key: 'normal', label: 'Normal', sub: '920 ppm' },
                    { key: 'nutrient_low', label: 'Nutrient Low', sub: '450 ppm' },
                    { key: 'heatwave', label: 'Heatwave', sub: '33°C' },
                    { key: 'evaporation', label: 'Penguapan', sub: '1110 ppm' },
                    { key: 'sensor_anomaly', label: 'Anomali', sub: 'TDS 0' },
                  ] as const
                ).map((item) => {
                  const active = scenario === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => handleScenario(item.key)}
                      style={[styles.scenarioChip, active && styles.scenarioChipActive]}>
                      <Text style={[styles.scenarioTitle, active && styles.scenarioTitleActive]}>
                        {item.label}
                      </Text>
                      <Text style={styles.scenarioSub}>{item.sub}</Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => {
                    const res = simulateDryRunCheck();
                    setFeedback({ ok: res.ok, text: res.message });
                  }}
                  style={styles.scenarioChip}>
                  <Text style={styles.scenarioTitle}>Uji Dry-Run</Text>
                  <Text style={styles.scenarioSub}>Botol Kosong</Text>
                </Pressable>
              </View>

              {/* Emergency Stop / Unlock */}
              {emergencyLocked ? (
                <Pressable
                  disabled={isViewer}
                  onPress={() => {
                    clearEmergencyLock();
                    setFeedback({ ok: true, text: 'Kunci Emergency Stop dibuka (mode tetap MANUAL).' });
                  }}
                  style={[styles.unlockBtn, isViewer && { opacity: 0.55 }]}>
                  <Ionicons name="lock-open" size={18} color="#FFFFFF" />
                  <Text style={styles.eStopText}>PULIHKAN SISTEM (MODE MANUAL)</Text>
                </Pressable>
              ) : (
                <Pressable
                  disabled={isViewer}
                  onPress={() => {
                    triggerEmergencyStop();
                    setFeedback({
                      ok: false,
                      text: 'EMERGENCY STOP: Semua 4 relay diputus & sistem dikunci ke MANUAL.',
                    });
                  }}
                  style={[styles.eStopBtn, isViewer && { opacity: 0.55 }]}>
                  <Ionicons name="hand-left" size={18} color="#FFFFFF" />
                  <Text style={styles.eStopText}>EMERGENCY STOP — PUTUS 4 RELAY</Text>
                </Pressable>
              )}
            </ScrollView>
          </LiquidGlassSurface>
        </View>
      </View>
    </Modal>
  );
}

const LiquidSheetShadow = Platform.select({
  ios: {
    shadowColor: '#0A1C0F',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
  },
  android: {
    elevation: 12,
  },
  default: {
    boxShadow:
      '0px -12px 38px rgba(10, 28, 15, 0.16), inset 0px 1.5px 0px rgba(255, 255, 255, 0.94)',
  },
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 24, 14, 0.20)',
    justifyContent: 'flex-end',
  },
  sheetOuter: {
    maxHeight: '88%',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  sheetGlass: {
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
  },
  sheetInner: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 11,
  },
  handle: {
    width: 46,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: 'rgba(15, 28, 19, 0.24)',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontFamily: FarmFonts.sans,
    fontSize: 19,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.46)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(218, 248, 188, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: FarmRadius.sm,
  },
  feedbackPillWarn: {
    backgroundColor: 'rgba(255, 237, 213, 0.85)',
    borderColor: 'rgba(234, 88, 12, 0.35)',
  },
  feedbackText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  feedbackTextWarn: {
    color: '#9A3412',
  },
  primaryBtnWrap: {
    borderRadius: FarmRadius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.48)',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
  },
  primaryBtnText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  monitorShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.44)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: FarmRadius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  monitorShortcutText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  sectionLabel: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  durationRow: {
    flexDirection: 'row',
    gap: 6,
  },
  durationChip: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  durationChipActive: {
    backgroundColor: 'rgba(206, 246, 166, 0.72)',
    borderColor: FarmColors.limeMid,
  },
  durationChipWarnActive: {
    backgroundColor: 'rgba(255, 237, 213, 0.84)',
    borderColor: FarmColors.dotWarning,
  },
  durationChipText: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  durationTextActive: {
    color: FarmColors.emeraldDark,
  },
  durationTextWarn: {
    color: '#9A3412',
  },
  previewCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.50)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: FarmRadius.sm,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  previewCardWarn: {
    backgroundColor: 'rgba(255, 243, 224, 0.76)',
    borderColor: 'rgba(234, 88, 12, 0.34)',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  previewText: {
    flex: 1,
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '500',
    color: FarmColors.emeraldDark,
    lineHeight: 16,
  },
  previewTextWarn: {
    color: '#9A3412',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionTile: {
    width: '48.5%',
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
    borderRadius: FarmRadius.md,
    padding: 11,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    gap: 4,
  },
  actionTileActiveLight: {
    backgroundColor: 'rgba(254, 243, 199, 0.62)',
    borderColor: '#F59E0B',
  },
  actionTileTest: {
    borderColor: 'rgba(234, 88, 12, 0.55)',
  },
  actionTileDisabled: {
    opacity: 0.48,
  },
  tileIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
    marginTop: 2,
  },
  actionSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
  },
  progressTrack: {
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(15, 28, 19, 0.10)',
    overflow: 'hidden',
    marginTop: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  scenarioGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  scenarioChip: {
    width: '31.5%',
    backgroundColor: 'rgba(255, 255, 255, 0.40)',
    borderRadius: FarmRadius.md,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.84)',
    alignItems: 'center',
  },
  scenarioChipActive: {
    backgroundColor: 'rgba(206, 246, 166, 0.66)',
    borderColor: FarmColors.limeMid,
  },
  scenarioTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  scenarioTitleActive: {
    color: FarmColors.emeraldDark,
  },
  scenarioSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    marginTop: 2,
  },
  eStopBtn: {
    marginTop: 4,
    backgroundColor: FarmColors.dangerBg,
    borderRadius: FarmRadius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.44)',
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  unlockBtn: {
    marginTop: 4,
    backgroundColor: FarmColors.emeraldDark,
    borderRadius: FarmRadius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.44)',
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  eStopText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
});
