import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { LiquidGlassSurface } from '@/components/farmcrew/liquid-glass-surface';
import { FarmColors, FarmFonts, FarmRadius } from '@/constants/farmcrew-theme';
import { PodRole, useFarmCrew } from '@/store/farmcrew-store';

export function PodPairingSheet() {
  const {
    podSheetOpen,
    setPodSheetOpen,
    pods,
    activePod,
    switchPod,
    createPod,
    claimDevice,
    inviteMember,
  } = useFarmCrew();

  const [claimInput, setClaimInput] = useState('FC-8492');
  const [showNewPod, setShowNewPod] = useState(false);
  const [newPodName, setNewPodName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<PodRole>('operator');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleClaim = async () => {
    if (busy) return;
    setBusy(true);
    const res = await claimDevice(claimInput);
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(false);
  };

  const handleCreatePod = async () => {
    if (busy) return;
    setBusy(true);
    const res = await createPod(newPodName);
    if (res.ok) {
      setNewPodName('');
      setShowNewPod(false);
    }
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(false);
  };

  const handleInvite = async () => {
    if (busy) return;
    setBusy(true);
    const res = await inviteMember(inviteEmail, inviteRole);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setInviteEmail('');
    setBusy(false);
  };

  return (
    <Modal
      visible={podSheetOpen}
      animationType="slide"
      transparent
      onRequestClose={() => setPodSheetOpen(false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setPodSheetOpen(false)} />
        <View style={[styles.sheetOuter, SheetShadow]}>
          <LiquidGlassSurface
            intensity={88}
            glassStyle="regular"
            tintColor="rgba(255, 255, 255, 0.22)"
            sheenColors={[
              'rgba(255, 255, 255, 0.62)',
              'rgba(255, 255, 255, 0.16)',
              'rgba(255, 255, 255, 0.06)',
              'rgba(255, 255, 255, 0.34)',
            ]}
            androidFallbackColor="rgba(244, 249, 241, 0.92)"
            style={styles.sheetGlass}>
            <ScrollView
              style={styles.sheetScroll}
              bounces={false}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetInner}>
              <View style={styles.handle} />

              <View style={styles.headerRow}>
                <View>
                  <Text style={styles.title}>Farm Pods & Pairing Alat</Text>
                  <Text style={styles.subtitle}>Multi-kebun & klaim ESP32 via kode 6-digit</Text>
                </View>
                <Pressable onPress={() => setPodSheetOpen(false)} style={styles.closeBtn}>
                  <Ionicons name="close" size={20} color={FarmColors.ink} />
                </Pressable>
              </View>

              {feedback ? (
                <View style={[styles.feedbackPill, !feedback.ok && styles.feedbackWarn]}>
                  <Ionicons
                    name={feedback.ok ? 'checkmark-circle' : 'alert-circle'}
                    size={16}
                    color={feedback.ok ? FarmColors.emeraldDark : FarmColors.dotWarning}
                  />
                  <Text style={[styles.feedbackText, !feedback.ok && styles.feedbackTextWarn]}>
                    {feedback.text}
                  </Text>
                </View>
              ) : null}

              {/* Farm Pod Switcher */}
              <Text style={styles.sectionLabel}>Pilih Farm Pod Aktif</Text>
              <View style={styles.podList}>
                {pods.map((pod) => {
                  const selected = pod.id === activePod.id;
                  return (
                    <Pressable
                      key={pod.id}
                      onPress={() => switchPod(pod.id)}
                      style={[styles.podItem, selected && styles.podItemSelected]}>
                      <View style={styles.podMain}>
                        <Text style={styles.podName}>{pod.name}</Text>
                        <Text style={styles.podMeta}>
                          {pod.paired ? `Tertaut: ${pod.claimCode} (${pod.deviceUid})` : 'Belum ada alat tertaut'}
                        </Text>
                      </View>
                      <View style={styles.roleBadge}>
                        <Text style={styles.roleText}>{pod.role.toUpperCase()}</Text>
                      </View>
                    </Pressable>
                  );
                })}

                <Pressable
                  onPress={() => setShowNewPod((prev) => !prev)}
                  style={({ pressed }) => [styles.addOtherRow, pressed && { opacity: 0.78 }]}>
                  <View style={styles.addOtherCircle}>
                    <Ionicons
                      name={showNewPod ? 'close' : 'add'}
                      size={18}
                      color={FarmColors.emeraldDark}
                    />
                  </View>
                  <Text style={styles.addOtherText}>Tambahkan Farm Pod lainnya</Text>
                </Pressable>

                {showNewPod ? (
                  <View style={styles.inlineRow}>
                    <TextInput
                      value={newPodName}
                      onChangeText={setNewPodName}
                      placeholder="Nama kebun baru (mis. Pakcoy Balkon)"
                      placeholderTextColor={FarmColors.inkMuted}
                      style={[styles.input, { flex: 1, minWidth: 0 }]}
                    />
                    <Pressable
                      disabled={busy}
                      onPress={() => void handleCreatePod()}
                      style={styles.secondaryBtn}>
                      <Text style={styles.secondaryBtnText}>Buat</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {/* + Hubungkan Alat (Zero-Friction Pairing) */}
              <Text style={styles.sectionLabel}>+ Hubungkan Alat (Kode Klaim Box X6)</Text>
              <View style={styles.inlineRow}>
                <TextInput
                  editable={activePod.role !== 'viewer'}
                  value={claimInput}
                  onChangeText={setClaimInput}
                  placeholder="FC-8492"
                  placeholderTextColor={FarmColors.inkMuted}
                  autoCapitalize="characters"
                  style={[styles.input, { flex: 1, minWidth: 0 }, activePod.role === 'viewer' && { opacity: 0.55 }]}
                />
                <Pressable
                  disabled={busy || activePod.role === 'viewer'}
                  onPress={() => void handleClaim()}
                  style={[styles.actionBtn, (busy || activePod.role === 'viewer') && { opacity: 0.5 }]}>
                  <Text style={styles.actionBtnText}>
                    {activePod.role === 'viewer' ? 'Read-Only' : 'Klaim Alat'}
                  </Text>
                </Pressable>
              </View>

              {/* Pod Members & Invite */}
              <Text style={styles.sectionLabel}>
                Anggota {activePod.name} ({activePod.members.length})
              </Text>
              <View style={styles.memberList}>
                {activePod.members.map((m) => (
                  <View key={m.id} style={styles.memberRow}>
                    <Text style={styles.memberEmail}>{m.email}</Text>
                    <Text style={styles.memberRole}>{m.role.toUpperCase()}</Text>
                  </View>
                ))}
              </View>

              {activePod.role === 'owner' ? (
                <View style={styles.inviteBlock}>
                  <View style={styles.inlineRow}>
                    <TextInput
                      value={inviteEmail}
                      onChangeText={setInviteEmail}
                      placeholder="Email kolaborator..."
                      placeholderTextColor={FarmColors.inkMuted}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      style={[styles.input, { flex: 1, minWidth: 0 }]}
                    />
                    <Pressable
                      onPress={() => setInviteRole(inviteRole === 'operator' ? 'viewer' : 'operator')}
                      style={styles.roleToggle}>
                      <Text style={styles.roleToggleText}>{inviteRole.toUpperCase()}</Text>
                    </Pressable>
                    <Pressable disabled={busy} onPress={() => void handleInvite()} style={styles.secondaryBtn}>
                      <Text style={styles.secondaryBtnText}>Undang</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </ScrollView>
          </LiquidGlassSurface>
        </View>
      </View>
    </Modal>
  );
}

const SheetShadow = Platform.select({
  ios: {
    shadowColor: '#0A1C0F',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
  },
  android: { elevation: 12 },
  default: {
    boxShadow: '0px -12px 38px rgba(10, 28, 15, 0.16)',
  },
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    minHeight: 0,
    backgroundColor: 'rgba(10, 24, 14, 0.22)',
    justifyContent: 'flex-end',
  },
  sheetOuter: {
    maxHeight: '88%',
    flexShrink: 1,
    minHeight: 0,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    overflow: 'hidden',
    borderWidth: 1.4,
    borderColor: 'rgba(255, 255, 255, 0.90)',
  },
  sheetGlass: {
    flexShrink: 1,
    minHeight: 0,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
  },
  sheetScroll: {
    flexShrink: 1,
    minHeight: 0,
  },
  sheetInner: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 11,
  },
  handle: {
    width: 46,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: 'rgba(15, 28, 19, 0.24)',
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontFamily: FarmFonts.sans,
    fontSize: 19,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  subtitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '500',
    color: FarmColors.inkSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.46)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.88)',
  },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(218, 248, 188, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: FarmRadius.sm,
  },
  feedbackWarn: {
    backgroundColor: 'rgba(255, 237, 213, 0.85)',
    borderColor: 'rgba(234, 88, 12, 0.35)',
  },
  feedbackText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  feedbackTextWarn: {
    color: '#9A3412',
  },
  sectionLabel: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 4,
  },
  addOtherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: FarmRadius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.36)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.80)',
  },
  addOtherCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(206, 246, 166, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addOtherText: {
    fontFamily: FarmFonts.sans,
    fontSize: 13.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  podList: {
    gap: 8,
  },
  podItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.44)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: FarmRadius.md,
    padding: 12,
    gap: 8,
  },
  podItemSelected: {
    backgroundColor: 'rgba(206, 246, 166, 0.68)',
    borderColor: FarmColors.limeMid,
  },
  podMain: {
    flex: 1,
    gap: 2,
  },
  podName: {
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  podMeta: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    color: FarmColors.inkSecondary,
  },
  roleBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: FarmRadius.pill,
  },
  roleText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.emeraldDark,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    fontFamily: FarmFonts.mono,
    backgroundColor: 'rgba(255, 255, 255, 0.64)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    borderRadius: FarmRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12,
    fontWeight: '600',
    color: FarmColors.ink,
  },
  actionBtn: {
    backgroundColor: FarmColors.emeraldDeep,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: FarmRadius.sm,
  },
  actionBtnText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  secondaryBtn: {
    backgroundColor: FarmColors.ink,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: FarmRadius.sm,
  },
  secondaryBtnText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  memberList: {
    gap: 6,
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: FarmRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.80)',
  },
  memberEmail: {
    fontFamily: FarmFonts.sans,
    fontSize: 12,
    fontWeight: '500',
    color: FarmColors.ink,
  },
  memberRole: {
    fontFamily: FarmFonts.mono,
    fontSize: 10,
    fontWeight: '600',
    color: FarmColors.inkSecondary,
  },
  inviteBlock: {
    marginTop: 2,
  },
  roleToggle: {
    backgroundColor: 'rgba(255, 255, 255, 0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.90)',
    paddingHorizontal: 9,
    paddingVertical: 10,
    borderRadius: FarmRadius.sm,
  },
  roleToggleText: {
    fontFamily: FarmFonts.mono,
    fontSize: 10.5,
    fontWeight: '600',
    color: FarmColors.ink,
  },
});
