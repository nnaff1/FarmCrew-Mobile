import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { computeVpdKpa, PRD_LIMITS } from '@/constants/farmcrew-theme';

export type Esp32Connection = 'online' | 'offline' | 'simulation';
export type AutonomyMode = 'manual' | 'strict' | 'balanced';
export type SimScenario = 'normal' | 'nutrient_low' | 'heatwave' | 'evaporation' | 'sensor_anomaly';
export type ActuatorTarget = 'pump_circ' | 'pump_dose' | 'fan' | 'light' | 'all';
export type CommandStatus = 'executed' | 'approved' | 'rejected' | 'blocked' | 'pending';
export type TriggerSource = 'agent' | 'user' | 'interlock' | 'watchdog';
export type PodRole = 'owner' | 'operator' | 'viewer';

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
  source: 'hardware' | 'sim';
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
  pods: FarmPod[];
  activePod: FarmPod;
  telemetry: TelemetryState;
  autonomyMode: AutonomyMode;
  scenario: SimScenario;
  emergencyLocked: boolean;
  evaporationAlert: boolean;
  sensorAnomaly: boolean;
  doseDryRunLocked: boolean;
  dryRunFailures: number;
  serverUrl: string;
  useSimulator: boolean;
  cooldownRemaining: number;
  interlockRemaining: number;
  healthScore: number;
  netpots: NetpotItem[];
  telemetryHistory: TelemetrySample[];
  agentHistory: AgentRunRecord[];
  latestAgentRun: AgentRunRecord;
  pendingApprovals: PendingApproval[];
  logs: ActuatorLog[];
  quickSheetOpen: boolean;
  podSheetOpen: boolean;
  setQuickSheetOpen: (open: boolean) => void;
  setPodSheetOpen: (open: boolean) => void;
  setAutonomyMode: (mode: AutonomyMode) => void;
  setServerUrl: (url: string) => void;
  setUseSimulator: (useSim: boolean) => void;
  switchPod: (podId: string) => void;
  createPod: (name: string) => void;
  claimDevice: (claimCode: string) => { ok: boolean; message: string };
  inviteMember: (email: string, role: PodRole) => { ok: boolean; message: string };
  signInDemo: (email: string, fullName: string) => void;
  signOut: () => void;
  triggerScenario: (next: SimScenario) => void;
  runAgentTick: () => void;
  approveCommand: (id: string) => void;
  rejectCommand: (id: string) => void;
  triggerManualActuator: (
    target: 'pump_circ' | 'pump_dose' | 'fan' | 'light',
    durationSec?: number,
  ) => { ok: boolean; message: string };
  acknowledgeEvaporationTopUp: () => void;
  resetDryRunLock: () => void;
  simulateDryRunCheck: () => { ok: boolean; message: string };
  triggerEmergencyStop: () => void;
  clearEmergencyLock: () => void;
}

