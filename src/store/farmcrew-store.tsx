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
  triggerManualActuator: (target: 'pump_circ' | 'pump_dose' | 'fan') => { ok: boolean; message: string };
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

        return {
          ...prev,
          tdsPpm: clamp(prev.tdsPpm + driftPpm, 320, 1300),
          temperature: clamp(driftTemp, 19.0, 38.0),
          humidity: clamp(driftHum, 40, 90),
          esp32Status: useSimulator ? 'simulation' : 'online',
          source: useSimulator ? 'sim' : 'hardware',
          updatedAt: formatTime(),
        };
      });
    }, 4500);

    return () => {
      clearInterval(secInterval);
      clearInterval(telemetryInterval);
      timersRef.current.forEach(clearTimeout);
    };
  }, [scenario, useSimulator]);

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

  const runAgentEvaluation = useCallback(
    (snapshot: TelemetryState, mode: AutonomyMode, locked: boolean, currentCooldown: number) => {
      const now = formatTime();
      if (locked) {
        setLatestAgentRun({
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
          setLatestAgentRun({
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
          setLatestAgentRun({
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
          setLatestAgentRun({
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
          setLatestAgentRun({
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
          setLatestAgentRun({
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
      setLatestAgentRun({
        id: `run-${Date.now()}`,
        timestamp: now,
        observerSummary: `Pembacaan normal: ${snapshot.tdsPpm} ppm, ${snapshot.temperature}°C, ${snapshot.humidity}% RH.`,
        agronomistPlan: 'Kondisi bak tandon Pakcoy optimal. Tidak diperlukan intervensi aktuator.',
        proposedTool: 'none',
        proposedDurationSec: 0,
        mandorVerdict: 'noop',
      });
    },
    [executeDoseWithInterlock, pushLog],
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
    (target: 'pump_circ' | 'pump_dose' | 'fan'): { ok: boolean; message: string } => {
      if (emergencyLocked) {
        return { ok: false, message: 'Sistem terkunci EMERGENCY STOP. Pulihkan sistem terlebih dahulu.' };
      }
      if (target === 'pump_dose') {
        if (cooldownRemaining > 0) {
          return { ok: false, message: `Risk Gate Mandor: Cooldown dosing masih ${cooldownRemaining} detik.` };
        }
        executeDoseWithInterlock(2, 'user', 'executed', 'Kontrol manual singkat (Dosing 2 dtk)');
        return { ok: true, message: 'Dosing 2 detik berjalan (auto-sirkulasi 15 detik menyusul).' };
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
