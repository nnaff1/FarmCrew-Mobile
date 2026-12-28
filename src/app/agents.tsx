import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { AgentAvatarState, AgentAvatarStates, AgentRunRecord, useFarmCrew } from '@/store/farmcrew-store';

const AGENT_ROSTER: {
  key: keyof AgentAvatarStates;
  name: string;
  role: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'pengamat', name: 'Pengamat', role: 'Observer', icon: 'eye-outline' },
  { key: 'agronom', name: 'Agronom', role: 'Planner', icon: 'leaf-outline' },
  { key: 'operator', name: 'Operator', role: 'Executor', icon: 'flash-outline' },
  { key: 'mandor', name: 'Mandor', role: 'Risk Gate', icon: 'shield-checkmark-outline' },
];

const AVATAR_STATE_META: Record<
  AgentAvatarState,
  { label: string; dot: string; bg: string; text: string }
> = {
  idle: { label: 'Idle', dot: '#94A3B8', bg: 'rgba(148, 163, 184, 0.16)', text: FarmColors.inkSecondary },
  scanning: { label: 'Scanning', dot: FarmColors.dotInfo, bg: 'rgba(46, 134, 171, 0.14)', text: FarmColors.dotInfo },
  thinking: { label: 'Thinking', dot: FarmColors.emeraldDeep, bg: 'rgba(79, 148, 15, 0.15)', text: FarmColors.emeraldDark },
  acting: { label: 'Acting', dot: FarmColors.limeBright, bg: 'rgba(128, 185, 24, 0.18)', text: FarmColors.emeraldDark },
  waiting_approval: { label: 'Menunggu', dot: FarmColors.dotWarning, bg: 'rgba(224, 122, 34, 0.16)', text: FarmColors.dotWarning },
  approved: { label: 'Approved', dot: FarmColors.dotOptimal, bg: 'rgba(84, 158, 22, 0.16)', text: FarmColors.emeraldDark },
  blocked: { label: 'Blocked', dot: FarmColors.dotDanger, bg: 'rgba(217, 79, 79, 0.16)', text: FarmColors.dotDanger },
  alert: { label: 'Alert', dot: FarmColors.dotDanger, bg: 'rgba(217, 79, 79, 0.16)', text: FarmColors.dotDanger },
};

