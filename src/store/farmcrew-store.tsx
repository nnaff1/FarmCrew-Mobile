import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { computeVpdKpa, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type CloudSyncState = 'disabled' | 'guest' | 'synced' | 'needs_schema';

export type Esp32Connection = 'online' | 'offline';
export type AutonomyMode = 'manual' | 'strict' | 'balanced';
export type ActuatorTarget = 'pump_circ' | 'pump_dose' | 'fan' | 'light' | 'all';
export type CommandStatus = 'executed' | 'approved' | 'rejected' | 'blocked' | 'pending';
export type TriggerSource = 'agent' | 'user' | 'interlock' | 'watchdog';
export type PodRole = 'owner' | 'operator' | 'viewer';
export type AgentAvatarState =
  | 'idle'
  | 'scanning'
  | 'thinking'
  | 'acting'
  | 'waiting_approval'
  | 'approved'
  | 'blocked'
  | 'alert';

export interface AgentAvatarStates {
  pengamat: AgentAvatarState;
  agronom: AgentAvatarState;
  operator: AgentAvatarState;
  mandor: AgentAvatarState;
}

export interface UserAccount {
  id: string;
  email: string;
  fullName: string;
  authenticated: boolean;
}

export interface PodMember {
  id: string;
  email: string;
  role: PodRole;
}

export interface FarmPod {
  id: string;
  name: string;
  cropType: string;
  deviceUid: string | null;
  claimCode: string | null;
  paired: boolean;
  role: PodRole;
  autonomyMode: AutonomyMode;
  emergencyLocked: boolean;
  ppmMin: number;
  ppmMax: number;
  tempMax: number;
  tdsCalFactor: number;
  members: PodMember[];
}

export interface TelemetryState {
  tdsPpm: number;
  temperature: number;
  humidity: number;
  vpdKpa: number;
  pumpCircOn: boolean;
  pumpDoseOn: boolean;
  fanOn: boolean;
  lightOn: boolean;
  esp32Status: Esp32Connection;
  source: 'hardware';
  updatedAt: string;
}

export interface TelemetrySample {
  id: string;
  timestamp: string;
  tdsPpm: number;
  temperature: number;
  humidity: number;
  vpdKpa: number;
  pumpCircOn: boolean;
  pumpDoseOn: boolean;
  fanOn: boolean;
  lightOn: boolean;
  healthScore: number;
  inTarget: boolean;
}

export interface NetpotItem {
  id: number;
  label: string;
  stage: string;
  vigorScore: number;
  status: 'optimal' | 'attention';
}

export interface AgentRunRecord {
  id: string;
  timestamp: string;
  observerSummary: string;
  agronomistPlan: string;
  proposedTool: 'dose_nutrient' | 'circulate_water' | 'set_fan' | 'set_light' | 'none';
  proposedDurationSec: number;
  mandorVerdict: 'approved' | 'pending_approval' | 'blocked' | 'noop';
  blockReason?: string;
}

export interface PendingApproval {
  id: string;
  createdAt: string;
  tool: 'dose_nutrient' | 'circulate_water' | 'set_fan' | 'set_light';
  durationSec: number;
  reason: string;
  mandorNote: string;
  tdsAtProposal: number;
}

export interface ActuatorLog {
  id: string;
  timestamp: string;
  target: ActuatorTarget;
  label: string;
  durationSec: number;
  triggeredBy: TriggerSource;
  status: CommandStatus;
  note: string;
}

interface FarmCrewContextValue {
  user: UserAccount;
  authReady: boolean;
  cloudSyncState: CloudSyncState;
  cloudSyncNote: string | null;
  pods: FarmPod[];
  activePod: FarmPod;
  telemetry: TelemetryState;
  autonomyMode: AutonomyMode;
  emergencyLocked: boolean;
  evaporationAlert: boolean;
  sensorAnomaly: boolean;
  doseDryRunLocked: boolean;
  dryRunFailures: number;
  serverUrl: string;
  cooldownRemaining: number;
  interlockRemaining: number;
  healthScore: number;
  netpots: NetpotItem[];
  telemetryHistory: TelemetrySample[];
  agentHistory: AgentRunRecord[];
  latestAgentRun: AgentRunRecord;
  avatarStates: AgentAvatarStates;
  pendingApprovals: PendingApproval[];
  logs: ActuatorLog[];
  quickSheetOpen: boolean;
  podSheetOpen: boolean;
  setQuickSheetOpen: (open: boolean) => void;
  setPodSheetOpen: (open: boolean) => void;
  setAutonomyMode: (mode: AutonomyMode) => void;
  setServerUrl: (url: string) => void;
  switchPod: (podId: string) => void;
  createPod: (name: string) => Promise<{ ok: boolean; message: string }>;
  updatePodConfig: (config: {
    ppmMin: number;
    ppmMax: number;
    tempMax: number;
    tdsCalFactor: number;
  }) => { ok: boolean; message: string };
  claimDevice: (claimCode: string) => Promise<{ ok: boolean; message: string }>;
  unpairDevice: () => Promise<{ ok: boolean; message: string }>;
  inviteMember: (email: string, role: PodRole) => Promise<{ ok: boolean; message: string }>;
  signInWithSupabase: (email: string, password: string) => Promise<{ ok: boolean; message: string }>;
  registerWithSupabase: (
    email: string,
    password: string,
    fullName: string,
  ) => Promise<{ ok: boolean; message: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; message: string }>;
  signOut: () => Promise<void>;
  refreshCloudData: () => Promise<void>;
  runAgentTick: () => void;
  approveCommand: (id: string) => { ok: boolean; message: string };
  rejectCommand: (id: string) => { ok: boolean; message: string };
  triggerManualActuator: (
    target: 'pump_circ' | 'pump_dose' | 'fan' | 'light',
    durationSec?: number,
  ) => { ok: boolean; message: string };
  acknowledgeEvaporationTopUp: () => void;
  resetDryRunLock: () => void;
  triggerEmergencyStop: () => void;
  clearEmergencyLock: () => void;
}

const FarmCrewContext = createContext<FarmCrewContextValue | null>(null);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function formatTime(date = new Date()): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computeHealthScore(
  t: TelemetryState,
  emergencyLocked: boolean,
  sensorAnomaly: boolean,
  thresholds: { ppmMin: number; ppmMax: number; tempMax: number } = {
    ppmMin: PRD_LIMITS.targetPpmMin,
    ppmMax: PRD_LIMITS.targetPpmMax,
    tempMax: PRD_LIMITS.targetTempMax,
  },
): number {
  if (emergencyLocked) return 42;
  if (sensorAnomaly) return 35;

  let ppmScore = 100;
  if (t.tdsPpm < thresholds.ppmMin) {
    ppmScore -= ((thresholds.ppmMin - t.tdsPpm) / 350) * 45;
  } else if (t.tdsPpm > thresholds.ppmMax) {
    ppmScore -= ((t.tdsPpm - thresholds.ppmMax) / 350) * 45;
  }

  let tempScore = 100;
  if (t.temperature < PRD_LIMITS.targetTempMin) {
    tempScore -= (PRD_LIMITS.targetTempMin - t.temperature) * 8;
  } else if (t.temperature > thresholds.tempMax) {
    tempScore -= (t.temperature - thresholds.tempMax) * 9;
  }

  let vpdScore = 100;
  if (t.vpdKpa < PRD_LIMITS.vpdMinKpa) {
    vpdScore -= (PRD_LIMITS.vpdMinKpa - t.vpdKpa) * 70;
  } else if (t.vpdKpa > PRD_LIMITS.vpdMaxKpa) {
    vpdScore -= (t.vpdKpa - PRD_LIMITS.vpdMaxKpa) * 45;
  }

  const weighted = ppmScore * 0.44 + tempScore * 0.34 + vpdScore * 0.22;
  return Math.round(clamp(weighted, 18, 99));
}

const INITIAL_PODS: FarmPod[] = [
  {
    id: 'pod-01',
    name: 'Pakcoy Pod #01',
    cropType: 'Pakcoy • Wick 6 Lubang (6.5L)',
    deviceUid: 'ESP32-A4CF12',
    claimCode: 'FC-8492',
    paired: true,
    role: 'owner',
    autonomyMode: 'strict',
    emergencyLocked: false,
    ppmMin: PRD_LIMITS.targetPpmMin,
    ppmMax: PRD_LIMITS.targetPpmMax,
    tempMax: PRD_LIMITS.targetTempMax,
    tdsCalFactor: 1.0,
    members: [
      { id: 'm-1', email: 'affan@farmcrew.id', role: 'owner' },
      { id: 'm-2', email: 'operator@farmcrew.id', role: 'operator' },
    ],
  },
  {
    id: 'pod-02',
    name: 'Greenhouse Pod #02',
    cropType: 'Pakcoy • Uji Kalibrasi AB Mix',
    deviceUid: null,
    claimCode: null,
    paired: false,
    role: 'operator',
    autonomyMode: 'strict',
    emergencyLocked: false,
    ppmMin: 750,
    ppmMax: 1000,
    tempMax: 27,
    tdsCalFactor: 1.02,
    members: [
      { id: 'm-3', email: 'tim@farmcrew.id', role: 'owner' },
      { id: 'm-4', email: 'affan@farmcrew.id', role: 'operator' },
    ],
  },
];

const INITIAL_LOGS: ActuatorLog[] = [
  {
    id: 'log-1',
    timestamp: '13:34:12',
    target: 'pump_circ',
    label: 'Pompa Sirkulasi',
    durationSec: 15,
    triggeredBy: 'interlock',
    status: 'executed',
    note: 'Auto-interlock homogenisasi pasca dosing',
  },
  {
    id: 'log-2',
    timestamp: '13:33:57',
    target: 'pump_dose',
    label: 'Pompa Dosing AB Mix',
    durationSec: 2,
    triggeredBy: 'user',
    status: 'approved',
    note: 'Disetujui operator pada mode Strict (TDS +110 ppm terverifikasi)',
  },
  {
    id: 'log-3',
    timestamp: '13:20:05',
    target: 'fan',
    label: 'Cooling Fan 50×50mm',
    durationSec: 45,
    triggeredBy: 'agent',
    status: 'executed',
    note: 'Suhu kanopi sempat naik 28.4°C',
  },
  {
    id: 'log-4',
    timestamp: '13:10:00',
    target: 'light',
    label: 'Grow Light 10W USB',
    durationSec: 0,
    triggeredBy: 'agent',
    status: 'executed',
    note: 'Siklus pencahayaan vegetatif aktif',
  },
  {
    id: 'log-5',
    timestamp: '13:05:18',
    target: 'pump_dose',
    label: 'Pompa Dosing AB Mix',
    durationSec: 6,
    triggeredBy: 'agent',
    status: 'blocked',
    note: 'Diblokir Mandor: durasi 6 dtk melampaui hard limit 5 dtk',
  },
];

const INITIAL_AGENT_RUN: AgentRunRecord = {
  id: 'run-init',
  timestamp: '13:35:00',
  observerSummary: 'TDS stabil di 920 ppm, suhu 26.2°C, kelembapan 68%, VPD 1.09 kPa tanpa anomali sensor.',
  agronomistPlan: 'Seluruh parameter berada dalam rentang optimal fase vegetatif Pakcoy (800–1.050 ppm, 24–28°C, VPD 0.4–1.5 kPa).',
  proposedTool: 'none',
  proposedDurationSec: 0,
  mandorVerdict: 'noop',
};

const INITIAL_AGENT_HISTORY: AgentRunRecord[] = [
  INITIAL_AGENT_RUN,
  {
    id: 'run-h2',
    timestamp: '13:33:55',
    observerSummary: 'TDS 785 ppm pasca serapan vegetatif.',
    agronomistPlan: 'Dosing AB Mix 2 detik untuk memulihkan kepekatan ke >900 ppm.',
    proposedTool: 'dose_nutrient',
    proposedDurationSec: 2,
    mandorVerdict: 'approved',
  },
  {
    id: 'run-h3',
    timestamp: '13:20:02',
    observerSummary: 'Suhu kanopi naik 28.4°C (VPD 1.52 kPa).',
    agronomistPlan: 'Nyalakan Cooling Fan 45 detik untuk turunkan suhu & transpirasi.',
    proposedTool: 'set_fan',
    proposedDurationSec: 45,
    mandorVerdict: 'approved',
  },
  {
    id: 'run-h4',
    timestamp: '13:05:18',
    observerSummary: 'TDS 760 ppm setelah jeda singkat.',
    agronomistPlan: 'Usulan dosing 6 detik.',
    proposedTool: 'dose_nutrient',
    proposedDurationSec: 6,
    mandorVerdict: 'blocked',
    blockReason: 'Melampaui batas keras 5 detik.',
  },
  {
    id: 'run-h5',
    timestamp: '12:50:00',
    observerSummary: 'TDS 905 ppm, suhu 26.1°C, kelembapan 67%, VPD 1.11 kPa.',
    agronomistPlan: 'Kondisi optimal.',
    proposedTool: 'none',
    proposedDurationSec: 0,
    mandorVerdict: 'noop',
  },
  {
    id: 'run-h6',
    timestamp: '12:35:00',
    observerSummary: 'TDS 912 ppm, suhu 25.9°C, kelembapan 69%, VPD 1.03 kPa.',
    agronomistPlan: 'Kondisi optimal.',
    proposedTool: 'none',
    proposedDurationSec: 0,
    mandorVerdict: 'noop',
  },
];

function buildInitialTelemetryHistory(): TelemetrySample[] {
  const samples: TelemetrySample[] = [];
  const total = 40;
  for (let i = 0; i < total; i++) {
    const minsAgo = (total - 1 - i) * 18;
    const totalMins = 13 * 60 + 35 - minsAgo;
    const hh = String(Math.floor(((totalMins % 1440) + 1440) % 1440 / 60)).padStart(2, '0');
    const mm = String(((totalMins % 60) + 60) % 60).padStart(2, '0');

    let tdsPpm = 905 + ((i * 7) % 24) - 10;
    let temperature = Number((26.0 + ((i % 5) - 2) * 0.25).toFixed(1));
    let humidity = 67 + (i % 4);
    let pumpCircOn = false;
    let pumpDoseOn = false;
    let fanOn = false;
    const lightOn = i >= 8;

    if (i >= 11 && i <= 14) {
      tdsPpm = 765 + (i - 11) * 10;
    } else if (i === 15) {
      tdsPpm = 835;
      pumpDoseOn = true;
      pumpCircOn = true;
    } else if (i >= 24 && i <= 26) {
      temperature = 28.4 + (i - 24) * 0.3;
      humidity = 61;
      fanOn = true;
    }

    const vpdKpa = computeVpdKpa(temperature, humidity);
    const mockTelemetry: TelemetryState = {
      tdsPpm,
      temperature,
      humidity,
      vpdKpa,
      pumpCircOn,
      pumpDoseOn,
      fanOn,
      lightOn,
      esp32Status: 'online',
      source: 'hardware',
      updatedAt: `${hh}:${mm}:00`,
    };
    const inTarget =
      tdsPpm >= PRD_LIMITS.targetPpmMin &&
      tdsPpm <= PRD_LIMITS.targetPpmMax &&
      temperature >= PRD_LIMITS.targetTempMin &&
      temperature <= PRD_LIMITS.targetTempMax &&
      vpdKpa >= PRD_LIMITS.vpdMinKpa &&
      vpdKpa <= PRD_LIMITS.vpdMaxKpa;

    samples.push({
      id: `hist-${i}`,
      timestamp: `${hh}:${mm}:00`,
      tdsPpm,
      temperature,
      humidity,
      vpdKpa,
      pumpCircOn,
      pumpDoseOn,
      fanOn,
      lightOn,
      healthScore: computeHealthScore(mockTelemetry, false, false),
      inTarget,
    });
  }
  return samples;
}

const INITIAL_TELEMETRY_HISTORY = buildInitialTelemetryHistory();

const DUMMY_ADMIN_USER = {
  id: 'usr-admin-dummy',
  email: 'admin@gmail.com',
  password: 'admin123',
  fullName: 'Admin FarmCrew',
} as const;

const DUMMY_SESSION_KEY = 'farmcrew_dummy_session_v1';

function readDummySession(): boolean {
  try {
    return globalThis.localStorage?.getItem(DUMMY_SESSION_KEY) === DUMMY_ADMIN_USER.email;
  } catch {
    return false;
  }
}

function writeDummySession(active: boolean) {
  try {
    if (active) {
      globalThis.localStorage?.setItem(DUMMY_SESSION_KEY, DUMMY_ADMIN_USER.email);
    } else {
      globalThis.localStorage?.removeItem(DUMMY_SESSION_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function FarmCrewProvider({ children }: { children: React.ReactNode }) {
  const dummySessionRef = useRef(false);
  const [user, setUser] = useState<UserAccount>(() => {
    const hasDummySession = readDummySession();
    if (hasDummySession) {
      return {
        id: DUMMY_ADMIN_USER.id,
        email: DUMMY_ADMIN_USER.email,
        fullName: DUMMY_ADMIN_USER.fullName,
        authenticated: true,
      };
    }
    return {
      id: 'usr-01',
      email: 'affan@farmcrew.id',
      fullName: 'Affan',
      authenticated: false,
    };
  });
  const [authReady, setAuthReady] = useState<boolean>(() => !supabase || readDummySession());

  useEffect(() => {
    dummySessionRef.current = readDummySession();
  }, []);
  const [cloudSyncState, setCloudSyncState] = useState<CloudSyncState>(
    isSupabaseConfigured ? 'guest' : 'disabled',
  );
  const [cloudSyncNote, setCloudSyncNote] = useState<string | null>(
    isSupabaseConfigured
      ? 'Masuk dengan akun Supabase untuk menyinkronkan kebun & histori.'
      : null,
  );
  const [pods, setPods] = useState<FarmPod[]>(INITIAL_PODS);
  const [activePodId, setActivePodId] = useState<string>('pod-01');

  const [telemetry, setTelemetry] = useState<TelemetryState>({
    tdsPpm: 920,
    temperature: 26.2,
    humidity: 68,
    vpdKpa: computeVpdKpa(26.2, 68),
    pumpCircOn: false,
    pumpDoseOn: false,
    fanOn: false,
    lightOn: true,
    esp32Status: 'online',
    source: 'hardware',
    updatedAt: '13:35:00',
  });

  const [sensorAnomaly, setSensorAnomaly] = useState(false);
  const [doseDryRunLocked, setDoseDryRunLocked] = useState(false);
  const [dryRunFailures, setDryRunFailures] = useState(0);

  const [serverUrl, setServerUrl] = useState('https://farmcrew-api.koyeb.app');
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [interlockRemaining, setInterlockRemaining] = useState(0);
  const [latestAgentRun, setLatestAgentRun] = useState<AgentRunRecord>(INITIAL_AGENT_RUN);
  const [agentHistory, setAgentHistory] = useState<AgentRunRecord[]>(INITIAL_AGENT_HISTORY);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>(INITIAL_TELEMETRY_HISTORY);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [logs, setLogs] = useState<ActuatorLog[]>(INITIAL_LOGS);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);
  const [podSheetOpen, setPodSheetOpen] = useState(false);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const circTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doseActiveRef = useRef(false);

  const activePod = useMemo(
    () => pods.find((p) => p.id === activePodId) ?? pods[0],
    [activePodId, pods],
  );
  const autonomyMode = activePod.autonomyMode;
  const emergencyLocked = activePod.emergencyLocked;
  const evaporationAlert = useMemo(
    () => !sensorAnomaly && telemetry.tdsPpm > activePod.ppmMax,
    [activePod.ppmMax, sensorAnomaly, telemetry.tdsPpm],
  );

  const cloudWritable = Boolean(
    supabase && user.authenticated && cloudSyncState === 'synced' && isUuid(activePodId),
  );

  const loadPodRecords = useCallback(async (podId: string) => {
    if (!supabase || !isUuid(podId)) return;

    const [telemetryRes, agentRes, cmdRes] = await Promise.all([
      supabase
        .from('telemetry_logs')
        .select('*')
        .eq('pod_id', podId)
        .order('recorded_at', { ascending: false })
        .limit(32),
      supabase
        .from('agent_runs')
        .select('*')
        .eq('pod_id', podId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('actuator_commands')
        .select('*')
        .eq('pod_id', podId)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    if (!telemetryRes.error && telemetryRes.data && telemetryRes.data.length > 0) {
      const ordered = [...telemetryRes.data].reverse();
      const latest = ordered[ordered.length - 1];
      const latestAct = (latest.actuators_json ?? {}) as Record<string, boolean>;
      setTelemetry((prev) => ({
        ...prev,
        tdsPpm: Number(latest.tds_ppm ?? prev.tdsPpm),
        temperature: Number(latest.temperature_c ?? prev.temperature),
        humidity: Number(latest.humidity_pct ?? prev.humidity),
        vpdKpa: Number(latest.vpd_kpa ?? prev.vpdKpa),
        pumpCircOn: Boolean(latestAct.pump_circ),
        pumpDoseOn: Boolean(latestAct.pump_dose),
        fanOn: Boolean(latestAct.fan),
        lightOn: latestAct.light !== undefined ? Boolean(latestAct.light) : prev.lightOn,
        updatedAt: formatTime(new Date(latest.recorded_at)),
      }));
      setTelemetryHistory(
        ordered.map((row) => {
          const act = (row.actuators_json ?? {}) as Record<string, boolean>;
          const tdsPpm = Number(row.tds_ppm ?? 900);
          const temperature = Number(row.temperature_c ?? 26);
          const humidity = Number(row.humidity_pct ?? 68);
          const vpdKpa = Number(row.vpd_kpa ?? computeVpdKpa(temperature, humidity));
          const rowState: TelemetryState = {
            tdsPpm,
            temperature,
            humidity,
            vpdKpa,
            pumpCircOn: Boolean(act.pump_circ),
            pumpDoseOn: Boolean(act.pump_dose),
            fanOn: Boolean(act.fan),
            lightOn: Boolean(act.light),
            esp32Status: 'online',
            source: 'hardware',
            updatedAt: formatTime(new Date(row.recorded_at)),
          };
          return {
            id: String(row.id),
            timestamp: rowState.updatedAt,
            tdsPpm,
            temperature,
            humidity,
            vpdKpa,
            pumpCircOn: rowState.pumpCircOn,
            pumpDoseOn: rowState.pumpDoseOn,
            fanOn: rowState.fanOn,
            lightOn: rowState.lightOn,
            healthScore: computeHealthScore(rowState, false, tdsPpm <= 0),
            inTarget:
              tdsPpm >= PRD_LIMITS.targetPpmMin &&
              tdsPpm <= PRD_LIMITS.targetPpmMax &&
              temperature >= PRD_LIMITS.targetTempMin &&
              temperature <= PRD_LIMITS.targetTempMax,
          };
        }),
      );
    }

    if (!agentRes.error && agentRes.data && agentRes.data.length > 0) {
      const mappedRuns: AgentRunRecord[] = agentRes.data.map((row) => {
        const obs = (row.observer_json ?? {}) as Record<string, string>;
        const agro = (row.agronomist_json ?? {}) as Record<string, string>;
        const op = (row.operator_json ?? {}) as Record<string, unknown>;
        return {
          id: String(row.id),
          timestamp: formatTime(new Date(row.created_at)),
          observerSummary: String(obs.summary ?? 'Data telemetri diterima.'),
          agronomistPlan: String(agro.plan ?? 'Evaluasi agronomi tersinkron.'),
          proposedTool:
            (op.tool as AgentRunRecord['proposedTool']) ?? 'none',
          proposedDurationSec: Number(op.duration_sec ?? 0),
          mandorVerdict:
            (row.mandor_verdict as AgentRunRecord['mandorVerdict']) ?? 'noop',
          blockReason: row.block_reason ? String(row.block_reason) : undefined,
        };
      });
      setAgentHistory(mappedRuns);
      setLatestAgentRun(mappedRuns[0]);
    }

    if (!cmdRes.error && cmdRes.data && cmdRes.data.length > 0) {
      const mappedLogs: ActuatorLog[] = cmdRes.data.map((row) => {
        const args = (row.args_json ?? {}) as Record<string, unknown>;
        const rawStatus = String(row.status ?? 'executed');
        const status: CommandStatus =
          rawStatus === 'pending_approval'
            ? 'pending'
            : rawStatus === 'approved' ||
                rawStatus === 'rejected' ||
                rawStatus === 'blocked'
              ? rawStatus
              : 'executed';
        return {
          id: String(row.id),
          timestamp: formatTime(new Date(row.created_at)),
          target: (row.tool_name as ActuatorTarget) ?? 'all',
          label: String(args.label ?? row.tool_name ?? 'Aktuator'),
          durationSec: Number(args.duration_sec ?? 0),
          triggeredBy: (row.source as TriggerSource) ?? 'user',
          status,
          note: String(row.note ?? ''),
        };
      });
      setLogs(mappedLogs);
    }
  }, []);

  const syncFromSupabase = useCallback(
    async (authUser: { id: string; email?: string; user_metadata?: Record<string, unknown> }) => {
      if (!supabase) return;

      const userEmail = (authUser.email ?? 'petani@farmcrew.id').toLowerCase();
      const userName = String(
        authUser.user_metadata?.full_name ?? (userEmail.split('@')[0] || 'Operator'),
      );

      dummySessionRef.current = false;
      writeDummySession(false);

      setUser({
        id: authUser.id,
        email: userEmail,
        fullName: userName,
        authenticated: true,
      });

      const { data: podRows, error: podsErr } = await supabase
        .from('farm_pods')
        .select(
          'id, owner_id, name, crop_type, autonomy_mode, ppm_min, ppm_max, temp_max, tds_cal_factor, pod_members(id, email, role), devices(device_uid, claim_code, status)',
        )
        .order('created_at', { ascending: true });

      if (podsErr) {
        const missingTable =
          podsErr.code === 'PGRST205' ||
          podsErr.code === '42P01' ||
          podsErr.message.includes('schema cache');
        if (missingTable) {
          setCloudSyncState('needs_schema');
          setCloudSyncNote(
            'Akun Supabase login! Jalankan supabase/schema.sql di SQL Editor Supabase agar database aktif.',
          );
        } else {
          setCloudSyncState('needs_schema');
          setCloudSyncNote(`Sinkronisasi Supabase tertunda: ${podsErr.message}`);
        }
        return;
      }

      let finalRows = podRows ?? [];
      if (finalRows.length === 0) {
        const { data: createdPod } = await supabase
          .from('farm_pods')
          .insert({
            owner_id: authUser.id,
            name: 'Pakcoy Pod #01',
            crop_type: 'Pakcoy • Wick 6 Lubang (6.5L)',
            autonomy_mode: 'strict',
          })
          .select(
            'id, owner_id, name, crop_type, autonomy_mode, ppm_min, ppm_max, temp_max, tds_cal_factor',
          )
          .single();

        if (createdPod) {
          await supabase.from('pod_members').upsert(
            {
              pod_id: createdPod.id,
              user_id: authUser.id,
              email: userEmail,
              role: 'owner',
            },
            { onConflict: 'pod_id,email' },
          );
          finalRows = [{ ...createdPod, pod_members: [{ id: authUser.id, email: userEmail, role: 'owner' }], devices: [] }];
        }
      }

      if (finalRows.length > 0) {
        const mappedPods: FarmPod[] = finalRows.map((row) => {
          const membersRaw = Array.isArray(row.pod_members) ? row.pod_members : [];
          const devicesRaw = Array.isArray(row.devices) ? row.devices : [];
          const linkedDevice = devicesRaw[0] as
            | { device_uid?: string; claim_code?: string; status?: string }
            | undefined;

          const members: PodMember[] = membersRaw.map((m: { id: string; email: string; role: string }) => ({
            id: String(m.id),
            email: String(m.email),
            role: (m.role as PodRole) ?? 'viewer',
          }));
          const myMember = members.find((m) => m.email.toLowerCase() === userEmail);
          const myRole: PodRole =
            row.owner_id === authUser.id ? 'owner' : myMember?.role ?? 'operator';

          return {
            id: String(row.id),
            name: String(row.name),
            cropType: String(row.crop_type ?? 'Pakcoy • Wick 6 Lubang (6.5L)'),
            deviceUid: linkedDevice?.device_uid ? String(linkedDevice.device_uid) : null,
            claimCode: linkedDevice?.claim_code ? String(linkedDevice.claim_code) : null,
            paired: Boolean(linkedDevice?.claim_code),
            role: myRole,
            autonomyMode: (row.autonomy_mode as AutonomyMode) ?? 'strict',
            emergencyLocked: false,
            ppmMin: Number(row.ppm_min ?? PRD_LIMITS.targetPpmMin),
            ppmMax: Number(row.ppm_max ?? PRD_LIMITS.targetPpmMax),
            tempMax: Number(row.temp_max ?? PRD_LIMITS.targetTempMax),
            tdsCalFactor: Number(row.tds_cal_factor ?? 1.0),
            members: members.length > 0 ? members : [{ id: authUser.id, email: userEmail, role: myRole }],
          };
        });

        setPods(mappedPods);
        const chosen = mappedPods.find((p) => p.id === activePodId) ?? mappedPods[0];
        setActivePodId(chosen.id);
        setCloudSyncState('synced');
        setCloudSyncNote(`Tersinkron ke Supabase (${mappedPods.length} pod).`);
        await loadPodRecords(chosen.id);
      } else {
        setCloudSyncState('synced');
        setCloudSyncNote('Terhubung ke Supabase.');
      }
    },
    [activePodId, loadPodRecords],
  );

  const refreshCloudData = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) {
      await syncFromSupabase(data.session.user);
    }
  }, [syncFromSupabase]);

  // Listen to Supabase Auth session & keep Realtime synced
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          await syncFromSupabase(data.session.user);
        }
      })
      .finally(() => {
        if (active) {
          setAuthReady(true);
        }
      });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        syncFromSupabase(session.user);
      } else if (!dummySessionRef.current) {
        setUser({
          id: 'usr-01',
          email: 'affan@farmcrew.id',
          fullName: 'Affan',
          authenticated: false,
        });
        setPods(INITIAL_PODS);
        setActivePodId('pod-01');
        setCloudSyncState('guest');
        setCloudSyncNote('Masuk dengan akun Supabase untuk menyinkronkan kebun & histori.');
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [syncFromSupabase]);

  useEffect(() => {
    if (!supabase || cloudSyncState !== 'synced' || !isUuid(activePodId)) return;

    const channel = supabase
      .channel(`farmcrew-pod-${activePodId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'telemetry_logs', filter: `pod_id=eq.${activePodId}` },
        () => {
          loadPodRecords(activePodId);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'agent_runs', filter: `pod_id=eq.${activePodId}` },
        () => {
          loadPodRecords(activePodId);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'actuator_commands', filter: `pod_id=eq.${activePodId}` },
        () => {
          loadPodRecords(activePodId);
        },
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [activePodId, cloudSyncState, loadPodRecords]);

  const pushLog = useCallback(
    (entry: Omit<ActuatorLog, 'id' | 'timestamp'>) => {
      setLogs((prev) => [
        {
          ...entry,
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: formatTime(),
        },
        ...prev,
      ].slice(0, 20));

      if (cloudWritable && supabase) {
        void supabase.from('actuator_commands').insert({
          pod_id: activePodId,
          tool_name: entry.target,
          args_json: { duration_sec: entry.durationSec, label: entry.label },
          source: entry.triggeredBy,
          status: entry.status === 'pending' ? 'pending_approval' : entry.status,
          note: entry.note,
        });
      }
    },
    [activePodId, cloudWritable],
  );

  const executeDoseWithInterlock = useCallback(
    (
      durationSec: number,
      triggeredBy: TriggerSource,
      status: CommandStatus,
      note: string,
    ) => {
      if (doseActiveRef.current) return;
      doseActiveRef.current = true;
      if (circTimerRef.current) {
        clearTimeout(circTimerRef.current);
        circTimerRef.current = null;
      }
      const clampedDuration = clamp(durationSec, 1, PRD_LIMITS.maxDoseSec);
      // PRD v2.0 Sec 7: Pompa 1 & Pompa 2 dilarang menyala bersamaan
      setTelemetry((prev) => ({
        ...prev,
        pumpCircOn: false,
        pumpDoseOn: true,
        updatedAt: formatTime(),
      }));
      setInterlockRemaining(0);
      setCooldownRemaining(PRD_LIMITS.cooldownSec);

      pushLog({
        target: 'pump_dose',
        label: 'Pompa Dosing AB Mix',
        durationSec: clampedDuration,
        triggeredBy,
        status,
        note,
      });

      const doseTimer = setTimeout(() => {
        doseActiveRef.current = false;
        const ppmGain = Math.round(clampedDuration * 55 * activePod.tdsCalFactor);
        setTelemetry((prev) => ({
          ...prev,
          pumpDoseOn: false,
          pumpCircOn: true,
          tdsPpm: Math.min(1300, prev.tdsPpm + ppmGain),
          updatedAt: formatTime(),
        }));
        setInterlockRemaining(PRD_LIMITS.interlockCircSec);
        pushLog({
          target: 'pump_circ',
          label: 'Pompa Sirkulasi',
          durationSec: PRD_LIMITS.interlockCircSec,
          triggeredBy: 'interlock',
          status: 'executed',
          note: 'Auto-interlock homogenisasi 15 detik wajib pasca dosing',
        });

        if (ppmGain < PRD_LIMITS.dryRunMinGainPpm) {
          setDryRunFailures((prevCount) => {
            const nextCount = prevCount + 1;
            if (nextCount >= PRD_LIMITS.dryRunMaxFailures) {
              setDoseDryRunLocked(true);
              pushLog({
                target: 'pump_dose',
                label: 'Mandor Anti Dry-Run',
                durationSec: 0,
                triggeredBy: 'watchdog',
                status: 'blocked',
                note: 'Pompa 2 dikunci: 2× dosing gagal menaikkan +15 ppm (cek botol AB Mix)',
              });
            }
            return nextCount;
          });
        } else {
          setDryRunFailures(0);
        }

        const circTimer = setTimeout(() => {
          setTelemetry((prev) => ({ ...prev, pumpCircOn: false, updatedAt: formatTime() }));
          setInterlockRemaining(0);
          circTimerRef.current = null;
        }, PRD_LIMITS.interlockCircSec * 1000);
        circTimerRef.current = circTimer;
        timersRef.current.push(circTimer);
      }, clampedDuration * 1000);
      timersRef.current.push(doseTimer);
    },
    [activePod.tdsCalFactor, pushLog],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      if (circTimerRef.current) {
        clearTimeout(circTimerRef.current);
      }
    };
  }, []);

  // Cooldown & interlock countdown + organic sensor drift every 1s / 4.5s
  useEffect(() => {
    const secInterval = setInterval(() => {
      setCooldownRemaining((c) => (c > 0 ? c - 1 : 0));
      setInterlockRemaining((i) => (i > 0 ? i - 1 : 0));
    }, 1000);

    const telemetryInterval = setInterval(() => {
      setTelemetry((prev) => {
        const targetPpm = Math.round((activePod.ppmMin + activePod.ppmMax) / 2);
        const targetTemp = Number(Math.min(26.2, activePod.tempMax - 1.5).toFixed(1));
        const targetHum = 68;

        const driftPpm = Math.round((targetPpm - prev.tdsPpm) * 0.12 + (Math.random() * 8 - 4));
        const coolingOffset = prev.fanOn ? -0.4 : 0;
        const driftTemp = Number(
          (prev.temperature + (targetTemp - prev.temperature) * 0.14 + coolingOffset + (Math.random() * 0.3 - 0.15)).toFixed(1),
        );
        const driftHum = Math.round(prev.humidity + (targetHum - prev.humidity) * 0.12 + (Math.random() * 2 - 1));
        const nextTemp = clamp(driftTemp, 19.0, 38.0);
        const nextHum = clamp(driftHum, 35, 92);
        const nextTds = clamp(prev.tdsPpm + driftPpm, 0, 1400);
        const nextVpd = computeVpdKpa(nextTemp, nextHum);

        const nextState: TelemetryState = {
          ...prev,
          tdsPpm: nextTds,
          temperature: nextTemp,
          humidity: nextHum,
          vpdKpa: nextVpd,
          esp32Status: activePod.paired ? 'online' : 'offline',
          source: 'hardware',
          updatedAt: formatTime(),
        };

        const thresholds = {
          ppmMin: activePod.ppmMin,
          ppmMax: activePod.ppmMax,
          tempMax: activePod.tempMax,
        };

        const sample: TelemetrySample = {
          id: `hist-${Date.now()}`,
          timestamp: nextState.updatedAt,
          tdsPpm: nextState.tdsPpm,
          temperature: nextState.temperature,
          humidity: nextState.humidity,
          vpdKpa: nextState.vpdKpa,
          pumpCircOn: nextState.pumpCircOn,
          pumpDoseOn: nextState.pumpDoseOn,
          fanOn: nextState.fanOn,
          lightOn: nextState.lightOn,
          healthScore: computeHealthScore(nextState, emergencyLocked, sensorAnomaly, thresholds),
          inTarget:
            nextState.tdsPpm >= activePod.ppmMin &&
            nextState.tdsPpm <= activePod.ppmMax &&
            nextState.temperature >= PRD_LIMITS.targetTempMin &&
            nextState.temperature <= activePod.tempMax &&
            nextState.vpdKpa >= PRD_LIMITS.vpdMinKpa &&
            nextState.vpdKpa <= PRD_LIMITS.vpdMaxKpa,
        };
        setTelemetryHistory((hist) => [...hist.slice(-39), sample]);

        return nextState;
      });
    }, 4500);

    return () => {
      clearInterval(secInterval);
      clearInterval(telemetryInterval);
    };
  }, [activePod.paired, activePod.ppmMax, activePod.ppmMin, activePod.tempMax, emergencyLocked, sensorAnomaly]);

  const setAutonomyMode = useCallback(
    (mode: AutonomyMode) => {
      if (activePod.role === 'viewer' || emergencyLocked) return;
      setPods((prev) =>
        prev.map((pod) => (pod.id === activePodId ? { ...pod, autonomyMode: mode } : pod)),
      );
      if (cloudWritable && supabase) {
        void supabase
          .from('farm_pods')
          .update({ autonomy_mode: mode })
          .eq('id', activePodId);
      }
      pushLog({
        target: 'all',
        label: 'Konfigurasi Pod',
        durationSec: 0,
        triggeredBy: 'user',
        status: 'executed',
        note: `Mode otonomi ${activePod.name} diubah ke ${mode.toUpperCase()}`,
      });
    },
    [activePod.name, activePod.role, activePodId, cloudWritable, emergencyLocked, pushLog],
  );

  const recordAgentRun = useCallback(
    (run: AgentRunRecord) => {
      setLatestAgentRun(run);
      setAgentHistory((prev) => [run, ...prev].slice(0, 30));
      if (cloudWritable && supabase) {
        void supabase.from('agent_runs').insert({
          pod_id: activePodId,
          trigger_type: 'manual',
          observer_json: { summary: run.observerSummary },
          agronomist_json: { plan: run.agronomistPlan },
          operator_json: { tool: run.proposedTool, duration_sec: run.proposedDurationSec },
          mandor_verdict: run.mandorVerdict,
          block_reason: run.blockReason ?? null,
        });
      }
    },
    [activePodId, cloudWritable],
  );

  const runAgentEvaluation = useCallback(
    (
      snapshot: TelemetryState,
      mode: AutonomyMode,
      locked: boolean,
      currentCooldown: number,
      isAnomaly: boolean,
      isDryRunLocked: boolean,
      podLimits: { ppmMin: number; ppmMax: number; tempMax: number } = {
        ppmMin: activePod.ppmMin,
        ppmMax: activePod.ppmMax,
        tempMax: activePod.tempMax,
      },
    ) => {
      const now = formatTime();
      if (locked) {
        recordAgentRun({
          id: `run-${Date.now()}`,
          timestamp: now,
          observerSummary: `TDS ${snapshot.tdsPpm} ppm, Suhu ${snapshot.temperature}°C, VPD ${snapshot.vpdKpa} kPa.`,
          agronomistPlan: 'Sistem terkunci pada mode EMERGENCY STOP. Tidak ada aktuasi diizinkan.',
          proposedTool: 'none',
          proposedDurationSec: 0,
          mandorVerdict: 'blocked',
          blockReason: 'Emergency Stop aktif — seluruh relai terputus & sistem dikunci di mode Manual.',
        });
        return;
      }

      // 1. Sensor Sanity Check (PRD v2.0 Sec 6.2.4)
      if (isAnomaly || snapshot.tdsPpm <= 0) {
        setSensorAnomaly(true);
        recordAgentRun({
          id: `run-${Date.now()}`,
          timestamp: now,
          observerSummary: `Anomali sensor terdeteksi: TDS terbaca ${snapshot.tdsPpm} ppm (probe kering/terputus).`,
          agronomistPlan: 'Menunda seluruh intervensi nutrisi maupun iklim sampai pembacaan sensor kembali valid.',
          proposedTool: 'none',
          proposedDurationSec: 0,
          mandorVerdict: 'blocked',
          blockReason: 'Mandor memblokir eksekusi otomatis karena status sensor_anomaly.',
        });
        return;
      }
      if (sensorAnomaly) {
        setSensorAnomaly(false);
      }

      // 2. Evaporation Detection (PRD v2.0 Sec 6.2.2)
      if (snapshot.tdsPpm > podLimits.ppmMax) {
        const fanNeeded = snapshot.temperature > podLimits.tempMax;
        recordAgentRun({
          id: `run-${Date.now()}`,
          timestamp: now,
          observerSummary: `TDS naik ke ${snapshot.tdsPpm} ppm (> ${podLimits.ppmMax} ppm) tanpa dosing disertai suhu ${snapshot.temperature}°C (VPD ${snapshot.vpdKpa} kPa).`,
          agronomistPlan: 'Air bak menyusut akibat penguapan (evaporation). Dilarang dosing nutrisi — kirim Human-in-the-Loop Alert untuk top-up air tawar.',
          proposedTool: fanNeeded ? 'set_fan' : 'none',
          proposedDurationSec: fanNeeded ? 30 : 0,
          mandorVerdict: fanNeeded && mode !== 'manual' ? 'approved' : 'noop',
        });
        if (fanNeeded && mode !== 'manual') {
          setTelemetry((prev) => ({ ...prev, fanOn: true, updatedAt: now }));
        }
        return;
      }

      // 3. Nutrient Low + Anti Dry-Run Check (PRD v2.0 Sec 6.2.3)
      if (snapshot.tdsPpm < podLimits.ppmMin) {
        const doseSec = snapshot.tdsPpm < podLimits.ppmMin - 200 ? 3 : 2;
        if (isDryRunLocked) {
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `TDS rendah (${snapshot.tdsPpm} ppm), namun Pompa 2 terkunci Anti Dry-Run.`,
            agronomistPlan: 'Botol stok AB Mix terindikasi habis setelah 2× dosing gagal menaikkan +15 ppm.',
            proposedTool: 'dose_nutrient',
            proposedDurationSec: doseSec,
            mandorVerdict: 'blocked',
            blockReason: 'Anti Dry-Run Lock aktif: cek botol AB Mix lalu buka kunci Pompa 2 secara manual.',
          });
          return;
        }

        if (currentCooldown > 0) {
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `Terdeteksi penurunan nutrisi: TDS ${snapshot.tdsPpm} ppm (< ${podLimits.ppmMin} ppm).`,
            agronomistPlan: `Perlu dosing AB Mix ${doseSec} dtk untuk memulihkan kepekatan bak 6.5L.`,
            proposedTool: 'dose_nutrient',
            proposedDurationSec: doseSec,
            mandorVerdict: 'blocked',
            blockReason: `Cooldown dosing aktif (${currentCooldown} dtk tersisa dari batas wajib 120 dtk).`,
          });
          pushLog({
            target: 'pump_dose',
            label: 'Pompa Dosing AB Mix',
            durationSec: doseSec,
            triggeredBy: 'agent',
            status: 'blocked',
            note: `Diblokir Mandor: cooldown ${currentCooldown} dtk tersisa`,
          });
          return;
        }

        if (mode === 'balanced') {
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `TDS turun ke ${snapshot.tdsPpm} ppm (target ${podLimits.ppmMin}–${podLimits.ppmMax} ppm).`,
            agronomistPlan: `Dosing ${doseSec} dtk aman untuk menaikkan kepekatan AB Mix pada volume 6.5L.`,
            proposedTool: 'dose_nutrient',
            proposedDurationSec: doseSec,
            mandorVerdict: 'approved',
          });
          executeDoseWithInterlock(doseSec, 'agent', 'executed', 'Eksekusi otomatis pada mode Balanced');
        } else {
          const approvalId = `apr-${Date.now()}`;
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `TDS turun ke ${snapshot.tdsPpm} ppm (target ${podLimits.ppmMin}–${podLimits.ppmMax} ppm).`,
            agronomistPlan: `Rekomendasi dosing AB Mix ${doseSec} dtk + auto-sirkulasi 15 dtk untuk homogenisasi.`,
            proposedTool: 'dose_nutrient',
            proposedDurationSec: doseSec,
            mandorVerdict: 'pending_approval',
          });
          setPendingApprovals((prev) => [
            {
              id: approvalId,
              createdAt: now,
              tool: 'dose_nutrient',
              durationSec: doseSec,
              reason: `TDS berada di ${snapshot.tdsPpm} ppm (< ${podLimits.ppmMin} ppm). Butuh dosing AB Mix ${doseSec} dtk.`,
              mandorNote: 'Lolos Risk Gate (≤ 5 dtk, cooldown aman). Menunggu persetujuan manusia.',
              tdsAtProposal: snapshot.tdsPpm,
            },
            ...prev.slice(0, 2),
          ]);
        }
        return;
      }

      // 4. Heatwave OR Early VPD Trigger (<0.4 kPa or >1.5 kPa) (PRD v2.0 Sec 6.2.1)
      const vpdOut = snapshot.vpdKpa < PRD_LIMITS.vpdMinKpa || snapshot.vpdKpa > PRD_LIMITS.vpdMaxKpa;
      if (snapshot.temperature > podLimits.tempMax || vpdOut) {
        const triggerReason =
          snapshot.temperature > podLimits.tempMax
            ? `Suhu kanopi tinggi (${snapshot.temperature}°C > ${podLimits.tempMax}°C, VPD ${snapshot.vpdKpa} kPa).`
            : `VPD di luar batas (${snapshot.vpdKpa} kPa) meski suhu ${snapshot.temperature}°C masih di bawah ${podLimits.tempMax}°C.`;

        if (mode === 'manual') {
          const approvalId = `apr-${Date.now()}`;
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: triggerReason,
            agronomistPlan: 'Aktifkan Cooling Fan 50×50 mm selama 30 dtk untuk menstabilkan iklim mikro daun Pakcoy.',
            proposedTool: 'set_fan',
            proposedDurationSec: 30,
            mandorVerdict: 'pending_approval',
          });
          setPendingApprovals((prev) => [
            {
              id: approvalId,
              createdAt: now,
              tool: 'set_fan',
              durationSec: 30,
              reason: triggerReason,
              mandorNote: 'Mode Manual aktif — menunggu konfirmasi operator.',
              tdsAtProposal: snapshot.tdsPpm,
            },
            ...prev.slice(0, 2),
          ]);
        } else {
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: triggerReason,
            agronomistPlan: 'Menyalakan Cooling Fan otomatis untuk menormalkan suhu/VPD kanopi.',
            proposedTool: 'set_fan',
            proposedDurationSec: 30,
            mandorVerdict: 'approved',
          });
          setTelemetry((prev) => ({ ...prev, fanOn: true, updatedAt: now }));
          pushLog({
            target: 'fan',
            label: 'Cooling Fan 50×50mm',
            durationSec: 30,
            triggeredBy: 'agent',
            status: 'executed',
            note: `Pendinginan/sirkulasi VPD otomatis (${mode.toUpperCase()})`,
          });
        }
        return;
      }

      // Optimal state
      recordAgentRun({
        id: `run-${Date.now()}`,
        timestamp: now,
        observerSummary: `Pembacaan normal: ${snapshot.tdsPpm} ppm, ${snapshot.temperature}°C, ${snapshot.humidity}% RH, VPD ${snapshot.vpdKpa} kPa.`,
        agronomistPlan: 'Kondisi bak tandon Pakcoy optimal. Tidak diperlukan intervensi aktuator.',
        proposedTool: 'none',
        proposedDurationSec: 0,
        mandorVerdict: 'noop',
      });
    },
    [activePod.ppmMax, activePod.ppmMin, activePod.tempMax, executeDoseWithInterlock, pushLog, recordAgentRun, sensorAnomaly],
  );

  const runAgentTick = useCallback(() => {
    runAgentEvaluation(
      telemetry,
      autonomyMode,
      emergencyLocked,
      cooldownRemaining,
      sensorAnomaly,
      doseDryRunLocked,
      {
        ppmMin: activePod.ppmMin,
        ppmMax: activePod.ppmMax,
        tempMax: activePod.tempMax,
      },
    );
  }, [
    activePod.ppmMax,
    activePod.ppmMin,
    activePod.tempMax,
    autonomyMode,
    cooldownRemaining,
    doseDryRunLocked,
    emergencyLocked,
    runAgentEvaluation,
    sensorAnomaly,
    telemetry,
  ]);

  const approveCommand = useCallback(
    (id: string): { ok: boolean; message: string } => {
      if (activePod.role === 'viewer') {
        return { ok: false, message: 'Peran Viewer hanya read-only.' };
      }
      if (emergencyLocked) {
        return { ok: false, message: 'Sistem terkunci EMERGENCY STOP.' };
      }
      const targetItem = pendingApprovals.find((item) => item.id === id);
      if (!targetItem) {
        return { ok: false, message: 'Persetujuan tidak ditemukan.' };
      }

      if (targetItem.tool === 'dose_nutrient') {
        if (doseDryRunLocked) {
          return { ok: false, message: 'Pompa 2 terkunci Anti Dry-Run.' };
        }
        if (cooldownRemaining > 0) {
          return { ok: false, message: `Cooldown dosing masih ${cooldownRemaining} detik.` };
        }
        if (doseActiveRef.current || telemetry.pumpDoseOn) {
          return { ok: false, message: 'Pompa dosing sedang berjalan.' };
        }
        executeDoseWithInterlock(
          targetItem.durationSec,
          'user',
          'approved',
          `Disetujui via Mobile App (${targetItem.durationSec} dtk)`,
        );
      } else if (targetItem.tool === 'set_fan') {
        setTelemetry((prev) => ({ ...prev, fanOn: true, updatedAt: formatTime() }));
        pushLog({
          target: 'fan',
          label: 'Cooling Fan 50×50mm',
          durationSec: targetItem.durationSec,
          triggeredBy: 'user',
          status: 'approved',
          note: 'Pendinginan kanopi disetujui via Mobile App',
        });
      } else if (targetItem.tool === 'set_light') {
        setTelemetry((prev) => ({ ...prev, lightOn: true, updatedAt: formatTime() }));
        pushLog({
          target: 'light',
          label: 'Grow Light 10W USB',
          durationSec: 0,
          triggeredBy: 'user',
          status: 'approved',
          note: 'Grow Light disetujui via Mobile App',
        });
      }
      setPendingApprovals((prev) => prev.filter((item) => item.id !== id));
      return { ok: true, message: 'Aksi disetujui & dikirim ke relay ESP32.' };
    },
    [
      activePod.role,
      cooldownRemaining,
      doseDryRunLocked,
      emergencyLocked,
      executeDoseWithInterlock,
      pendingApprovals,
      pushLog,
      telemetry.pumpDoseOn,
    ],
  );

  const rejectCommand = useCallback(
    (id: string): { ok: boolean; message: string } => {
      if (activePod.role === 'viewer') {
        return { ok: false, message: 'Peran Viewer hanya read-only.' };
      }
      const targetItem = pendingApprovals.find((item) => item.id === id);
      if (!targetItem) {
        return { ok: false, message: 'Persetujuan tidak ditemukan.' };
      }
      pushLog({
        target:
          targetItem.tool === 'dose_nutrient'
            ? 'pump_dose'
            : targetItem.tool === 'set_light'
              ? 'light'
              : 'fan',
        label:
          targetItem.tool === 'dose_nutrient'
            ? 'Pompa Dosing AB Mix'
            : targetItem.tool === 'set_light'
              ? 'Grow Light 10W USB'
              : 'Cooling Fan 50×50mm',
        durationSec: targetItem.durationSec,
        triggeredBy: 'user',
        status: 'rejected',
        note: 'Rekomendasi agen ditolak oleh pengguna',
      });
      setPendingApprovals((prev) => prev.filter((item) => item.id !== id));
      return { ok: true, message: 'Rekomendasi ditolak oleh pengguna.' };
    },
    [activePod.role, pendingApprovals, pushLog],
  );

  const triggerManualActuator = useCallback(
    (
      target: 'pump_circ' | 'pump_dose' | 'fan' | 'light',
      durationSec = 2,
    ): { ok: boolean; message: string } => {
      if (activePod.role === 'viewer') {
        return { ok: false, message: 'Peran Viewer hanya read-only. Hubungi Owner pod untuk akses kontrol.' };
      }
      if (emergencyLocked) {
        return { ok: false, message: 'Sistem terkunci EMERGENCY STOP. Pulihkan sistem terlebih dahulu.' };
      }
      if (target === 'pump_dose') {
        if (sensorAnomaly) {
          return { ok: false, message: 'Diblokir Mandor: status sensor_anomaly aktif (TDS/DHT22 invalid).' };
        }
        if (doseDryRunLocked) {
          return { ok: false, message: 'Pompa 2 terkunci Anti Dry-Run! Cek stok AB Mix lalu buka kunci.' };
        }
        if (durationSec > PRD_LIMITS.maxDoseSec) {
          pushLog({
            target: 'pump_dose',
            label: 'Pompa Dosing AB Mix',
            durationSec,
            triggeredBy: 'user',
            status: 'blocked',
            note: `Diblokir Mandor: durasi ${durationSec} dtk melampaui hard limit ${PRD_LIMITS.maxDoseSec} dtk`,
          });
          return {
            ok: false,
            message: `Diblokir Risk Gate Mandor: durasi ${durationSec} dtk melebihi batas keras ${PRD_LIMITS.maxDoseSec} dtk!`,
          };
        }
        if (cooldownRemaining > 0) {
          return { ok: false, message: `Risk Gate Mandor: Cooldown dosing masih ${cooldownRemaining} detik.` };
        }
        if (doseActiveRef.current || telemetry.pumpDoseOn) {
          return { ok: false, message: 'Pompa dosing sedang aktif. Tunggu hingga siklus selesai.' };
        }
        const safeSec = clamp(durationSec, 1, PRD_LIMITS.maxDoseSec);
        executeDoseWithInterlock(safeSec, 'user', 'executed', `Kontrol manual (Dosing ${safeSec} dtk)`);
        return {
          ok: true,
          message: `Dosing ${safeSec} dtk berjalan (auto-sirkulasi ${PRD_LIMITS.interlockCircSec} dtk menyusul).`,
        };
      }
      if (target === 'pump_circ') {
        if (telemetry.pumpDoseOn || doseActiveRef.current) {
          return { ok: false, message: 'Pompa 1 & Pompa 2 dilarang menyala bersamaan (tunggu dosing selesai).' };
        }
        if (circTimerRef.current) {
          clearTimeout(circTimerRef.current);
        }
        setTelemetry((prev) => ({ ...prev, pumpCircOn: true, updatedAt: formatTime() }));
        setInterlockRemaining(PRD_LIMITS.interlockCircSec);
        pushLog({
          target: 'pump_circ',
          label: 'Pompa Sirkulasi',
          durationSec: 15,
          triggeredBy: 'user',
          status: 'executed',
          note: 'Kontrol manual Sirkulasi 15 dtk',
        });
        const t = setTimeout(() => {
          setTelemetry((prev) => ({ ...prev, pumpCircOn: false, updatedAt: formatTime() }));
          setInterlockRemaining(0);
          circTimerRef.current = null;
        }, 15000);
        circTimerRef.current = t;
        timersRef.current.push(t);
        return { ok: true, message: 'Pompa sirkulasi aktif selama 15 detik.' };
      }
      if (target === 'light') {
        setTelemetry((prev) => {
          const nextLight = !prev.lightOn;
          pushLog({
            target: 'light',
            label: 'Grow Light 10W USB',
            durationSec: 0,
            triggeredBy: 'user',
            status: 'executed',
            note: nextLight ? 'Grow Light dinyalakan manual' : 'Grow Light dimatikan manual',
          });
          return { ...prev, lightOn: nextLight, updatedAt: formatTime() };
        });
        return { ok: true, message: 'Status Grow Light 10W diperbarui.' };
      }
      setTelemetry((prev) => {
        const nextFan = !prev.fanOn;
        pushLog({
          target: 'fan',
          label: 'Cooling Fan 50×50mm',
          durationSec: 0,
          triggeredBy: 'user',
          status: 'executed',
          note: nextFan ? 'Cooling Fan dinyalakan manual' : 'Cooling Fan dimatikan manual',
        });
        return { ...prev, fanOn: nextFan, updatedAt: formatTime() };
      });
      return { ok: true, message: 'Status Cooling Fan diperbarui.' };
    },
    [
      activePod.role,
      cooldownRemaining,
      doseDryRunLocked,
      emergencyLocked,
      executeDoseWithInterlock,
      pushLog,
      sensorAnomaly,
      telemetry.pumpDoseOn,
    ],
  );

  const acknowledgeEvaporationTopUp = useCallback(() => {
    if (activePod.role === 'viewer' || emergencyLocked) return;
    const midPpm = Math.round((activePod.ppmMin + activePod.ppmMax) / 2);
    setTelemetry((prev) => ({
      ...prev,
      tdsPpm: midPpm,
      temperature: 26.2,
      humidity: 68,
      vpdKpa: computeVpdKpa(26.2, 68),
      updatedAt: formatTime(),
    }));
    pushLog({
      target: 'all',
      label: 'Top-Up Air Tawar',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Pengguna mengonfirmasi penambahan air tawar manual pasca penguapan',
    });
  }, [activePod.ppmMax, activePod.ppmMin, activePod.role, emergencyLocked, pushLog]);

  const resetDryRunLock = useCallback(() => {
    if (activePod.role === 'viewer' || emergencyLocked) return;
    setDoseDryRunLocked(false);
    setDryRunFailures(0);
    pushLog({
      target: 'pump_dose',
      label: 'Pompa Dosing AB Mix',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Kunci Anti Dry-Run dibuka setelah pengecekan botol stok AB Mix',
    });
  }, [activePod.role, emergencyLocked, pushLog]);

  const triggerEmergencyStop = useCallback(() => {
    if (activePod.role === 'viewer') return;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    circTimerRef.current = null;
    doseActiveRef.current = false;
    setPods((prev) =>
      prev.map((pod) =>
        pod.id === activePodId
          ? { ...pod, emergencyLocked: true, autonomyMode: 'manual' }
          : pod,
      ),
    );
    setInterlockRemaining(0);
    setPendingApprovals([]);
    setTelemetry((prev) => ({
      ...prev,
      pumpCircOn: false,
      pumpDoseOn: false,
      fanOn: false,
      lightOn: false,
      updatedAt: formatTime(),
    }));
    pushLog({
      target: 'all',
      label: 'EMERGENCY STOP',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Seluruh 4 relai diputus paksa & sistem dikunci ke mode MANUAL',
    });
  }, [activePod.role, activePodId, pushLog]);

  const clearEmergencyLock = useCallback(() => {
    if (activePod.role === 'viewer') return;
    setPods((prev) =>
      prev.map((pod) =>
        pod.id === activePodId ? { ...pod, emergencyLocked: false } : pod,
      ),
    );
    pushLog({
      target: 'all',
      label: 'Pemulihan Sistem',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Kunci Emergency Stop dibuka (tetap di mode Manual)',
    });
  }, [activePod.role, activePodId, pushLog]);

  const switchPod = useCallback(
    (podId: string) => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
      circTimerRef.current = null;
      doseActiveRef.current = false;
      setInterlockRemaining(0);
      setCooldownRemaining(0);
      setPendingApprovals([]);
      setSensorAnomaly(false);
      setDoseDryRunLocked(false);
      setDryRunFailures(0);
      setActivePodId(podId);
      setPodSheetOpen(false);
      if (cloudSyncState === 'synced' && isUuid(podId)) {
        void loadPodRecords(podId);
      }
    },
    [cloudSyncState, loadPodRecords],
  );

  const createPod = useCallback(
    async (name: string): Promise<{ ok: boolean; message: string }> => {
      const cleanName = name.trim() || `Pakcoy Pod #0${pods.length + 1}`;
      if (supabase && user.authenticated && cloudSyncState === 'synced') {
        const { data, error } = await supabase
          .from('farm_pods')
          .insert({
            owner_id: user.id,
            name: cleanName,
            crop_type: 'Pakcoy • Wick 6 Lubang (6.5L)',
            autonomy_mode: 'strict',
          })
          .select('id')
          .single();

        if (error || !data) {
          return {
            ok: false,
            message: error?.message ?? 'Gagal membuat Farm Pod di Supabase.',
          };
        }

        await supabase.from('pod_members').upsert(
          {
            pod_id: data.id,
            user_id: user.id,
            email: user.email,
            role: 'owner',
          },
          { onConflict: 'pod_id,email' },
        );

        await refreshCloudData();
        setActivePodId(String(data.id));
        return { ok: true, message: `${cleanName} tersimpan ke Supabase.` };
      }

      const newPod: FarmPod = {
        id: `pod-${Date.now()}`,
        name: cleanName,
        cropType: 'Pakcoy • Wick 6 Lubang (6.5L)',
        deviceUid: null,
        claimCode: null,
        paired: false,
        role: 'owner',
        autonomyMode: 'strict',
        emergencyLocked: false,
        ppmMin: PRD_LIMITS.targetPpmMin,
        ppmMax: PRD_LIMITS.targetPpmMax,
        tempMax: PRD_LIMITS.targetTempMax,
        tdsCalFactor: 1.0,
        members: [{ id: `m-${Date.now()}`, email: user.email, role: 'owner' }],
      };
      setPods((prev) => [...prev, newPod]);
      setActivePodId(newPod.id);
      return { ok: true, message: `${cleanName} dibuat (lokal).` };
    },
    [cloudSyncState, pods.length, refreshCloudData, user.authenticated, user.email, user.id],
  );

  const updatePodConfig = useCallback(
    (config: {
      ppmMin: number;
      ppmMax: number;
      tempMax: number;
      tdsCalFactor: number;
    }): { ok: boolean; message: string } => {
      if (activePod.role === 'viewer') {
        return { ok: false, message: 'Peran Viewer hanya read-only. Hubungi Owner pod.' };
      }
      const ppmMin = clamp(Math.round(config.ppmMin), 400, 1400);
      const ppmMax = clamp(Math.round(config.ppmMax), 500, 1600);
      const tempMax = clamp(Number(config.tempMax.toFixed(1)), 22, 34);
      const tdsCalFactor = clamp(Number(config.tdsCalFactor.toFixed(2)), 0.75, 1.25);

      if (ppmMin >= ppmMax - 40) {
        return { ok: false, message: 'Target PPM Max harus minimal 40 ppm lebih tinggi dari PPM Min.' };
      }

      const prevCal = activePod.tdsCalFactor || 1.0;
      setPods((prev) =>
        prev.map((pod) =>
          pod.id === activePodId
            ? { ...pod, ppmMin, ppmMax, tempMax, tdsCalFactor }
            : pod,
        ),
      );
      setTelemetry((prev) => ({
        ...prev,
        tdsPpm: clamp(Math.round((prev.tdsPpm / prevCal) * tdsCalFactor), 0, 1500),
        updatedAt: formatTime(),
      }));
      if (cloudWritable && supabase) {
        void supabase
          .from('farm_pods')
          .update({
            ppm_min: ppmMin,
            ppm_max: ppmMax,
            temp_max: tempMax,
            tds_cal_factor: tdsCalFactor,
          })
          .eq('id', activePodId);
      }
      pushLog({
        target: 'all',
        label: 'Kalibrasi & Agronomi',
        durationSec: 0,
        triggeredBy: 'user',
        status: 'executed',
        note: `${activePod.name}: Target ${ppmMin}–${ppmMax} ppm, Suhu ≤ ${tempMax}°C, Kalibrasi TDS ${tdsCalFactor.toFixed(2)}×`,
      });
      return { ok: true, message: 'Konfigurasi target & kalibrasi TDS berhasil disimpan.' };
    },
    [activePod.name, activePod.role, activePod.tdsCalFactor, activePodId, cloudWritable, pushLog],
  );

  const claimDevice = useCallback(
    async (claimCode: string): Promise<{ ok: boolean; message: string }> => {
      if (activePod.role === 'viewer') {
        return { ok: false, message: 'Peran Viewer tidak dapat menautkan perangkat ESP32.' };
      }
      const normalized = claimCode.trim().toUpperCase();
      if (!/^FC-[A-Z0-9]{4}$/.test(normalized)) {
        return { ok: false, message: 'Format kode klaim harus FC-XXXX (contoh: FC-8492).' };
      }
      if (cloudWritable && supabase) {
        const { data, error } = await supabase.rpc('claim_device_for_pod', {
          target_pod_id: activePodId,
          input_claim_code: normalized,
        });
        if (error) {
          return { ok: false, message: error.message };
        }
        const row = Array.isArray(data) ? data[0] : null;
        setPods((prev) =>
          prev.map((pod) =>
            pod.id === activePodId
              ? {
                  ...pod,
                  paired: true,
                  claimCode: row?.claim_code ?? normalized,
                  deviceUid: row?.device_uid ?? `ESP32-${normalized.slice(3)}`,
                }
              : pod,
          ),
        );
      } else {
        setPods((prev) =>
          prev.map((pod) =>
            pod.id === activePodId
              ? {
                  ...pod,
                  paired: true,
                  claimCode: normalized,
                  deviceUid: `ESP32-${normalized.slice(3)}`,
                }
              : pod,
          ),
        );
      }
      pushLog({
        target: 'all',
        label: 'Device Pairing',
        durationSec: 0,
        triggeredBy: 'user',
        status: 'executed',
        note: `ESP32 (${normalized}) berhasil ditautkan ke ${activePod.name}`,
      });
      return { ok: true, message: `Alat ${normalized} tertaut ke ${activePod.name}.` };
    },
    [activePod.name, activePod.role, activePodId, cloudWritable, pushLog],
  );

  const unpairDevice = useCallback(
    async (): Promise<{ ok: boolean; message: string }> => {
      if (activePod.role === 'viewer') {
        return { ok: false, message: 'Peran Viewer tidak dapat melepas tautan perangkat ESP32.' };
      }
      if (!activePod.paired) {
        return { ok: false, message: 'Pod ini belum memiliki alat ESP32 yang tertaut.' };
      }
      const prevCode = activePod.claimCode ?? activePod.deviceUid ?? 'ESP32';
      if (cloudWritable && supabase) {
        const { error } = await supabase.rpc('unpair_device_for_pod', {
          target_pod_id: activePodId,
        });
        if (error) {
          return { ok: false, message: error.message };
        }
      }
      setPods((prev) =>
        prev.map((pod) =>
          pod.id === activePodId
            ? {
                ...pod,
                paired: false,
                claimCode: null,
                deviceUid: null,
              }
            : pod,
        ),
      );
      pushLog({
        target: 'all',
        label: 'Device Unpair',
        durationSec: 0,
        triggeredBy: 'user',
        status: 'executed',
        note: `Tautan ${prevCode} dilepas dari ${activePod.name}`,
      });
      return { ok: true, message: `Tautan ${prevCode} berhasil dilepas dari ${activePod.name}.` };
    },
    [activePod.claimCode, activePod.deviceUid, activePod.name, activePod.paired, activePod.role, activePodId, cloudWritable, pushLog],
  );

  const inviteMember = useCallback(
    async (email: string, role: PodRole): Promise<{ ok: boolean; message: string }> => {
      if (activePod.role !== 'owner') {
        return { ok: false, message: 'Hanya Owner pod yang dapat mengundang anggota.' };
      }
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        return { ok: false, message: 'Masukkan alamat email yang valid.' };
      }
      if (cloudWritable && supabase) {
        const { error } = await supabase.from('pod_members').upsert(
          {
            pod_id: activePodId,
            email: cleanEmail,
            role,
          },
          { onConflict: 'pod_id,email' },
        );
        if (error) {
          return { ok: false, message: error.message };
        }
      }
      setPods((prev) =>
        prev.map((pod) =>
          pod.id === activePodId
            ? {
                ...pod,
                members: [
                  ...pod.members.filter((m) => m.email !== cleanEmail),
                  { id: `m-${Date.now()}`, email: cleanEmail, role },
                ],
              }
            : pod,
        ),
      );
      return { ok: true, message: `${cleanEmail} diundang sebagai ${role.toUpperCase()}.` };
    },
    [activePod.role, activePodId, cloudWritable],
  );

  const signInWithSupabase = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; message: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        return { ok: false, message: 'Masukkan alamat email yang valid.' };
      }
      if (password.length < 6) {
        return { ok: false, message: 'Password minimal 6 karakter.' };
      }
      if (cleanEmail === DUMMY_ADMIN_USER.email && password === DUMMY_ADMIN_USER.password) {
        dummySessionRef.current = true;
        writeDummySession(true);
        setUser({
          id: DUMMY_ADMIN_USER.id,
          email: DUMMY_ADMIN_USER.email,
          fullName: DUMMY_ADMIN_USER.fullName,
          authenticated: true,
        });
        setCloudSyncState(isSupabaseConfigured ? 'guest' : 'disabled');
        setCloudSyncNote('Masuk menggunakan akun dummy lokal (admin@gmail.com).');
        return { ok: true, message: 'Berhasil masuk sebagai Admin (Dummy).' };
      }
      if (!supabase) {
        if (cleanEmail === DUMMY_ADMIN_USER.email) {
          return { ok: false, message: 'Password salah untuk akun dummy admin@gmail.com.' };
        }
        setUser({
          id: `usr-${Date.now()}`,
          email: cleanEmail,
          fullName: cleanEmail.split('@')[0] || 'Operator FarmCrew',
          authenticated: true,
        });
        return { ok: true, message: 'Masuk dalam mode lokal.' };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) {
        return { ok: false, message: error.message };
      }
      if (data.user) {
        await syncFromSupabase(data.user);
      }
      return { ok: true, message: 'Berhasil masuk ke akun Supabase.' };
    },
    [syncFromSupabase],
  );

  const registerWithSupabase = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
    ): Promise<{ ok: boolean; message: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = fullName.trim() || cleanEmail.split('@')[0] || 'Petani Baru';
      if (!cleanEmail.includes('@')) {
        return { ok: false, message: 'Masukkan alamat email yang valid.' };
      }
      if (password.length < 8 || !/[A-Z]/.test(password) || !/[0-9!@#$%^&*(),.?":{}|<>_\-+=]/.test(password)) {
        return {
          ok: false,
          message: 'Password minimal 8 karakter, harus memiliki huruf kapital serta angka/simbol.',
        };
      }
      if (!supabase) {
        setUser({
          id: `usr-${Date.now()}`,
          email: cleanEmail,
          fullName: cleanName,
          authenticated: true,
        });
        return { ok: true, message: 'Akun dibuat dalam mode lokal.' };
      }

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: cleanName },
        },
      });
      if (error) {
        return { ok: false, message: error.message };
      }
      if (data.session?.user) {
        await syncFromSupabase(data.session.user);
        return { ok: true, message: 'Akun Supabase aktif dan langsung tersinkron.' };
      }
      return {
        ok: true,
        message: 'Pendaftaran berhasil! Cek email kamu untuk konfirmasi lalu login.',
      };
    },
    [syncFromSupabase],
  );

  const resetPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        return { ok: false, message: 'Masukkan alamat email yang valid.' };
      }
      if (!supabase) {
        return {
          ok: true,
          message: `Simulasi reset password siap dikirim ke ${cleanEmail}.`,
        };
      }
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (error) {
        return { ok: false, message: error.message };
      }
      return {
        ok: true,
        message: `Tautan reset password telah dikirim ke ${cleanEmail}.`,
      };
    },
    [],
  );

  const signOut = useCallback(async () => {
    dummySessionRef.current = false;
    writeDummySession(false);
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser((prev) => ({ ...prev, authenticated: false }));
    setCloudSyncState(isSupabaseConfigured ? 'guest' : 'disabled');
    setCloudSyncNote(
      isSupabaseConfigured
        ? 'Masuk dengan akun Supabase atau akun dummy untuk menyinkronkan kebun.'
        : null,
    );
  }, []);

  const healthScore = useMemo(
    () =>
      computeHealthScore(telemetry, emergencyLocked, sensorAnomaly, {
        ppmMin: activePod.ppmMin,
        ppmMax: activePod.ppmMax,
        tempMax: activePod.tempMax,
      }),
    [activePod.ppmMax, activePod.ppmMin, activePod.tempMax, emergencyLocked, sensorAnomaly, telemetry],
  );

  const avatarStates: AgentAvatarStates = useMemo(
    () => ({
      pengamat: sensorAnomaly ? 'alert' : activePod.paired ? 'scanning' : 'idle',
      agronom:
        sensorAnomaly || emergencyLocked
          ? 'idle'
          : evaporationAlert
            ? 'alert'
            : latestAgentRun.mandorVerdict === 'noop'
              ? 'idle'
              : 'thinking',
      operator: emergencyLocked
        ? 'blocked'
        : telemetry.pumpDoseOn || telemetry.pumpCircOn
          ? 'acting'
          : pendingApprovals.length > 0
            ? 'waiting_approval'
            : 'idle',
      mandor:
        emergencyLocked ||
        doseDryRunLocked ||
        sensorAnomaly ||
        latestAgentRun.mandorVerdict === 'blocked'
          ? 'blocked'
          : pendingApprovals.length > 0
            ? 'waiting_approval'
            : latestAgentRun.mandorVerdict === 'approved'
              ? 'approved'
              : 'idle',
    }),
    [
      activePod.paired,
      doseDryRunLocked,
      emergencyLocked,
      evaporationAlert,
      latestAgentRun.mandorVerdict,
      pendingApprovals.length,
      sensorAnomaly,
      telemetry.pumpCircOn,
      telemetry.pumpDoseOn,
    ],
  );

  const netpots: NetpotItem[] = useMemo(() => {
    const isOptimal =
      !sensorAnomaly &&
      telemetry.tdsPpm >= activePod.ppmMin &&
      telemetry.tdsPpm <= activePod.ppmMax &&
      telemetry.temperature <= activePod.tempMax;
    const baseScore = isOptimal ? 95 : 72;
    return Array.from({ length: PRD_LIMITS.netpotCount }, (_, idx) => {
      const score = clamp(baseScore + (idx % 2 === 0 ? 2 : -3), 45, 99);
      return {
        id: idx + 1,
        label: `Netpot #${idx + 1}`,
        stage: 'Vegetatif H-14',
        vigorScore: score,
        status: isOptimal ? 'optimal' : 'attention',
      };
    });
  }, [
    activePod.ppmMax,
    activePod.ppmMin,
    activePod.tempMax,
    sensorAnomaly,
    telemetry.tdsPpm,
    telemetry.temperature,
  ]);

  const value: FarmCrewContextValue = {
    user,
    authReady,
    cloudSyncState,
    cloudSyncNote,
    pods,
    activePod,
    telemetry,
    autonomyMode,
    emergencyLocked,
    evaporationAlert,
    sensorAnomaly,
    doseDryRunLocked,
    dryRunFailures,
    serverUrl,
    cooldownRemaining,
    interlockRemaining,
    healthScore,
    netpots,
    telemetryHistory,
    agentHistory,
    latestAgentRun,
    avatarStates,
    pendingApprovals,
    logs,
    quickSheetOpen,
    podSheetOpen,
    setQuickSheetOpen,
    setPodSheetOpen,
    setAutonomyMode,
    setServerUrl,
    switchPod,
    createPod,
    updatePodConfig,
    claimDevice,
    unpairDevice,
    inviteMember,
    signInWithSupabase,
    registerWithSupabase,
    resetPassword,
    signOut,
    refreshCloudData,
    runAgentTick,
    approveCommand,
    rejectCommand,
    triggerManualActuator,
    acknowledgeEvaporationTopUp,
    resetDryRunLock,
    triggerEmergencyStop,
    clearEmergencyLock,
  };

  return <FarmCrewContext.Provider value={value}>{children}</FarmCrewContext.Provider>;
}

export function useFarmCrew() {
  const ctx = useContext(FarmCrewContext);
  if (!ctx) {
    throw new Error('useFarmCrew must be used within FarmCrewProvider');
  }
  return ctx;
}
