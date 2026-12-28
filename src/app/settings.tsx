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
    desc: 'Sirkulasi & kipas berjalan otomatis; dosing nutrisi ditahan di Pending Approval.',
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
    autonomyMode,
    setAutonomyMode,
    serverUrl,
    setServerUrl,
    useSimulator,
    setUseSimulator,
    scenario,
    triggerScenario,
  } = useFarmCrew();

  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSaveServer = () => {
    setServerUrl(draftUrl.trim() || 'http://192.168.1.100:8000');
    setSavedMsg('Alamat server backend tersimpan.');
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
            Mode otonomi, koneksi FastAPI SSE, dan profil simulator
          </Text>
        </View>

        {/* Autonomy Mode Selector (PRD Tab 3 & FR-05) */}
        <GlassCard variant="strong">
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotOptimal }]} />
            <Text style={styles.cardTitle}>Saklar Mode Otonomi (FR-05)</Text>
          </View>

          <View style={styles.modeList}>
            {MODES.map((m) => {
              const selected = autonomyMode === m.key;
              return (
                <Pressable
                  key={m.key}
                  onPress={() => setAutonomyMode(m.key)}
                  style={[styles.modeOption, selected && styles.modeOptionSelected]}>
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

        {/* Backend Server URL (PRD Tab 3) */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotInfo }]} />
            <Text style={styles.cardTitle}>Server Backend (FastAPI / SSE)</Text>
          </View>

          <Text style={styles.inputLabel}>Alamat IP / URL Server</Text>
          <TextInput
            value={draftUrl}
            onChangeText={setDraftUrl}
            placeholder="http://192.168.1.100:8000"
            placeholderTextColor={FarmColors.inkMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.urlInput}
          />

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Gunakan Simulator Lokal</Text>
              <Text style={styles.switchSub}>
                Uji telemetri & 4 agen tanpa ESP32 fisik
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
            <Text style={styles.saveBtnText}>Simpan Konfigurasi Server</Text>
          </Pressable>
        </GlassCard>

        {/* Scenario Simulator (PRD FR-07) */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.dotWarning }]} />
            <Text style={styles.cardTitle}>Scenario Simulator (FR-07)</Text>
          </View>
          <Text style={styles.simDesc}>
            Injeksi profil kondisi bak secara aman untuk memvalidasi respons agen & Mandor.
          </Text>

          <View style={styles.simRow}>
            {(
              [
                { key: 'normal', label: 'Normal', sub: '920 ppm • 26°C' },
                { key: 'nutrient_low', label: 'Nutrient Low', sub: '450 ppm' },
                { key: 'heatwave', label: 'Heatwave', sub: '33°C' },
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

        {/* Hard Limits & Pinout Reference */}
        <GlassCard>
          <View style={styles.cardHeaderRow}>
            <View style={[styles.dot, { backgroundColor: FarmColors.ink }]} />
            <Text style={styles.cardTitle}>Batas Keras & Hardware (ESP32-S)</Text>
          </View>

          <View style={styles.specRows}>
            <SpecLine label="Bak Tandon & Netpot" value={`${PRD_LIMITS.tankDimensions} (${PRD_LIMITS.netpotCount} Netpot)`} />
            <SpecLine label="Max Dosing / Eksekusi" value={`${PRD_LIMITS.maxDoseSec} detik (GPIO 27)`} />
            <SpecLine label="Cooldown Dosing Wajib" value={`${PRD_LIMITS.cooldownSec} detik`} />
            <SpecLine label="Auto-Interlock Sirkulasi" value={`${PRD_LIMITS.interlockCircSec} detik (GPIO 26)`} />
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
  simRow: {
    flexDirection: 'row',
    gap: 8,
  },
  simBtn: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.50)',
    borderRadius: FarmRadius.md,
    paddingVertical: 10,
    paddingHorizontal: 8,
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
    fontSize: 12,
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
    fontSize: 11.5,
    fontWeight: '600',
    color: FarmColors.ink,
    textAlign: 'right',
    flexShrink: 1,
  },
});
