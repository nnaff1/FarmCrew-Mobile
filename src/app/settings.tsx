import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AtmosphericBackdrop } from '@/components/farmcrew/atmospheric-backdrop';
import { GlassCard } from '@/components/farmcrew/glass-card';
import { FarmColors, FarmFonts, FarmRadius, PRD_LIMITS } from '@/constants/farmcrew-theme';
import { AutonomyMode, SimScenario, useFarmCrew } from '@/store/farmcrew-store';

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
    autonomyMode,
    setAutonomyMode,
    serverUrl,
    setServerUrl,
    useSimulator,
    setUseSimulator,
    scenario,
    triggerScenario,
    setPodSheetOpen,
    signInDemo,
    signOut,
  } = useFarmCrew();

  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [loginEmail, setLoginEmail] = useState(user.email);
  const [loginName, setLoginName] = useState(user.fullName);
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
        <View style={styles.header}>
          <Text style={styles.screenTitle}>Pengaturan Sistem</Text>
          <Text style={styles.screenSub}>
            Akun JWT, Farm Pods, Cloud FastAPI, & Simulator v2.0
          </Text>
        </View>

        {/* Multi-User Account & Farm Pod Card (PRD v2.0 Sec 4) */}
        <GlassCard variant="strong">
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotOptimal }]} />
            <Text style={styles.cardTitle}>Akun & Kebun (Multi-Tenant)</Text>
          </View>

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
                <Pressable onPress={signOut} style={styles.logoutBtn}>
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
              <TextInput
                value={loginName}
                onChangeText={setLoginName}
                placeholder="Nama lengkap"
                placeholderTextColor={FarmColors.inkMuted}
                style={styles.urlInput}
              />
              <TextInput
                value={loginEmail}
                onChangeText={setLoginEmail}
                placeholder="Email"
                placeholderTextColor={FarmColors.inkMuted}
                autoCapitalize="none"
                style={styles.urlInput}
              />
              <Pressable
                onPress={() => signInDemo(loginEmail, loginName)}
                style={styles.saveBtn}>
                <Text style={styles.saveBtnText}>Masuk (JWT Demo Session)</Text>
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

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Gunakan Simulator Lokal</Text>
              <Text style={styles.switchSub}>
                Uji telemetri, VPD & 4 agen tanpa ESP32 fisik
              </Text>
            </View>
            <Switch
              value={useSimulator}
              onValueChange={setUseSimulator}
              trackColor={{ false: '#D1D9D0', true: '#9FE24A' }}
              thumbColor={useSimulator ? FarmColors.emeraldDark : '#FFFFFF'}
            />
          </View>

          {savedMsg ? <Text style={styles.savedNote}>{savedMsg}</Text> : null}

          <Pressable
            onPress={handleSaveServer}
            style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.88 }]}>
            <Text style={styles.saveBtnText}>Simpan Konfigurasi Cloud</Text>
          </Pressable>
        </GlassCard>

        {/* Scenario Simulator (PRD v2.0 Sec 8.1) */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotWarning }]} />
            <Text style={styles.cardTitle}>Scenario Simulator (PRD v2.0)</Text>
          </View>
          <Text style={styles.simDesc}>
            Injeksi profil kondisi bak secara aman untuk memvalidasi respons 4 Agen AI & Mandor.
          </Text>

          <View style={styles.simGrid}>
            {(
              [
                { key: 'normal', label: 'Normal', sub: '920 ppm • 26°C' },
                { key: 'nutrient_low', label: 'Nutrient Low', sub: '450 ppm' },
                { key: 'heatwave', label: 'Heatwave', sub: '33°C' },
                { key: 'evaporation', label: 'Penguapan', sub: '1110 ppm' },
                { key: 'sensor_anomaly', label: 'Anomali', sub: 'TDS 0' },
              ] as { key: SimScenario; label: string; sub: string }[]
            ).map((s) => {
              const active = scenario === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => triggerScenario(s.key)}
                  style={[styles.simBtn, active && styles.simBtnActive]}>
                  <Text style={[styles.simTitle, active && styles.simTitleActive]}>
                    {s.label}
                  </Text>
                  <Text style={styles.simSub}>{s.sub}</Text>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>

        {/* Hard Limits & Dual-Power Hardware Reference */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.ink }]} />
            <Text style={styles.cardTitle}>Hardware v2.0 & Batas Keras Mandor</Text>
          </View>

          <View style={styles.specRows}>
            <SpecLine label="Wadah & Kapasitas" value={`${PRD_LIMITS.tankDimensions} (${PRD_LIMITS.netpotCount} Lubang)`} />
            <SpecLine label="Dual-Power & Grow Light" value="5V 2A + Charger 5V CH4 (GPIO 12)" />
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 10,
  },
  switchTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  switchSub: {
    fontFamily: FarmFonts.sans,
    fontSize: 11,
    color: FarmColors.inkSecondary,
    marginTop: 1,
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
  simDesc: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    color: FarmColors.inkSecondary,
    marginBottom: 10,
    lineHeight: 17,
  },
  simGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  simBtn: {
    width: '31%',
    backgroundColor: 'rgba(255, 255, 255, 0.50)',
    borderRadius: FarmRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  simBtnActive: {
    backgroundColor: 'rgba(218, 248, 184, 0.78)',
    borderColor: FarmColors.limeMid,
  },
  simTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  simTitleActive: {
    color: FarmColors.emeraldDark,
  },
  simSub: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    color: FarmColors.inkSecondary,
    marginTop: 2,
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
});
