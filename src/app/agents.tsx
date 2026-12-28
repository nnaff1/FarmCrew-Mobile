import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, FarmShadow, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { useFarmCrew } from '@/store/farmcrew-store';

export default function AgentsScreen() {
  const insets = useSafeAreaInsets();
  const {
    autonomyMode,
    latestAgentRun,
    pendingApprovals,
    cooldownRemaining,
    interlockRemaining,
    emergencyLocked,
    telemetry,
    runAgentTick,
    approveCommand,
    rejectCommand,
    triggerManualActuator,
  } = useFarmCrew();

  const [manualFeedback, setManualFeedback] = useState<string | null>(null);

  const handleManual = (target: 'pump_circ' | 'pump_dose' | 'fan') => {
    const res = triggerManualActuator(target);
    setManualFeedback(res.message);
  };

  const verdictLabel =
    latestAgentRun.mandorVerdict === 'approved'
      ? 'Disetujui & Dieksekusi'
      : latestAgentRun.mandorVerdict === 'pending_approval'
        ? 'Menunggu Persetujuan'
        : latestAgentRun.mandorVerdict === 'blocked'
          ? 'Diblokir Risk Gate'
          : 'Kondisi Optimal';

  const verdictDot =
    latestAgentRun.mandorVerdict === 'approved' || latestAgentRun.mandorVerdict === 'noop'
      ? FarmColors.dotOptimal
      : latestAgentRun.mandorVerdict === 'pending_approval'
        ? FarmColors.dotWarning
        : FarmColors.dotDanger;

  return (
    <View style={styles.root}>
      <AtmosphericBackdrop />

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 8, 20),
            paddingBottom: Math.max(insets.bottom + 104, 118),
          },
        ]}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.screenTitle}>Agen AI & Kontrol</Text>
            <Text style={styles.screenSub}>
              Pipeline 4 Agen • Mode {autonomyMode.toUpperCase()}
            </Text>
          </View>

          <Pressable
            onPress={runAgentTick}
            style={({ pressed }) => [styles.tickWrap, FarmShadow, pressed && { opacity: 0.85 }]}>
            <LinearGradient
              colors={[FarmColors.limeMid, FarmColors.emeraldDeep]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.tickBtn}>
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
              <Text style={styles.tickText}>Tick AI</Text>
            </LinearGradient>
          </Pressable>
        </View>

        {/* Pending Approval Queue (PRD Tab 2) */}
        {pendingApprovals.length > 0 ? (
          pendingApprovals.map((item) => (
            <GlassCard key={item.id} variant="warning">
              <View style={styles.cardHeaderRow}>
                <View style={[styles.dot, { backgroundColor: FarmColors.dotWarning }]} />
                <Text style={styles.cardLabel}>Persetujuan Tertunda • {item.createdAt}</Text>
              </View>

              <Text style={styles.approvalHeadline}>
                {item.tool === 'dose_nutrient'
                  ? `Dosing Nutrisi AB Mix (${item.durationSec} detik)`
                  : `Aktifkan Cooling Fan (${item.durationSec} detik)`}
              </Text>
              <Text style={styles.approvalBody}>{item.reason}</Text>

              <View style={styles.mandorPill}>
                <Ionicons name="shield-checkmark" size={14} color={FarmColors.emeraldDark} />
                <Text style={styles.mandorPillText}>{item.mandorNote}</Text>
              </View>

              <View style={styles.approvalActions}>
                <Pressable
                  onPress={() => rejectCommand(item.id)}
                  style={({ pressed }) => [styles.rejectBtn, pressed && { opacity: 0.8 }]}>
                  <Text style={styles.rejectText}>Reject</Text>
                </Pressable>
                <Pressable
                  disabled={emergencyLocked || (item.tool === 'dose_nutrient' && cooldownRemaining > 0)}
                  onPress={() => approveCommand(item.id)}
                  style={({ pressed }) => [
                    styles.approveBtn,
                    (emergencyLocked || (item.tool === 'dose_nutrient' && cooldownRemaining > 0)) && {
                      opacity: 0.5,
                    },
                    pressed && { opacity: 0.88 },
                  ]}>
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                  <Text style={styles.approveText}>
                    {item.tool === 'dose_nutrient' && cooldownRemaining > 0
                      ? `Tunggu ${cooldownRemaining}d`
                      : 'Approve & Execute'}
                  </Text>
                </Pressable>
              </View>
            </GlassCard>
          ))
        ) : (
          <GlassCard>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.dot, { backgroundColor: FarmColors.dotOptimal }]} />
              <Text style={styles.cardLabel}>Antrean Persetujuan</Text>
            </View>
            <Text style={styles.emptyApproval}>
              Tidak ada aksi yang menunggu konfirmasi. Tekan &quot;Tick AI&quot; atau aktifkan
              skenario uji di tombol tengah.
            </Text>
          </GlassCard>
        )}

        {/* 4-Agent Reasoning Trace */}
        <GlassCard variant="strong">
          <View style={styles.traceHeader}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.dot, { backgroundColor: verdictDot }]} />
              <Text style={styles.cardLabel}>Jejak Penalaran 4 Agen</Text>
            </View>
            <Text style={styles.timestamp}>{latestAgentRun.timestamp}</Text>
          </View>

          <View style={styles.agentTimeline}>
            <AgentStep
              step="1"
              role="Pengamat (Observer)"
              detail={latestAgentRun.observerSummary}
              accent="#0EA5E9"
            />
            <AgentStep
              step="2"
              role="Agronom (Agronomist)"
              detail={latestAgentRun.agronomistPlan}
              accent="#65A30D"
            />
            <AgentStep
              step="3"
              role="Operator (Actuator)"
              detail={
                latestAgentRun.proposedTool === 'none'
                  ? 'Tidak ada pemanggilan tool (no-op).'
                  : `Tool: ${latestAgentRun.proposedTool}(duration_sec=${latestAgentRun.proposedDurationSec})`
              }
              accent="#F97316"
            />
            <AgentStep
              step="4"
              role={`Mandor (Risk Gate) — ${verdictLabel}`}
              detail={
                latestAgentRun.blockReason ??
                `Terverifikasi batas aman (maks dosing ${PRD_LIMITS.maxDoseSec}d, cooldown ${PRD_LIMITS.cooldownSec}d, interlock ${PRD_LIMITS.interlockCircSec}d).`
              }
              accent={verdictDot}
              isLast
            />
          </View>
        </GlassCard>

        {/* Manual Controls & Guardrail Status */}
        <GlassCard>
          <View style={styles.traceHeader}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.dot, { backgroundColor: FarmColors.ink }]} />
              <Text style={styles.cardLabel}>Kontrol Manual Cepat</Text>
            </View>
            {cooldownRemaining > 0 ? (
              <Text style={styles.cooldownBadge}>Cooldown {cooldownRemaining}d</Text>
            ) : interlockRemaining > 0 ? (
              <Text style={styles.interlockBadge}>Interlock {interlockRemaining}d</Text>
            ) : null}
          </View>

          {manualFeedback ? (
            <Text style={styles.manualFeedback}>{manualFeedback}</Text>
          ) : null}

          <View style={styles.manualGrid}>
            <Pressable
              disabled={emergencyLocked || cooldownRemaining > 0}
              onPress={() => handleManual('pump_dose')}
              style={[
                styles.manualTile,
                (emergencyLocked || cooldownRemaining > 0) && styles.manualDisabled,
              ]}>
              <Ionicons name="water" size={20} color={FarmColors.dotWarning} />
              <Text style={styles.manualTitle}>Dosing 2 dtk</Text>
              <Text style={styles.manualMeta}>
                {telemetry.pumpDoseOn ? 'ON' : 'GPIO 27'}
              </Text>
            </Pressable>

            <Pressable
              disabled={emergencyLocked}
              onPress={() => handleManual('pump_circ')}
              style={[styles.manualTile, emergencyLocked && styles.manualDisabled]}>
              <Ionicons name="sync" size={20} color={FarmColors.dotInfo} />
              <Text style={styles.manualTitle}>Sirkulasi 15 dtk</Text>
              <Text style={styles.manualMeta}>
                {telemetry.pumpCircOn ? 'ON' : 'GPIO 26'}
              </Text>
            </Pressable>

            <Pressable
              disabled={emergencyLocked}
              onPress={() => handleManual('fan')}
              style={[styles.manualTile, emergencyLocked && styles.manualDisabled]}>
              <Ionicons name="snow" size={20} color={FarmColors.emeraldDeep} />
              <Text style={styles.manualTitle}>
                {telemetry.fanOn ? 'Matikan Fan' : 'Nyalakan Fan'}
              </Text>
              <Text style={styles.manualMeta}>
                {telemetry.fanOn ? 'ON' : 'GPIO 14'}
              </Text>
            </Pressable>
          </View>
        </GlassCard>
      </ScrollView>
    </View>
  );
}

