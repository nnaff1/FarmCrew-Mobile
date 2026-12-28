import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { FarmColors, FarmFonts, FarmRadius, FarmShadow, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { useFarmCrew } from '@/store/farmcrew-store';

const DOSE_OPTIONS = [1, 2, 3, 5, 6] as const;

export function QuickActionSheet() {
  const insets = useSafeAreaInsets();
  const {
    activePod,
    quickSheetOpen,
    setQuickSheetOpen,
    runAgentTick,
    triggerManualActuator,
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

  const isMandorTest = doseDuration > PRD_LIMITS.maxDoseSec;
  const estGainPpm = Math.round(doseDuration * 55 * activePod.tdsCalFactor);
  const projectedPpm = Math.min(1300, telemetry.tdsPpm + estGainPpm);
  const projectedOverdose = !isMandorTest && projectedPpm > activePod.ppmMax;
  const projectedSafe =
    !isMandorTest &&
    projectedPpm >= activePod.ppmMin &&
    projectedPpm <= activePod.ppmMax;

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
            <View
              style={[
                styles.sheetInner,
                { paddingBottom: Math.max(insets.bottom + 22, 30) },
              ]}>
              <View style={styles.handle} />

              <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                  <Text style={styles.title}>Aksi Cepat & Kontrol</Text>
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {activePod.name} • 4 Kanal Relay & Agen AI
                  </Text>
                </View>

                <Pressable
                  onPress={() => setQuickSheetOpen(false)}
                  accessibilityLabel="Tutup Aksi Cepat"
                  style={styles.closeBtn}>
                  <Ionicons name="close" size={19} color={FarmColors.ink} />
                </Pressable>
              </View>

              {feedback ? (
                <View style={[styles.feedbackPill, !feedback.ok && styles.feedbackPillWarn]}>
                  <Ionicons
                    name={feedback.ok ? 'information-circle' : 'shield-outline'}
                    size={15}
                    color={feedback.ok ? FarmColors.emeraldDark : FarmColors.dotWarning}
                  />
                  <Text
                    numberOfLines={2}
                    style={[styles.feedbackText, !feedback.ok && styles.feedbackTextWarn]}>
                    {feedback.text}
                  </Text>
                </View>
              ) : null}

              {/* Trigger 4-Agent Cycle */}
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
                  <Ionicons name="sparkles" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Jalankan Siklus 4 Agen AI</Text>
                </LinearGradient>
              </Pressable>

              {/* Dosing Duration + Inline Preview */}
              <View style={styles.doseSection}>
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

                <Text
                  numberOfLines={1}
                  style={[
                    styles.previewLine,
                    (isMandorTest || projectedOverdose) && styles.previewLineWarn,
                  ]}>
                  {isMandorTest
                    ? `Uji Guardrail Mandor: ${doseDuration} dtk > batas ${PRD_LIMITS.maxDoseSec} dtk (diblokir)`
                    : `Estimasi dosing: +${estGainPpm} ppm → ~${projectedPpm} ppm • ${
                        projectedOverdose
                          ? `Melebihi ${activePod.ppmMax} ppm`
                          : projectedSafe
                            ? 'Target Ideal'
                            : `Di bawah ${activePod.ppmMin} ppm`
                      }`}
                </Text>
              </View>

              {/* 4-Channel Manual Controls (Airy 2x2 Grid) */}
              <View style={styles.actionGrid}>
                <Pressable
                  disabled={doseDisabled}
                  onPress={() => handleManual('pump_dose')}
                  style={[
                    styles.actionTile,
                    isMandorTest && styles.actionTileTest,
                    doseDisabled && styles.actionTileDisabled,
                  ]}>
                  <View style={styles.tileTopRow}>
                    <View style={styles.tileIconBadge}>
                      <Ionicons
                        name={doseDryRunLocked ? 'lock-closed' : isMandorTest ? 'shield-outline' : 'water'}
                        size={16}
                        color={FarmColors.dotWarning}
                      />
                    </View>
                    <Text style={styles.actionTitle} numberOfLines={1}>
                      {isMandorTest ? `Uji ${doseDuration} dtk` : `Dosing ${doseDuration} dtk`}
                    </Text>
                  </View>
                  <Text style={styles.actionSub} numberOfLines={1}>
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
                  <View style={styles.tileTopRow}>
                    <View style={styles.tileIconBadge}>
                      <Ionicons name="sync" size={16} color={FarmColors.dotInfo} />
                    </View>
                    <Text style={styles.actionTitle} numberOfLines={1}>Sirkulasi 15d</Text>
                  </View>
                  <Text style={styles.actionSub} numberOfLines={1}>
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
                  <View style={styles.tileTopRow}>
                    <View style={styles.tileIconBadge}>
                      <Ionicons name="snow" size={16} color={FarmColors.emeraldDeep} />
                    </View>
                    <Text style={styles.actionTitle} numberOfLines={1}>Cooling Fan</Text>
                  </View>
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
                  <View style={styles.tileTopRow}>
                    <View style={styles.tileIconBadge}>
                      <Ionicons
                        name={telemetry.lightOn ? 'sunny' : 'sunny-outline'}
                        size={16}
                        color="#D97706"
                      />
                    </View>
                    <Text style={styles.actionTitle} numberOfLines={1}>Grow Light</Text>
                  </View>
                  <Text style={styles.actionSub}>
                    {telemetry.lightOn ? '10W: ON' : '10W: OFF'}
                  </Text>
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
                  <Ionicons name="lock-open" size={16} color="#FFFFFF" />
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
                  <Ionicons name="hand-left" size={16} color="#FFFFFF" />
                  <Text style={styles.eStopText}>EMERGENCY STOP — PUTUS 4 RELAY</Text>
                </Pressable>
              )}
            </View>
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
    minHeight: 0,
    backgroundColor: 'rgba(10, 24, 14, 0.20)',
    justifyContent: 'flex-end',
  },
  sheetOuter: {
    minHeight: '72%',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  sheetGlass: {
    flex: 1,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
  },
  sheetInner: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 14,
  },
  handle: {
    width: 44,
    height: 4,
    borderRadius: 3,
    backgroundColor: 'rgba(15, 28, 19, 0.24)',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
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
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.48)',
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
    paddingVertical: 8,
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
    paddingVertical: 15,
  },
  primaryBtnText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
  doseSection: {
    gap: 9,
  },
  durationRow: {
    flexDirection: 'row',
    gap: 7,
  },
  durationChip: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.44)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 11,
    paddingVertical: 10,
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
  previewLine: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '500',
    color: FarmColors.emeraldDark,
    textAlign: 'center',
  },
  previewLineWarn: {
    color: '#9A3412',
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  actionTile: {
    width: '48.4%',
    backgroundColor: 'rgba(255, 255, 255, 0.44)',
    borderRadius: FarmRadius.md,
    paddingHorizontal: 13,
    paddingVertical: 15,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    gap: 6,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionTitle: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  actionSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    paddingLeft: 36,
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
  eStopBtn: {
    marginTop: 4,
    backgroundColor: FarmColors.dangerBg,
    borderRadius: FarmRadius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.44)',
    paddingVertical: 15,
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
    paddingVertical: 15,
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