const FarmCrewContext = createContext<FarmCrewContextValue | null>(null);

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
): number {
  if (emergencyLocked) return 42;
  if (sensorAnomaly) return 35;

  let ppmScore = 100;
  if (t.tdsPpm < PRD_LIMITS.targetPpmMin) {
    ppmScore -= ((PRD_LIMITS.targetPpmMin - t.tdsPpm) / 350) * 45;
  } else if (t.tdsPpm > PRD_LIMITS.targetPpmMax) {
    ppmScore -= ((t.tdsPpm - PRD_LIMITS.targetPpmMax) / 350) * 45;
  }

  let tempScore = 100;
  if (t.temperature < PRD_LIMITS.targetTempMin) {
    tempScore -= (PRD_LIMITS.targetTempMin - t.temperature) * 8;
  } else if (t.temperature > PRD_LIMITS.targetTempMax) {
    tempScore -= (t.temperature - PRD_LIMITS.targetTempMax) * 9;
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
      esp32Status: 'simulation',
      source: 'sim',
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

export function FarmCrewProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount>({
    id: 'usr-01',
    email: 'affan@farmcrew.id',
    fullName: 'Affan',
    authenticated: true,
  });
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
    esp32Status: 'simulation',
    source: 'sim',
    updatedAt: '13:35:00',
  });

  const [autonomyMode, setAutonomyModeState] = useState<AutonomyMode>('strict');
  const [scenario, setScenario] = useState<SimScenario>('normal');
  const [emergencyLocked, setEmergencyLocked] = useState(false);
  const [evaporationAlert, setEvaporationAlert] = useState(false);
  const [sensorAnomaly, setSensorAnomaly] = useState(false);
  const [doseDryRunLocked, setDoseDryRunLocked] = useState(false);
  const [dryRunFailures, setDryRunFailures] = useState(0);

  const [serverUrl, setServerUrl] = useState('https://farmcrew-api.koyeb.app');
  const [useSimulator, setUseSimulator] = useState(true);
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

  const activePod = useMemo(
    () => pods.find((p) => p.id === activePodId) ?? pods[0],
    [activePodId, pods],
  );

  const pushLog = useCallback((entry: Omit<ActuatorLog, 'id' | 'timestamp'>) => {
    setLogs((prev) => [
      {
        ...entry,
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatTime(),
      },
      ...prev,
    ].slice(0, 20));
  }, []);

  const executeDoseWithInterlock = useCallback(
    (
      durationSec: number,
      triggeredBy: TriggerSource,
      status: CommandStatus,
      note: string,
      simulateEmptyBottle = false,
    ) => {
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
        const ppmGain = simulateEmptyBottle ? 4 : clampedDuration * 55;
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
        }, PRD_LIMITS.interlockCircSec * 1000);
        timersRef.current.push(circTimer);
      }, clampedDuration * 1000);
      timersRef.current.push(doseTimer);
    },
    [pushLog],
  );

  // Cooldown & interlock countdown + organic sensor jitter every 1s / 4.5s
  useEffect(() => {
    const secInterval = setInterval(() => {
      setCooldownRemaining((c) => (c > 0 ? c - 1 : 0));
      setInterlockRemaining((i) => (i > 0 ? i - 1 : 0));
    }, 1000);

    const telemetryInterval = setInterval(() => {
      setTelemetry((prev) => {
        if (scenario === 'sensor_anomaly') {
          const nextState: TelemetryState = {
            ...prev,
            tdsPpm: 0,
            vpdKpa: computeVpdKpa(prev.temperature, prev.humidity),
            esp32Status: useSimulator ? 'simulation' : activePod.paired ? 'online' : 'offline',
            source: useSimulator ? 'sim' : 'hardware',
            updatedAt: formatTime(),
          };
          return nextState;
        }

        const targetPpm =
          scenario === 'nutrient_low'
            ? 450
            : scenario === 'evaporation'
              ? 1110
              : 920;
        const targetTemp =
          scenario === 'heatwave'
            ? 33.0
            : scenario === 'evaporation'
              ? 29.8
              : 26.2;
        const targetHum =
          scenario === 'heatwave'
            ? 54
            : scenario === 'evaporation'
              ? 52
              : 68;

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
          esp32Status: useSimulator ? 'simulation' : activePod.paired ? 'online' : 'offline',
          source: useSimulator ? 'sim' : 'hardware',
          updatedAt: formatTime(),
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
          healthScore: computeHealthScore(nextState, emergencyLocked, sensorAnomaly),
          inTarget:
            nextState.tdsPpm >= PRD_LIMITS.targetPpmMin &&
            nextState.tdsPpm <= PRD_LIMITS.targetPpmMax &&
            nextState.temperature >= PRD_LIMITS.targetTempMin &&
            nextState.temperature <= PRD_LIMITS.targetTempMax &&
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
      timersRef.current.forEach(clearTimeout);
    };
  }, [activePod.paired, emergencyLocked, scenario, sensorAnomaly, useSimulator]);

  const setAutonomyMode = useCallback(
    (mode: AutonomyMode) => {
      if (activePod.role === 'viewer') return;
      if (emergencyLocked && mode !== 'manual') {
        setEmergencyLocked(false);
      }
      setAutonomyModeState(mode);
      pushLog({
        target: 'all',
        label: 'Konfigurasi Pod',
        durationSec: 0,
        triggeredBy: 'user',
        status: 'executed',
        note: `Mode otonomi ${activePod.name} diubah ke ${mode.toUpperCase()}`,
      });
    },
    [activePod.name, activePod.role, emergencyLocked, pushLog],
  );

  const recordAgentRun = useCallback((run: AgentRunRecord) => {
    setLatestAgentRun(run);
    setAgentHistory((prev) => [run, ...prev].slice(0, 30));
  }, []);

  const runAgentEvaluation = useCallback(
    (
      snapshot: TelemetryState,
      mode: AutonomyMode,
      locked: boolean,
      currentCooldown: number,
      isAnomaly: boolean,
      isDryRunLocked: boolean,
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

      // 2. Evaporation Detection (PRD v2.0 Sec 6.2.2)
      if (snapshot.tdsPpm > PRD_LIMITS.targetPpmMax) {
        setEvaporationAlert(true);
        recordAgentRun({
          id: `run-${Date.now()}`,
          timestamp: now,
          observerSummary: `TDS naik ke ${snapshot.tdsPpm} ppm tanpa dosing disertai suhu ${snapshot.temperature}°C (VPD ${snapshot.vpdKpa} kPa).`,
          agronomistPlan: 'Air bak menyusut akibat penguapan (evaporation). Dilarang dosing nutrisi — kirim Human-in-the-Loop Alert untuk top-up air tawar.',
          proposedTool: snapshot.temperature > PRD_LIMITS.targetTempMax ? 'set_fan' : 'none',
          proposedDurationSec: snapshot.temperature > PRD_LIMITS.targetTempMax ? 30 : 0,
          mandorVerdict: snapshot.temperature > PRD_LIMITS.targetTempMax && mode !== 'manual' ? 'approved' : 'noop',
        });
        if (snapshot.temperature > PRD_LIMITS.targetTempMax && mode !== 'manual') {
          setTelemetry((prev) => ({ ...prev, fanOn: true, updatedAt: now }));
        }
        return;
      }

      // 3. Nutrient Low + Anti Dry-Run Check (PRD v2.0 Sec 6.2.3)
      if (snapshot.tdsPpm < PRD_LIMITS.targetPpmMin) {
        const doseSec = snapshot.tdsPpm < 600 ? 3 : 2;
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
            observerSummary: `Terdeteksi penurunan nutrisi: TDS ${snapshot.tdsPpm} ppm (< ${PRD_LIMITS.targetPpmMin} ppm).`,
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
            observerSummary: `TDS turun ke ${snapshot.tdsPpm} ppm (target 800–1.050 ppm).`,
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
            observerSummary: `TDS turun ke ${snapshot.tdsPpm} ppm (target 800–1.050 ppm).`,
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
              reason: `TDS berada di ${snapshot.tdsPpm} ppm (< 800 ppm). Butuh dosing AB Mix ${doseSec} dtk.`,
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
      if (snapshot.temperature > PRD_LIMITS.targetTempMax || vpdOut) {
        const triggerReason =
          snapshot.temperature > PRD_LIMITS.targetTempMax
            ? `Suhu kanopi tinggi (${snapshot.temperature}°C > ${PRD_LIMITS.targetTempMax}°C, VPD ${snapshot.vpdKpa} kPa).`
            : `VPD di luar batas (${snapshot.vpdKpa} kPa) meski suhu ${snapshot.temperature}°C masih di bawah 28°C.`;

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
    [executeDoseWithInterlock, pushLog, recordAgentRun],
  );

  const runAgentTick = useCallback(() => {
    runAgentEvaluation(
      telemetry,
      autonomyMode,
      emergencyLocked,
      cooldownRemaining,
      sensorAnomaly,
      doseDryRunLocked,
    );
  }, [
    autonomyMode,
    cooldownRemaining,
    doseDryRunLocked,
    emergencyLocked,
    runAgentEvaluation,
    sensorAnomaly,
    telemetry,
  ]);

  const triggerScenario = useCallback(
    (next: SimScenario) => {
      setScenario(next);
      setUseSimulator(true);
      setEvaporationAlert(next === 'evaporation');
      setSensorAnomaly(next === 'sensor_anomaly');

      const temp =
        next === 'heatwave'
          ? 33.0
          : next === 'evaporation'
            ? 29.8
            : 26.2;
      const hum =
        next === 'heatwave'
          ? 54
          : next === 'evaporation'
            ? 52
            : 68;
      const tds =
        next === 'nutrient_low'
          ? 450
          : next === 'evaporation'
            ? 1110
            : next === 'sensor_anomaly'
              ? 0
              : 920;

      const nextTelemetry: TelemetryState = {
        ...telemetry,
        tdsPpm: tds,
        temperature: temp,
        humidity: hum,
        vpdKpa: computeVpdKpa(temp, hum),
        fanOn: next === 'normal' ? false : telemetry.fanOn,
        esp32Status: 'simulation',
        source: 'sim',
        updatedAt: formatTime(),
      };

      setTelemetry(nextTelemetry);
      runAgentEvaluation(
        nextTelemetry,
        autonomyMode,
        emergencyLocked,
        cooldownRemaining,
        next === 'sensor_anomaly',
        doseDryRunLocked,
      );
    },
    [autonomyMode, cooldownRemaining, doseDryRunLocked, emergencyLocked, runAgentEvaluation, telemetry],
  );

  const approveCommand = useCallback(
    (id: string) => {
      if (activePod.role === 'viewer') return;
      const targetItem = pendingApprovals.find((item) => item.id === id);
      if (!targetItem || emergencyLocked) return;

      if (targetItem.tool === 'dose_nutrient') {
        if (cooldownRemaining > 0 || doseDryRunLocked) return;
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
    },
    [activePod.role, cooldownRemaining, doseDryRunLocked, emergencyLocked, executeDoseWithInterlock, pendingApprovals, pushLog],
  );

  const rejectCommand = useCallback(
    (id: string) => {
      if (activePod.role === 'viewer') return;
      const targetItem = pendingApprovals.find((item) => item.id === id);
      if (!targetItem) return;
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
        const safeSec = clamp(durationSec, 1, PRD_LIMITS.maxDoseSec);
        executeDoseWithInterlock(safeSec, 'user', 'executed', `Kontrol manual (Dosing ${safeSec} dtk)`);
        return {
          ok: true,
          message: `Dosing ${safeSec} dtk berjalan (auto-sirkulasi ${PRD_LIMITS.interlockCircSec} dtk menyusul).`,
        };
      }
      if (target === 'pump_circ') {
        if (telemetry.pumpDoseOn) {
          return { ok: false, message: 'Pompa 1 & Pompa 2 dilarang menyala bersamaan (tunggu dosing selesai).' };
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
        }, 15000);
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
    setEvaporationAlert(false);
    setScenario('normal');
    setTelemetry((prev) => ({
      ...prev,
      tdsPpm: 920,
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
  }, [pushLog]);

  const resetDryRunLock = useCallback(() => {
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
  }, [pushLog]);

  const simulateDryRunCheck = useCallback((): { ok: boolean; message: string } => {
    if (emergencyLocked || doseDryRunLocked || cooldownRemaining > 0) {
      return { ok: false, message: 'Tidak bisa uji Dry-Run saat E-Stop, Cooldown, atau sudah terkunci.' };
    }
    executeDoseWithInterlock(2, 'user', 'executed', 'Uji dosis botol kosong (Simulasi Dry-Run)', true);
    return {
      ok: true,
      message: 'Simulasi dosing botol kosong berjalan — jika +15 ppm gagal 2×, Mandor mengunci Pompa 2.',
    };
  }, [cooldownRemaining, doseDryRunLocked, emergencyLocked, executeDoseWithInterlock]);

  const triggerEmergencyStop = useCallback(() => {
    if (activePod.role === 'viewer') return;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setEmergencyLocked(true);
    setAutonomyModeState('manual');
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
  }, [activePod.role, pushLog]);

  const clearEmergencyLock = useCallback(() => {
    if (activePod.role === 'viewer') return;
    setEmergencyLocked(false);
    pushLog({
      target: 'all',
      label: 'Pemulihan Sistem',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Kunci Emergency Stop dibuka (tetap di mode Manual)',
    });
  }, [activePod.role, pushLog]);

  const switchPod = useCallback((podId: string) => {
    setActivePodId(podId);
    setPodSheetOpen(false);
  }, []);

  const createPod = useCallback(
    (name: string) => {
      const cleanName = name.trim() || `Pakcoy Pod #0${pods.length + 1}`;
      const newPod: FarmPod = {
        id: `pod-${Date.now()}`,
        name: cleanName,
        cropType: 'Pakcoy • Wick 6 Lubang (6.5L)',
        deviceUid: null,
        claimCode: null,
        paired: false,
        role: 'owner',
        members: [{ id: `m-${Date.now()}`, email: user.email, role: 'owner' }],
      };
      setPods((prev) => [...prev, newPod]);
      setActivePodId(newPod.id);
    },
    [pods.length, user.email],
  );

  const claimDevice = useCallback(
    (claimCode: string): { ok: boolean; message: string } => {
      const normalized = claimCode.trim().toUpperCase();
      if (!/^FC-[A-Z0-9]{4}$/.test(normalized)) {
        return { ok: false, message: 'Format kode klaim harus FC-XXXX (contoh: FC-8492).' };
      }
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
    [activePod.name, activePodId, pushLog],
  );

  const inviteMember = useCallback(
    (email: string, role: PodRole): { ok: boolean; message: string } => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail.includes('@')) {
        return { ok: false, message: 'Masukkan alamat email yang valid.' };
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
    [activePodId],
  );

  const signInDemo = useCallback((email: string, fullName: string) => {
    setUser({
      id: `usr-${Date.now()}`,
      email: email.trim() || 'affan@farmcrew.id',
      fullName: fullName.trim() || 'Operator FarmCrew',
      authenticated: true,
    });
  }, []);

  const signOut = useCallback(() => {
    setUser((prev) => ({ ...prev, authenticated: false }));
  }, []);

  const healthScore = useMemo(
    () => computeHealthScore(telemetry, emergencyLocked, sensorAnomaly),
    [emergencyLocked, sensorAnomaly, telemetry],
  );

  const netpots: NetpotItem[] = useMemo(() => {
    const isOptimal =
      !sensorAnomaly &&
      telemetry.tdsPpm >= 800 &&
      telemetry.tdsPpm <= 1050 &&
      telemetry.temperature <= 28;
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
  }, [sensorAnomaly, telemetry.tdsPpm, telemetry.temperature]);

  const value: FarmCrewContextValue = {
    user,
    pods,
    activePod,
    telemetry,
    autonomyMode,
    scenario,
    emergencyLocked,
    evaporationAlert,
    sensorAnomaly,
    doseDryRunLocked,
    dryRunFailures,
    serverUrl,
    useSimulator,
    cooldownRemaining,
    interlockRemaining,
    healthScore,
    netpots,
    telemetryHistory,
    agentHistory,
    latestAgentRun,
    pendingApprovals,
    logs,
    quickSheetOpen,
    podSheetOpen,
    setQuickSheetOpen,
    setPodSheetOpen,
    setAutonomyMode,
    setServerUrl,
    setUseSimulator,
    switchPod,
    createPod,
    claimDevice,
    inviteMember,
    signInDemo,
    signOut,
    triggerScenario,
    runAgentTick,
    approveCommand,
    rejectCommand,
    triggerManualActuator,
    acknowledgeEvaporationTopUp,
    resetDryRunLock,
    simulateDryRunCheck,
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
