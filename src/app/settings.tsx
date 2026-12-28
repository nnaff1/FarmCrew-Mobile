import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { isSupabaseConfigured, supabaseHost } from '@/lib/supabase';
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
    cloudSyncState,
    cloudSyncNote,
    activePod,
    telemetry,
    autonomyMode,
    setAutonomyMode,
    updatePodConfig,
    serverUrl,
    setServerUrl,
    setPodSheetOpen,
    signInWithSupabase,
    registerWithSupabase,
    signOut,
    refreshCloudData,
  } = useFarmCrew();

  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState(user.authenticated ? user.email : '');
  const [loginName, setLoginName] = useState(user.authenticated ? user.fullName : '');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authFeedback, setAuthFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleAuthSubmit = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthFeedback(null);
    const res =
      authMode === 'register'
        ? await registerWithSupabase(loginEmail, loginPassword, loginName)
        : await signInWithSupabase(loginEmail, loginPassword);
    setAuthFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setLoginPassword('');
    }
    setAuthBusy(false);
  };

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
        <View style={styles.header}>
          <Text style={styles.screenTitle}>Pengaturan Sistem</Text>
          <Text style={styles.screenSub}>
            Akun JWT, Farm Pods, Mode Otonomi & Cloud API
          </Text>
        </View>

        {/* Multi-User Account & Farm Pod Card (PRD v2.0 Sec 4) */}
        <GlassCard variant="strong">
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotOptimal }]} />
            <Text style={styles.cardTitle}>Akun & Kebun (Multi-Tenant)</Text>
          </View>

          {isSupabaseConfigured ? (
            <View style={styles.syncStatusPill}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      cloudSyncState === 'synced'
                        ? FarmColors.dotOptimal
                        : cloudSyncState === 'needs_schema'
                          ? FarmColors.dotWarning
                          : FarmColors.dotInfo,
                  },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.syncHostText} numberOfLines={1}>
                  Supabase • {supabaseHost}
                </Text>
                {cloudSyncNote ? (
                  <Text style={styles.syncNoteText}>{cloudSyncNote}</Text>
                ) : null}
              </View>
              {user.authenticated ? (
                <Pressable onPress={() => void refreshCloudData()} style={styles.syncRefreshBtn}>
                  <Ionicons name="refresh" size={14} color={FarmColors.emeraldDark} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {user.authenticated ? (
            <View style={styles.accountBox}>
              <View style={styles.accountInfoRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.accountName}>{user.fullName}</Text>
                  <Text style={styles.accountEmail}>{user.email}</Text>
                  <Text style={styles.accountPodMeta}>
                    {activePod.name} • Peran: {activePod.role.toUpperCase()}
                  </Text>
                </View>
                <Pressable onPress={() => void signOut()} style={styles.logoutBtn}>
                  <Text style={styles.logoutText}>Keluar</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => setPodSheetOpen(true)}
                style={styles.managePodsBtn}>
                <Ionicons name="hardware-chip-outline" size={16} color={FarmColors.emeraldDark} />
                <Text style={styles.managePodsText}>
                  Kelola Farm Pods, Anggota & Klaim ESP32
                </Text>
                <Ionicons name="chevron-forward" size={16} color={FarmColors.emeraldDark} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.loginForm}>
              <View style={styles.authTabRow}>
                <Pressable
                  onPress={() => {
                    setAuthMode('login');
                    setAuthFeedback(null);
                  }}
                  style={[styles.authTabBtn, authMode === 'login' && styles.authTabBtnActive]}>
                  <Text
                    style={[
                      styles.authTabText,
                      authMode === 'login' && styles.authTabTextActive,
                    ]}>
                    Masuk (Login)
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setAuthMode('register');
                    setAuthFeedback(null);
                  }}
                  style={[styles.authTabBtn, authMode === 'register' && styles.authTabBtnActive]}>
                  <Text
                    style={[
                      styles.authTabText,
                      authMode === 'register' && styles.authTabTextActive,
                    ]}>
                    Daftar Akun
                  </Text>
                </Pressable>
              </View>

              {authMode === 'register' ? (
                <TextInput
                  value={loginName}
                  onChangeText={setLoginName}
                  placeholder="Nama lengkap"
                  placeholderTextColor={FarmColors.inkMuted}
                  style={styles.urlInput}
                />
              ) : null}
              <TextInput
                value={loginEmail}
                onChangeText={setLoginEmail}
                placeholder="Email akun FarmCrew"
                placeholderTextColor={FarmColors.inkMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={styles.urlInput}
              />
              <TextInput
                value={loginPassword}
                onChangeText={setLoginPassword}
                placeholder="Password (min. 8 karakter)"
                placeholderTextColor={FarmColors.inkMuted}
                secureTextEntry
                style={styles.urlInput}
              />
              {authFeedback ? (
                <Text style={authFeedback.ok ? styles.savedNote : styles.errorNote}>
                  {authFeedback.text}
                </Text>
              ) : null}
              <Pressable
                disabled={authBusy}
                onPress={() => void handleAuthSubmit()}
                style={[styles.saveBtn, authBusy && { opacity: 0.65 }]}>
                <Text style={styles.saveBtnText}>
                  {authBusy
                    ? 'Menghubungkan Supabase...'
                    : authMode === 'register'
                      ? 'Buat Akun Supabase'
                      : 'Masuk dengan Supabase'}
                </Text>
              </Pressable>
            </View>
          )}
        </GlassCard>

        {/* Autonomy Mode Selector (PRD FR-05) */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotOptimal }]} />
            <Text style={styles.cardTitle}>Saklar Mode Otonomi</Text>
          </View>

          <View style={styles.modeList}>
            {MODES.map((m) => {
              const selected = autonomyMode === m.key;
              return (
                <Pressable
                  key={m.key}
                  disabled={activePod.role === 'viewer'}
                  onPress={() => setAutonomyMode(m.key)}
                  style={[
                    styles.modeOption,
                    selected && styles.modeOptionSelected,
                    activePod.role === 'viewer' && { opacity: 0.55 },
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
  header: {
    gap: 2,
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
  accountBox: {
    gap: 10,
  },
  accountInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accountName: {
    fontFamily: FarmFonts.sans,
    fontSize: 15,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  accountEmail: {
    fontFamily: FarmFonts.mono,
    fontSize: 11.5,
    color: FarmColors.inkSecondary,
  },
  accountPodMeta: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
    marginTop: 2,
  },
  logoutBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: FarmColors.glassBorderMuted,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: FarmRadius.pill,
  },
  logoutText: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  managePodsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(206, 246, 166, 0.65)',
    borderWidth: 1,
    borderColor: FarmColors.limeMid,
    borderRadius: FarmRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  managePodsText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  loginForm: {
    gap: 8,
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
  authTabRow: {
    flexDirection: 'row',
    gap: 8,
  },
  authTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: FarmRadius.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.54)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
  },
  authTabBtnActive: {
    backgroundColor: 'rgba(218, 248, 184, 0.82)',
    borderColor: FarmColors.limeMid,
  },
  authTabText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  authTabTextActive: {
    color: FarmColors.emeraldDark,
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
  syncStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.54)',
    borderRadius: FarmRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  syncHostText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  syncNoteText: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    color: FarmColors.inkSecondary,
    marginTop: 2,
    lineHeight: 15,
  },
  syncRefreshBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(218, 248, 184, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
