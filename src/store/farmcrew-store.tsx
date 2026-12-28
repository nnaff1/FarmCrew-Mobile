import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { PRD_LIMITS } from '@/constants/farmcrew-theme';

export type Esp32Connection = 'online' | 'offline' | 'simulation';
export type AutonomyMode = 'manual' | 'strict' | 'balanced';
export type SimScenario = 'normal' | 'nutrient_low' | 'heatwave';
export type ActuatorTarget = 'pump_circ' | 'pump_dose' | 'fan' | 'all';
export type CommandStatus = 'executed' | 'approved' | 'rejected' | 'blocked' | 'pending';
export type TriggerSource = 'agent' | 'user' | 'interlock' | 'watchdog';

export interface TelemetryState {
  tdsPpm: number;
  temperature: number;
  humidity: number;
  pumpCircOn: boolean;
  pumpDoseOn: boolean;
  fanOn: boolean;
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
  pumpCircOn: boolean;
  pumpDoseOn: boolean;
  fanOn: boolean;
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
  proposedTool: 'dose_nutrient' | 'circulate_water' | 'set_fan' | 'none';
  proposedDurationSec: number;
  mandorVerdict: 'approved' | 'pending_approval' | 'blocked' | 'noop';
  blockReason?: string;
}

export interface PendingApproval {
  id: string;
  createdAt: string;
  tool: 'dose_nutrient' | 'circulate_water' | 'set_fan';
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
  telemetry: TelemetryState;
  autonomyMode: AutonomyMode;
  scenario: SimScenario;
  emergencyLocked: boolean;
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
  setQuickSheetOpen: (open: boolean) => void;
  setAutonomyMode: (mode: AutonomyMode) => void;
  setServerUrl: (url: string) => void;
  setUseSimulator: (useSim: boolean) => void;
  triggerScenario: (next: SimScenario) => void;
  runAgentTick: () => void;
  approveCommand: (id: string) => void;
  rejectCommand: (id: string) => void;
  triggerManualActuator: (
    target: 'pump_circ' | 'pump_dose' | 'fan',
    durationSec?: number,
  ) => { ok: boolean; message: string };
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

function computeHealthScore(t: TelemetryState, emergencyLocked: boolean): number {
  if (emergencyLocked) return 42;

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

  let humidityScore = 100;
  if (t.humidity < 55) humidityScore -= (55 - t.humidity) * 1.1;
  if (t.humidity > 80) humidityScore -= (t.humidity - 80) * 1.1;

  const weighted = ppmScore * 0.48 + tempScore * 0.34 + humidityScore * 0.18;
  return Math.round(clamp(weighted, 18, 99));
}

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
    note: 'Disetujui operator pada mode Strict',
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
    timestamp: '13:05:18',
    target: 'pump_dose',
    label: 'Pompa Dosing AB Mix',
    durationSec: 6,
    triggeredBy: 'agent',
    status: 'blocked',
    note: 'Ditolak Mandor: durasi 6 dtk melampaui hard limit 5 dtk',
  },
];