export default function AgentsScreen() {
  const insets = useSafeAreaInsets();
  const {
    activePod,
    autonomyMode,
    avatarStates,
    latestAgentRun,
    agentHistory,
    pendingApprovals,
    cooldownRemaining,
    interlockRemaining,
    emergencyLocked,
    doseDryRunLocked,
    dryRunFailures,
    evaporationAlert,
    sensorAnomaly,
    telemetry,
    approveCommand,
    rejectCommand,
    resetDryRunLock,
    acknowledgeEvaporationTopUp,
    setQuickSheetOpen,
  } = useFarmCrew();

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

  const recentRuns = agentHistory.slice(0, 4);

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
            <Text style={styles.screenTitle}>Agen AI & Mandor</Text>
            <Text style={styles.screenSub}>
              {activePod.name} • Mode {autonomyMode.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Live 4-Agent Avatar Status Strip (PRD v2.0 Sec 6.1 & 8.2) */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotInfo }]} />
            <Text style={styles.cardLabel}>Status Langsung 4 Agen (SSE Stream)</Text>
          </View>
          <View style={styles.avatarGrid}>
            {AGENT_ROSTER.map((agent) => {
              const stateKey = avatarStates[agent.key];
              const meta = AVATAR_STATE_META[stateKey];
              return (
                <View key={agent.key} style={styles.avatarTile}>
                  <View style={styles.avatarTopRow}>
                    <View style={styles.avatarIconCircle}>
                      <Ionicons name={agent.icon} size={14} color={FarmColors.emeraldDark} />
                    </View>
                    <View style={[styles.avatarStateBadge, { backgroundColor: meta.bg }]}>
                      <View style={[styles.avatarStateDot, { backgroundColor: meta.dot }]} />
                      <Text style={[styles.avatarStateText, { color: meta.text }]}>
                        {meta.label}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.avatarName}>{agent.name}</Text>
                  <Text style={styles.avatarRole}>{agent.role}</Text>
                </View>
              );
            })}
          </View>
        </GlassCard>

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
                  : item.tool === 'set_light'
                    ? 'Aktifkan Grow Light 10W'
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
              Tidak ada aksi yang menunggu konfirmasi. Pemicu siklus agen tersedia di menu
              Aksi Cepat &amp; Kontrol.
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

        {/* Mandor Risk Gate Live Panel + Quick Manual Shortcut */}
        <GlassCard>
          <View style={styles.traceHeader}>
            <View style={styles.cardHeaderRow}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: emergencyLocked
                      ? FarmColors.dotDanger
                      : cooldownRemaining > 0
                        ? FarmColors.dotWarning
                        : FarmColors.dotOptimal,
                  },
                ]}
              />
              <Text style={styles.cardLabel}>Gerbang Keamanan Mandor</Text>
            </View>

            <Pressable
              onPress={() => setQuickSheetOpen(true)}
              style={({ pressed }) => [styles.manualShortcutPill, pressed && { opacity: 0.78 }]}>
              <Ionicons name="flash-outline" size={13} color={FarmColors.emeraldDark} />
              <Text style={styles.manualShortcutText}>Kontrol Manual</Text>
            </Pressable>
          </View>

          <View style={styles.guardGrid}>
            <GuardTile
              label="Max Dosing"
              limit={`≤ ${PRD_LIMITS.maxDoseSec} dtk`}
              status={telemetry.pumpDoseOn ? 'Dosing ON' : 'Aman'}
              active={telemetry.pumpDoseOn}
            />
            <GuardTile
              label="Cooldown"
              limit={`${PRD_LIMITS.cooldownSec} dtk`}
              status={cooldownRemaining > 0 ? `${cooldownRemaining}d tersisa` : 'Siap'}
              warn={cooldownRemaining > 0}
            />
            <GuardTile
              label="Interlock"
              limit={`${PRD_LIMITS.interlockCircSec} dtk`}
              status={interlockRemaining > 0 ? `Aktif ${interlockRemaining}d` : 'Siap'}
              active={interlockRemaining > 0}
            />
            <GuardTile
              label="Watchdog"
              limit={`${PRD_LIMITS.watchdogSec} dtk`}
              status={
                emergencyLocked
                  ? 'E-STOP'
                  : sensorAnomaly
                    ? 'Sensor Err'
                    : telemetry.esp32Status === 'offline'
                      ? 'Offline'
                      : 'Online'
              }
              danger={emergencyLocked || sensorAnomaly}
            />
            <GuardTile
              label="Anti Dry-Run"
              limit={`+${PRD_LIMITS.dryRunMinGainPpm} ppm`}
              status={doseDryRunLocked ? 'Terkunci (2/2)' : `Gagal ${dryRunFailures}/2`}
              warn={dryRunFailures > 0}
              danger={doseDryRunLocked}
            />
            <GuardTile
              label="Grow Light"
              limit="10W USB"
              status={telemetry.lightOn ? 'ON' : 'OFF'}
              active={telemetry.lightOn}
            />
          </View>

          {(doseDryRunLocked || evaporationAlert) ? (
            <View style={styles.recoveryRow}>
              {doseDryRunLocked ? (
                <Pressable onPress={resetDryRunLock} style={styles.recoveryChip}>
                  <Ionicons name="lock-open-outline" size={14} color={FarmColors.emeraldDark} />
                  <Text style={styles.recoveryChipText}>Buka Kunci Pompa 2</Text>
                </Pressable>
              ) : null}
              {evaporationAlert ? (
                <Pressable onPress={acknowledgeEvaporationTopUp} style={styles.recoveryChip}>
                  <Ionicons name="water-outline" size={14} color={FarmColors.emeraldDark} />
                  <Text style={styles.recoveryChipText}>Konfirmasi Top-Up Air</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </GlassCard>

        {/* Recent 4-Agent Decisions Audit */}
        <GlassCard>
          <View style={styles.traceHeader}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.dot, { backgroundColor: FarmColors.dotInfo }]} />
              <Text style={styles.cardLabel}>Keputusan Agen Terbaru</Text>
            </View>
            <Text style={styles.timestamp}>{recentRuns.length} siklus</Text>
          </View>

          <View style={styles.auditList}>
            {recentRuns.map((run) => (
              <AgentAuditRow key={run.id} run={run} />
            ))}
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

function GuardTile({
  label,
  limit,
  status,
  active = false,
  warn = false,
  danger = false,
}: {
  label: string;
  limit: string;
  status: string;
  active?: boolean;
  warn?: boolean;
  danger?: boolean;
}) {
  const statusColor = danger
    ? FarmColors.dotDanger
    : warn
      ? FarmColors.dotWarning
      : active
        ? FarmColors.dotInfo
        : FarmColors.emeraldDark;

  return (
    <View style={styles.guardCell}>
      <View style={styles.guardTile}>
        <View style={styles.guardTopRow}>
          <Text style={styles.guardLabel}>{label}</Text>
          <Text style={styles.guardLimit}>{limit}</Text>
        </View>
        <Text style={[styles.guardStatus, { color: statusColor }]}>{status}</Text>
      </View>
    </View>
  );
}

function AgentAuditRow({ run }: { run: AgentRunRecord }) {
  const badgeColor =
    run.mandorVerdict === 'approved'
      ? FarmColors.dotOptimal
      : run.mandorVerdict === 'pending_approval'
        ? FarmColors.dotWarning
        : run.mandorVerdict === 'blocked'
          ? FarmColors.dotDanger
          : FarmColors.inkSecondary;

  const badgeText =
    run.mandorVerdict === 'approved'
      ? 'APPROVED'
      : run.mandorVerdict === 'pending_approval'
        ? 'PENDING'
        : run.mandorVerdict === 'blocked'
          ? 'BLOCKED'
          : 'NO-OP';

  return (
    <View style={styles.auditRow}>
      <View style={styles.auditHeader}>
        <Text style={styles.auditTool}>
          {run.proposedTool === 'none'
            ? 'Pemantauan Stabil'
            : `${run.proposedTool} (${run.proposedDurationSec}d)`}
        </Text>
        <View style={styles.auditRight}>
          <View style={[styles.auditBadge, { backgroundColor: `${badgeColor}1D` }]}>
            <Text style={[styles.auditBadgeText, { color: badgeColor }]}>{badgeText}</Text>
          </View>
          <Text style={styles.auditTime}>{run.timestamp}</Text>
        </View>
      </View>
      <Text numberOfLines={2} style={styles.auditSummary}>
        {run.blockReason ?? run.agronomistPlan}
      </Text>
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
    gap: 8,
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
  manualShortcutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(206, 246, 166, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: FarmRadius.pill,
  },
  manualShortcutText: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  guardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  guardCell: {
    width: '50%',
    padding: 4,
  },
  guardTile: {
    backgroundColor: 'rgba(255, 255, 255, 0.50)',
    borderRadius: FarmRadius.md,
    padding: 11,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    gap: 6,
  },
  guardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  guardLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  guardLimit: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '500',
    color: FarmColors.inkMuted,
  },
  guardStatus: {
    fontFamily: FarmFonts.mono,
    fontSize: 12,
    fontWeight: '600',
  },
  auditList: {
    gap: 8,
  },
  auditRow: {
    backgroundColor: 'rgba(255, 255, 255, 0.46)',
    borderRadius: FarmRadius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    gap: 4,
  },
  auditHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  auditTool: {
    flex: 1,
    fontFamily: FarmFonts.mono,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  auditRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  auditBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  auditBadgeText: {
    fontFamily: FarmFonts.mono,
    fontSize: 9.5,
    fontWeight: '600',
  },
  auditTime: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '500',
    color: FarmColors.inkMuted,
  },
  auditSummary: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    color: FarmColors.inkSecondary,
    lineHeight: 16,
  },
  recoveryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  recoveryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(206, 246, 166, 0.72)',
    borderWidth: 1,
    borderColor: FarmColors.limeMid,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: FarmRadius.pill,
  },
  recoveryChipText: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  avatarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  avatarTile: {
    width: '48%',
    backgroundColor: 'rgba(255, 255, 255, 0.56)',
    borderRadius: FarmRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    padding: 10,
    gap: 4,
  },
  avatarTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  avatarIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(206, 246, 166, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarStateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  avatarStateDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  avatarStateText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
  },
  avatarName: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  avatarRole: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '500',
    color: FarmColors.inkMuted,
  },
});