function AgentStep({
  step,
  role,
  detail,
  accent,
  isLast = false,
}: {
  step: string;
  role: string;
  detail: string;
  accent: string;
  isLast?: boolean;
}) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepLeft}>
        <View style={[styles.stepCircle, { backgroundColor: accent }]}>
          <Text style={styles.stepNumber}>{step}</Text>
        </View>
        {!isLast ? <View style={styles.stepLine} /> : null}
      </View>
      <View style={styles.stepContent}>
        <Text style={styles.stepRole}>{role}</Text>
        <Text style={styles.stepDetail}>{detail}</Text>
      </View>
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
  },
  screenTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 22,
    fontWeight: '600',
    color: FarmColors.ink,
    letterSpacing: -0.4,
  },
  screenSub: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    marginTop: 2,
  },
  tickWrap: {
    borderRadius: FarmRadius.pill,
    overflow: 'hidden',
  },
  tickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tickText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  cardLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  approvalHeadline: {
    fontFamily: FarmFonts.sans,
    fontSize: 16,
    fontWeight: '600',
    color: FarmColors.ink,
    marginTop: 10,
  },
  approvalBody: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    color: FarmColors.inkSecondary,
    marginTop: 4,
    lineHeight: 18,
  },
  mandorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(118, 200, 30, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: FarmRadius.sm,
    marginTop: 10,
  },
  mandorPillText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  approvalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: FarmColors.glassBorderMuted,
    borderRadius: FarmRadius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectText: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  approveBtn: {
    flex: 2,
    backgroundColor: FarmColors.emeraldDeep,
    borderRadius: FarmRadius.md,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  approveText: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  emptyApproval: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    color: FarmColors.inkSecondary,
    marginTop: 8,
    lineHeight: 19,
  },
  traceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  timestamp: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  agentTimeline: {
    gap: 2,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 10,
  },
  stepLeft: {
    alignItems: 'center',
    width: 22,
  },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumber: {
    fontFamily: FarmFonts.mono,
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
  },
  stepLine: {
    width: 2,
    flex: 1,
    minHeight: 18,
    backgroundColor: 'rgba(24, 36, 27, 0.12)',
    marginVertical: 3,
  },
  stepContent: {
    flex: 1,
    paddingBottom: 12,
  },
  stepRole: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  stepDetail: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    color: FarmColors.inkSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  cooldownBadge: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.dotWarning,
    backgroundColor: FarmColors.warningSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  interlockBadge: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.dotInfo,
    backgroundColor: FarmColors.infoSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  manualFeedback: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
    backgroundColor: FarmColors.optimalSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: FarmRadius.sm,
    marginBottom: 10,
  },
  manualGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  manualTile: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.54)',
    borderRadius: FarmRadius.md,
    padding: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    gap: 4,
  },
  manualDisabled: {
    opacity: 0.45,
  },
  manualTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.ink,
    marginTop: 4,
  },
  manualMeta: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
});