const INITIAL_AGENT_RUN: AgentRunRecord = {
  id: 'run-init',
  timestamp: '13:35:00',
  observerSummary: 'TDS terbaca stabil di 920 ppm, suhu kanopi 26.2°C, kelembapan 68% tanpa derau sensor.',
  agronomistPlan: 'Seluruh parameter berada dalam rentang optimal fase vegetatif Pakcoy (800–1.050 ppm & 24–28°C).',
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
    agronomistPlan: 'Dosing AB Mix 2 detik untuk mengembalikan kepekatan ke >900 ppm.',
    proposedTool: 'dose_nutrient',
    proposedDurationSec: 2,
    mandorVerdict: 'approved',
  },
  {
    id: 'run-h3',
    timestamp: '13:20:02',
    observerSummary: 'Suhu kanopi naik 28.4°C.',
    agronomistPlan: 'Nyalakan Cooling Fan 45 detik.',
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
    observerSummary: 'TDS 905 ppm, suhu 26.1°C, kelembapan 67%.',
    agronomistPlan: 'Kondisi optimal.',
    proposedTool: 'none',
    proposedDurationSec: 0,
    mandorVerdict: 'noop',
  },
  {
    id: 'run-h6',
    timestamp: '12:35:00',
    observerSummary: 'TDS 912 ppm, suhu 25.9°C, kelembapan 69%.',
    agronomistPlan: 'Kondisi optimal.',
    proposedTool: 'none',
    proposedDurationSec: 0,
    mandorVerdict: 'noop',
  },
  {
    id: 'run-h7',
    timestamp: '12:20:00',
    observerSummary: 'TDS 918 ppm, suhu 26.0°C, kelembapan 68%.',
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

    // Reflect a brief nutrient dip around slots 12-16 and warm spike around slots 24-27 before stabilizing
    let tdsPpm = 905 + ((i * 7) % 24) - 10;
    let temperature = Number((26.0 + ((i % 5) - 2) * 0.25).toFixed(1));
    let humidity = 67 + (i % 4);
    let pumpCircOn = false;
    let pumpDoseOn = false;
    let fanOn = false;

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

    const mockTelemetry: TelemetryState = {
      tdsPpm,
      temperature,
      humidity,
      pumpCircOn,
      pumpDoseOn,
      fanOn,
      esp32Status: 'simulation',
      source: 'sim',
      updatedAt: `${hh}:${mm}:00`,
    };
    const inTarget =
      tdsPpm >= PRD_LIMITS.targetPpmMin &&
      tdsPpm <= PRD_LIMITS.targetPpmMax &&
      temperature >= PRD_LIMITS.targetTempMin &&
      temperature <= PRD_LIMITS.targetTempMax;

    samples.push({
      id: `hist-${i}`,
      timestamp: `${hh}:${mm}:00`,
      tdsPpm,
      temperature,
      humidity,
      pumpCircOn,
      pumpDoseOn,
      fanOn,
      healthScore: computeHealthScore(mockTelemetry, false),
      inTarget,
    });
  }
  return samples;
}

const INITIAL_TELEMETRY_HISTORY = buildInitialTelemetryHistory();

