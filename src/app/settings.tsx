import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { AutonomyMode, FarmPod, useFarmCrew } from '@/store/farmcrew-store';

const MODES: {
  key: AutonomyMode;
  title: string;
  desc: string;
}[] = [
  {
    key: 'manual',
    title: 'Manual',
    desc: 'Agen hanya memberi rekomendasi; seluruh tindakan menunggu persetujuan pengguna.',
  },
  {
    key: 'strict',
    title: 'Strict (Direkomendasikan)',
    desc: 'Sirkulasi, kipas & lampu otomatis; dosing nutrisi ditahan di Pending Approval.',
  },
  {
    key: 'balanced',
    title: 'Balanced',
    desc: 'Seluruh tindakan yang lolos gerbang keamanan Mandor dieksekusi otomatis.',
  },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    user,
    activePod,
    telemetry,
    autonomyMode,
    emergencyLocked,
    setAutonomyMode,
    updatePodConfig,
    serverUrl,
    setServerUrl,
  } = useFarmCrew();

  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSaveServer = () => {
    setServerUrl(draftUrl.trim() || 'https://farmcrew-api.koyeb.app');
    setSavedMsg('Endpoint Cloud FastAPI tersimpan.');
  };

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
        <View style={styles.headerRow}>
          <View style={styles.header}>
            <Text style={styles.screenTitle}>Pengaturan Sistem</Text>
            <Text style={styles.screenSub}>
              Mode Otonomi, Kalibrasi TDS & Cloud API
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/auth')}
            accessibilityLabel="Buka halaman masuk atau daftar akun"
            style={({ pressed }) => [styles.accountIconBtn, pressed && { opacity: 0.78 }]}>
            <Ionicons
              name={user.authenticated ? 'person' : 'person-outline'}
              size={18}
              color={user.authenticated ? FarmColors.emeraldDark : FarmColors.ink}
            />
          </Pressable>
        </View>

        {/* Autonomy Mode Selector (PRD FR-05) */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: emergencyLocked ? FarmColors.dotDanger : FarmColors.dotOptimal }]} />
            <Text style={styles.cardTitle}>Saklar Mode Otonomi</Text>
          </View>

          {emergencyLocked ? (
            <View style={styles.estopLockBanner}>
              <Ionicons name="lock-closed" size={14} color={FarmColors.dotDanger} />
              <Text style={styles.estopLockText}>
                Terkunci EMERGENCY STOP — pulihkan sistem terlebih dahulu sebelum mengubah mode.
              </Text>
            </View>
          ) : null}

          <View style={styles.modeList}>
            {MODES.map((m) => {
              const selected = autonomyMode === m.key;
              const disabled = activePod.role === 'viewer' || emergencyLocked;
              return (
                <Pressable
                  key={m.key}
                  disabled={disabled}
                  onPress={() => setAutonomyMode(m.key)}
                  style={[
                    styles.modeOption,
                    selected && styles.modeOptionSelected,
                    disabled && { opacity: 0.55 },
                  ]}>
                  <View style={styles.modeTitleRow}>
                    <Text style={[styles.modeTitle, selected && styles.modeTitleSelected]}>
                      {m.title}
                    </Text>
                    <Ionicons
                      name={selected ? 'radio-button-on' : 'radio-button-off'}
                      size={18}
                      color={selected ? FarmColors.emeraldDeep : FarmColors.inkMuted}
                    />
                  </View>
                  <Text style={styles.modeDesc}>{m.desc}</Text>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>

        {/* Kalibrasi Probe TDS & Target Agronomi per Pod (PRD v2.0 Sec 4.2) */}
        <AgronomyConfigCard
          key={activePod.id}
          activePod={activePod}
          liveTdsPpm={telemetry.tdsPpm}
          onSave={updatePodConfig}
        />

        {/* Cloud FastAPI Server URL */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotInfo }]} />
            <Text style={styles.cardTitle}>Cloud Backend (Koyeb / Render + SSE)</Text>
          </View>

          <Text style={styles.inputLabel}>URL API Cloud HTTPS</Text>
          <TextInput
            value={draftUrl}
            onChangeText={setDraftUrl}
            placeholder="https://farmcrew-api.koyeb.app"
            placeholderTextColor={FarmColors.inkMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.urlInput}
          />

          {savedMsg ? <Text style={styles.savedNote}>{savedMsg}</Text> : null}

          <Pressable
            onPress={handleSaveServer}
            style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.88 }]}>
            <Text style={styles.saveBtnText}>Simpan Konfigurasi Cloud</Text>
          </Pressable>
        </GlassCard>

        {/* Hard Limits & Dual-Power Hardware Reference */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.ink }]} />
            <Text style={styles.cardTitle}>Hardware v2.0 & Batas Keras Mandor</Text>
          </View>

          <View style={styles.specRows}>
            <SpecLine label="Wadah & Kapasitas" value={`${PRD_LIMITS.tankDimensions} (${PRD_LIMITS.netpotCount} Lubang)`} />
            <SpecLine label="Dual-Power & Grow Light" value="5V 2A + Charger 5V (GPIO 12)" />
            <SpecLine label="Target VPD Pakcoy" value={`${PRD_LIMITS.vpdMinKpa}–${PRD_LIMITS.vpdMaxKpa} kPa (DHT22)`} />
            <SpecLine label="Max Dosing / Eksekusi" value={`${PRD_LIMITS.maxDoseSec} detik (GPIO 27)`} />
            <SpecLine label="Cooldown & Interlock" value={`${PRD_LIMITS.cooldownSec}d jeda • ${PRD_LIMITS.interlockCircSec}d sirkulasi`} />
            <SpecLine label="Anti Dry-Run Lock" value={`2× gagal +${PRD_LIMITS.dryRunMinGainPpm} ppm`} />
            <SpecLine label="Hardware Watchdog" value={`Putus > ${PRD_LIMITS.watchdogSec} detik (Normally Open)`} />
          </View>
        </GlassCard>
      </ScrollView>
    </View>
  );
}