export function FarmCrewProvider({ children }: { children: React.ReactNode }) {
  const [telemetry, setTelemetry] = useState<TelemetryState>({
    tdsPpm: 920,
    temperature: 26.2,
    humidity: 68,
    pumpCircOn: false,
    pumpDoseOn: false,
    fanOn: false,
    esp32Status: 'simulation',
    source: 'sim',
    updatedAt: '13:35:00',
  });

  const [autonomyMode, setAutonomyModeState] = useState<AutonomyMode>('strict');
  const [scenario, setScenario] = useState<SimScenario>('normal');
  const [emergencyLocked, setEmergencyLocked] = useState(false);
  const [serverUrl, setServerUrl] = useState('http://192.168.1.100:8000');
  const [useSimulator, setUseSimulator] = useState(true);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [interlockRemaining, setInterlockRemaining] = useState(0);
  const [latestAgentRun, setLatestAgentRun] = useState<AgentRunRecord>(INITIAL_AGENT_RUN);
  const [agentHistory, setAgentHistory] = useState<AgentRunRecord[]>(INITIAL_AGENT_HISTORY);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>(INITIAL_TELEMETRY_HISTORY);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [logs, setLogs] = useState<ActuatorLog[]>(INITIAL_LOGS);
  const [quickSheetOpen, setQuickSheetOpen] = useState(false);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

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
    (durationSec: number, triggeredBy: TriggerSource, status: CommandStatus, note: string) => {
      const clampedDuration = clamp(durationSec, 1, PRD_LIMITS.maxDoseSec);
      setTelemetry((prev) => ({ ...prev, pumpDoseOn: true, updatedAt: formatTime() }));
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
        setTelemetry((prev) => ({
          ...prev,
          pumpDoseOn: false,
          pumpCircOn: true,
          tdsPpm: Math.min(1040, prev.tdsPpm + clampedDuration * 55),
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

  // Cooldown & interlock countdown + organic sensor jitter every 1s / 5s
  useEffect(() => {
    const secInterval = setInterval(() => {
      setCooldownRemaining((c) => (c > 0 ? c - 1 : 0));
      setInterlockRemaining((i) => (i > 0 ? i - 1 : 0));
    }, 1000);

    const telemetryInterval = setInterval(() => {
      setTelemetry((prev) => {
        const targetPpm = scenario === 'nutrient_low' ? 450 : 920;
        const targetTemp = scenario === 'heatwave' ? 33.0 : 26.2;
        const targetHum = scenario === 'heatwave' ? 54 : 68;

        const driftPpm = Math.round((targetPpm - prev.tdsPpm) * 0.12 + (Math.random() * 10 - 5));
        const coolingOffset = prev.fanOn ? -0.4 : 0;
        const driftTemp = Number(
          (prev.temperature + (targetTemp - prev.temperature) * 0.14 + coolingOffset + (Math.random() * 0.3 - 0.15)).toFixed(1),
        );
        const driftHum = Math.round(prev.humidity + (targetHum - prev.humidity) * 0.12 + (Math.random() * 2 - 1));

        const nextState: TelemetryState = {
          ...prev,
          tdsPpm: clamp(prev.tdsPpm + driftPpm, 320, 1300),
          temperature: clamp(driftTemp, 19.0, 38.0),
          humidity: clamp(driftHum, 40, 90),
          esp32Status: useSimulator ? 'simulation' : 'online',
          source: useSimulator ? 'sim' : 'hardware',
          updatedAt: formatTime(),
        };

        const sample: TelemetrySample = {
          id: `hist-${Date.now()}`,
          timestamp: nextState.updatedAt,
          tdsPpm: nextState.tdsPpm,
          temperature: nextState.temperature,
          humidity: nextState.humidity,
          pumpCircOn: nextState.pumpCircOn,
          pumpDoseOn: nextState.pumpDoseOn,
          fanOn: nextState.fanOn,
          healthScore: computeHealthScore(nextState, emergencyLocked),
          inTarget:
            nextState.tdsPpm >= PRD_LIMITS.targetPpmMin &&
            nextState.tdsPpm <= PRD_LIMITS.targetPpmMax &&
            nextState.temperature >= PRD_LIMITS.targetTempMin &&
            nextState.temperature <= PRD_LIMITS.targetTempMax,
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
  }, [emergencyLocked, scenario, useSimulator]);

  const setAutonomyMode = useCallback(
    (mode: AutonomyMode) => {
      if (emergencyLocked && mode !== 'manual') {
        setEmergencyLocked(false);
      }
      setAutonomyModeState(mode);
      pushLog({
        target: 'all',
        label: 'Konfigurasi Sistem',
        durationSec: 0,
        triggeredBy: 'user',
        status: 'executed',
        note: `Mode otonomi diubah ke ${mode.toUpperCase()}`,
      });
    },
    [emergencyLocked, pushLog],
  );

  const recordAgentRun = useCallback((run: AgentRunRecord) => {
    setLatestAgentRun(run);
    setAgentHistory((prev) => [run, ...prev].slice(0, 30));
  }, []);

  const runAgentEvaluation = useCallback(
    (snapshot: TelemetryState, mode: AutonomyMode, locked: boolean, currentCooldown: number) => {
      const now = formatTime();
      if (locked) {
        recordAgentRun({
          id: `run-${Date.now()}`,
          timestamp: now,
          observerSummary: `TDS ${snapshot.tdsPpm} ppm, Suhu ${snapshot.temperature}°C, Kelembapan ${snapshot.humidity}%.`,
          agronomistPlan: 'Sistem terkunci pada mode EMERGENCY STOP. Tidak ada aktuasi diizinkan.',
          proposedTool: 'none',
          proposedDurationSec: 0,
          mandorVerdict: 'blocked',
          blockReason: 'Emergency Stop aktif — relai terputus & sistem dikunci di mode Manual.',
        });
        return;
      }

      // Check nutrient low first
      if (snapshot.tdsPpm < PRD_LIMITS.targetPpmMin) {
        const doseSec = snapshot.tdsPpm < 600 ? 3 : 2;
        if (currentCooldown > 0) {
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `Terdeteksi penurunan nutrisi: TDS ${snapshot.tdsPpm} ppm (di bawah ${PRD_LIMITS.targetPpmMin} ppm).`,
            agronomistPlan: `Perlu penambahan larutan pekat AB Mix selama ${doseSec} detik untuk memulihkan kepekatan bak 6.5L.`,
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
            agronomistPlan: `Dosing ${doseSec} detik aman untuk menaikkan kepekatan AB Mix pada volume 6.5L.`,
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

      // Check heatwave next
      if (snapshot.temperature > PRD_LIMITS.targetTempMax) {
        if (mode === 'manual') {
          const approvalId = `apr-${Date.now()}`;
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `Suhu kanopi tinggi (${snapshot.temperature}°C > batas ${PRD_LIMITS.targetTempMax}°C).`,
            agronomistPlan: 'Aktifkan Cooling Fan 50×50 mm selama 30 dtk untuk menurunkan panas sekitar daun Pakcoy.',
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
              reason: `Suhu kanopi ${snapshot.temperature}°C melampaui ambang 28°C.`,
              mandorNote: 'Mode Manual aktif — menunggu konfirmasi operator.',
              tdsAtProposal: snapshot.tdsPpm,
            },
            ...prev.slice(0, 2),
          ]);
        } else {
          recordAgentRun({
            id: `run-${Date.now()}`,
            timestamp: now,
            observerSummary: `Suhu kanopi melonjak ke ${snapshot.temperature}°C (ambang maks ${PRD_LIMITS.targetTempMax}°C).`,
            agronomistPlan: 'Menyalakan Cooling Fan otomatis untuk pendinginan kanopi dan menjaga oksigenasi.',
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
            note: `Pendinginan kanopi otomatis (${mode.toUpperCase()})`,
          });
        }
        return;
      }

      // Optimal state
      recordAgentRun({
        id: `run-${Date.now()}`,
        timestamp: now,
        observerSummary: `Pembacaan normal: ${snapshot.tdsPpm} ppm, ${snapshot.temperature}°C, ${snapshot.humidity}% RH.`,
        agronomistPlan: 'Kondisi bak tandon Pakcoy optimal. Tidak diperlukan intervensi aktuator.',
        proposedTool: 'none',
        proposedDurationSec: 0,
        mandorVerdict: 'noop',
      });
    },
    [executeDoseWithInterlock, pushLog, recordAgentRun],
  );

  const runAgentTick = useCallback(() => {
    runAgentEvaluation(telemetry, autonomyMode, emergencyLocked, cooldownRemaining);
  }, [autonomyMode, cooldownRemaining, emergencyLocked, runAgentEvaluation, telemetry]);

  const triggerScenario = useCallback(
    (next: SimScenario) => {
      setScenario(next);
      setUseSimulator(true);
      const nextTelemetry: TelemetryState =
        next === 'nutrient_low'
          ? { ...telemetry, tdsPpm: 450, temperature: 26.4, humidity: 66, esp32Status: 'simulation', source: 'sim', updatedAt: formatTime() }
          : next === 'heatwave'
            ? { ...telemetry, tdsPpm: 910, temperature: 33.0, humidity: 52, esp32Status: 'simulation', source: 'sim', updatedAt: formatTime() }
            : { ...telemetry, tdsPpm: 920, temperature: 26.2, humidity: 68, fanOn: false, esp32Status: 'simulation', source: 'sim', updatedAt: formatTime() };

      setTelemetry(nextTelemetry);
      runAgentEvaluation(nextTelemetry, autonomyMode, emergencyLocked, cooldownRemaining);
    },
    [autonomyMode, cooldownRemaining, emergencyLocked, runAgentEvaluation, telemetry],
  );

  const approveCommand = useCallback(
    (id: string) => {
      const targetItem = pendingApprovals.find((item) => item.id === id);
      if (!targetItem) return;
      if (emergencyLocked) return;

      if (targetItem.tool === 'dose_nutrient') {
        if (cooldownRemaining > 0) return;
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
      }
      setPendingApprovals((prev) => prev.filter((item) => item.id !== id));
    },
    [cooldownRemaining, emergencyLocked, executeDoseWithInterlock, pendingApprovals, pushLog],
  );

  const rejectCommand = useCallback(
    (id: string) => {
      const targetItem = pendingApprovals.find((item) => item.id === id);
      if (!targetItem) return;
      pushLog({
        target: targetItem.tool === 'dose_nutrient' ? 'pump_dose' : 'fan',
        label: targetItem.tool === 'dose_nutrient' ? 'Pompa Dosing AB Mix' : 'Cooling Fan 50×50mm',
        durationSec: targetItem.durationSec,
        triggeredBy: 'user',
        status: 'rejected',
        note: 'Rekomendasi agen ditolak oleh pengguna',
      });
      setPendingApprovals((prev) => prev.filter((item) => item.id !== id));
    },
    [pendingApprovals, pushLog],
  );

  const triggerManualActuator = useCallback(
    (
      target: 'pump_circ' | 'pump_dose' | 'fan',
      durationSec = 2,
    ): { ok: boolean; message: string } => {
      if (emergencyLocked) {
        return { ok: false, message: 'Sistem terkunci EMERGENCY STOP. Pulihkan sistem terlebih dahulu.' };
      }
      if (target === 'pump_dose') {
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
      setTelemetry((prev) => {
        const nextFan = !prev.fanOn;
        pushLog({
          target: 'fan',
          label: 'Cooling Fan 50×50mm',
          durationSec: nextFan ? 0 : 0,
          triggeredBy: 'user',
          status: 'executed',
          note: nextFan ? 'Cooling Fan dinyalakan manual' : 'Cooling Fan dimatikan manual',
        });
        return { ...prev, fanOn: nextFan, updatedAt: formatTime() };
      });
      return { ok: true, message: 'Status Cooling Fan diperbarui.' };
    },
    [cooldownRemaining, emergencyLocked, executeDoseWithInterlock, pushLog],
  );

  const triggerEmergencyStop = useCallback(() => {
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
      updatedAt: formatTime(),
    }));
    pushLog({
      target: 'all',
      label: 'EMERGENCY STOP',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Seluruh relai diputus paksa & sistem dikunci ke mode MANUAL',
    });
  }, [pushLog]);

  const clearEmergencyLock = useCallback(() => {
    setEmergencyLocked(false);
    pushLog({
      target: 'all',
      label: 'Pemulihan Sistem',
      durationSec: 0,
      triggeredBy: 'user',
      status: 'executed',
      note: 'Kunci Emergency Stop dibuka (tetap di mode Manual)',
    });
  }, [pushLog]);

  const healthScore = useMemo(() => computeHealthScore(telemetry, emergencyLocked), [emergencyLocked, telemetry]);

  const netpots: NetpotItem[] = useMemo(() => {
    const isOptimal = telemetry.tdsPpm >= 800 && telemetry.tdsPpm <= 1050 && telemetry.temperature <= 28;
    const baseScore = isOptimal ? 95 : 74;
    return Array.from({ length: PRD_LIMITS.netpotCount }, (_, idx) => {
      const score = clamp(baseScore + (idx % 2 === 0 ? 2 : -3), 50, 99);
      return {
        id: idx + 1,
        label: `Netpot #${idx + 1}`,
        stage: 'Vegetatif H-14',
        vigorScore: score,
        status: isOptimal ? 'optimal' : 'attention',
      };
    });
  }, [telemetry.tdsPpm, telemetry.temperature]);

  const value: FarmCrewContextValue = {
    telemetry,
    autonomyMode,
    scenario,
    emergencyLocked,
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
    setQuickSheetOpen,
    setAutonomyMode,
    setServerUrl,
    setUseSimulator,
    triggerScenario,
    runAgentTick,
    approveCommand,
    rejectCommand,
    triggerManualActuator,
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