function AgronomyConfigCard({
  activePod,
  liveTdsPpm,
  onSave,
}: {
  activePod: FarmPod;
  liveTdsPpm: number;
  onSave: (config: {
    ppmMin: number;
    ppmMax: number;
    tempMax: number;
    tdsCalFactor: number;
  }) => { ok: boolean; message: string };
}) {
  const [draftPpmMin, setDraftPpmMin] = useState(String(activePod.ppmMin));
  const [draftPpmMax, setDraftPpmMax] = useState(String(activePod.ppmMax));
  const [draftTempMax, setDraftTempMax] = useState(String(activePod.tempMax));
  const [draftCalFactor, setDraftCalFactor] = useState(activePod.tdsCalFactor.toFixed(2));
  const [configFeedback, setConfigFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const isViewer = activePod.role === 'viewer';

  const adjustCalFactor = (delta: number) => {
    const parsed = Number.parseFloat(draftCalFactor) || 1.0;
    const next = Math.max(0.75, Math.min(1.25, Number((parsed + delta).toFixed(2))));
    setDraftCalFactor(next.toFixed(2));
  };

  const handleSaveAgronomy = () => {
    const ppmMin = Number.parseInt(draftPpmMin, 10);
    const ppmMax = Number.parseInt(draftPpmMax, 10);
    const tempMax = Number.parseFloat(draftTempMax);
    const tdsCalFactor = Number.parseFloat(draftCalFactor);
    if ([ppmMin, ppmMax, tempMax, tdsCalFactor].some((v) => Number.isNaN(v))) {
      setConfigFeedback({ ok: false, text: 'Isi semua angka target & kalibrasi dengan benar.' });
      return;
    }
    const res = onSave({ ppmMin, ppmMax, tempMax, tdsCalFactor });
    setConfigFeedback({ ok: res.ok, text: res.message });
  };

  const handleResetDefaults = () => {
    setDraftPpmMin(String(PRD_LIMITS.targetPpmMin));
    setDraftPpmMax(String(PRD_LIMITS.targetPpmMax));
    setDraftTempMax(String(PRD_LIMITS.targetTempMax));
    setDraftCalFactor('1.00');
    const res = onSave({
      ppmMin: PRD_LIMITS.targetPpmMin,
      ppmMax: PRD_LIMITS.targetPpmMax,
      tempMax: PRD_LIMITS.targetTempMax,
      tdsCalFactor: 1.0,
    });
    setConfigFeedback({
      ok: res.ok,
      text: 'Dikembalikan ke standar Pakcoy (800–1050 ppm, ≤28°C, 1.00×).',
    });
  };

  return (
    <GlassCard>
      <View style={styles.cardHeaderRow}>
        <View style={[styles.dot, { backgroundColor: FarmColors.dotWarning }]} />
        <Text style={styles.cardTitle}>Kalibrasi TDS & Target Agronomi</Text>
      </View>

      <Text style={styles.calLiveLine}>
        {activePod.name} • TDS terbaca saat ini:{' '}
        <Text style={styles.calLiveHighlight}>{liveTdsPpm} ppm</Text> (Faktor{' '}
        {activePod.tdsCalFactor.toFixed(2)}×)
      </Text>

      <Text style={styles.inputLabel}>Faktor Kalibrasi Probe TDS V1.0 (0.75–1.25)</Text>
      <View style={styles.calStepperRow}>
        <Pressable
          disabled={isViewer}
          onPress={() => adjustCalFactor(-0.05)}
          style={[styles.stepBtn, isViewer && { opacity: 0.5 }]}>
          <Text style={styles.stepBtnText}>-0.05</Text>
        </Pressable>
        <TextInput
          editable={!isViewer}
          value={draftCalFactor}
          onChangeText={setDraftCalFactor}
          keyboardType="decimal-pad"
          style={[styles.urlInput, styles.calInput]}
        />
        <Pressable
          disabled={isViewer}
          onPress={() => adjustCalFactor(0.05)}
          style={[styles.stepBtn, isViewer && { opacity: 0.5 }]}>
          <Text style={styles.stepBtnText}>+0.05</Text>
        </Pressable>
        <Pressable
          disabled={isViewer}
          onPress={() => setDraftCalFactor('1.00')}
          style={[styles.stepBtn, isViewer && { opacity: 0.5 }]}>
          <Text style={styles.stepBtnText}>1.00×</Text>
        </Pressable>
      </View>

      <View style={styles.targetGridRow}>
        <View style={styles.targetField}>
          <Text style={styles.inputLabel}>PPM Min</Text>
          <TextInput
            editable={!isViewer}
            value={draftPpmMin}
            onChangeText={setDraftPpmMin}
            keyboardType="number-pad"
            style={styles.urlInput}
          />
        </View>
        <View style={styles.targetField}>
          <Text style={styles.inputLabel}>PPM Max</Text>
          <TextInput
            editable={!isViewer}
            value={draftPpmMax}
            onChangeText={setDraftPpmMax}
            keyboardType="number-pad"
            style={styles.urlInput}
          />
        </View>
        <View style={styles.targetField}>
          <Text style={styles.inputLabel}>Suhu Max (°C)</Text>
          <TextInput
            editable={!isViewer}
            value={draftTempMax}
            onChangeText={setDraftTempMax}
            keyboardType="decimal-pad"
            style={styles.urlInput}
          />
        </View>
      </View>

      {configFeedback ? (
        <Text style={configFeedback.ok ? styles.savedNote : styles.errorNote}>
          {configFeedback.text}
        </Text>
      ) : null}

      <View style={styles.agronomyActionRow}>
        <Pressable
          disabled={isViewer}
          onPress={handleResetDefaults}
          style={[styles.resetOutlineBtn, isViewer && { opacity: 0.5 }]}>
          <Text style={styles.resetOutlineText}>Reset Pakcoy</Text>
        </Pressable>
        <Pressable
          disabled={isViewer}
          onPress={handleSaveAgronomy}
          style={[styles.saveBtn, styles.saveFlexBtn, isViewer && { opacity: 0.5 }]}>
          <Text style={styles.saveBtnText}>Simpan Target</Text>
        </Pressable>
      </View>
    </GlassCard>
  );
}

function SpecLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.specRow}>
      <Text style={styles.specLabel}>{label}</Text>
      <Text style={styles.specValue}>{value}</Text>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  header: {
    flex: 1,
    gap: 2,
  },
  accountIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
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
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  dot: {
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
  modeList: {
    gap: 8,
  },
  modeOption: {
    backgroundColor: 'rgba(255, 255, 255, 0.50)',
    borderRadius: FarmRadius.md,
    padding: 12,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    gap: 3,
  },
  modeOptionSelected: {
    backgroundColor: 'rgba(218, 248, 184, 0.76)',
    borderColor: FarmColors.limeMid,
  },
  modeTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modeTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  modeTitleSelected: {
    color: FarmColors.emeraldDark,
  },
  modeDesc: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    color: FarmColors.inkSecondary,
    lineHeight: 17,
  },
  inputLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    marginBottom: 6,
  },
  urlInput: {
    fontFamily: FarmFonts.mono,
    minWidth: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.68)',
    borderRadius: FarmRadius.sm,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  savedNote: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
    marginTop: 10,
  },
  saveBtn: {
    marginTop: 12,
    backgroundColor: FarmColors.ink,
    borderRadius: FarmRadius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    fontFamily: FarmFonts.sans,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  specRows: {
    gap: 8,
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  specLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    color: FarmColors.inkSecondary,
  },
  specValue: {
    fontFamily: FarmFonts.mono,
    fontSize: 11,
    fontWeight: '600',
    color: FarmColors.ink,
    textAlign: 'right',
    flexShrink: 1,
  },
  errorNote: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.dotDanger,
    marginTop: 8,
  },
  calLiveLine: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    color: FarmColors.inkSecondary,
    marginBottom: 10,
  },
  calLiveHighlight: {
    fontFamily: FarmFonts.mono,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  calStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  calInput: {
    flex: 1,
    minWidth: 0,
    textAlign: 'center',
  },
  stepBtn: {
    paddingHorizontal: 9,
    paddingVertical: 10,
    borderRadius: FarmRadius.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    flexShrink: 0,
  },
  stepBtnText: {
    fontFamily: FarmFonts.mono,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  targetGridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  targetField: {
    flex: 1,
    minWidth: 0,
  },
  agronomyActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  resetOutlineBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: FarmRadius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetOutlineText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  saveFlexBtn: {
    flex: 1,
    marginTop: 0,
  },
  estopLockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(254, 226, 226, 0.78)',
    borderWidth: 1,
    borderColor: FarmColors.dangerBorder,
    borderRadius: FarmRadius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  estopLockText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.dotDanger,
    lineHeight: 16,
  },
});
