import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FarmFonts } from '@/constants/farmcrew-theme';
import { useFarmCrew } from '@/store/farmcrew-store';

type AuthViewMode = 'login' | 'register' | 'forgot';

const GREENHOUSE_BG = require('../../assets/images/auth-greenhouse-bg.jpg');

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { user, signInWithSupabase, registerWithSupabase, resetPassword, signOut } =
    useFarmCrew();

  const [mode, setMode] = useState<AuthViewMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const hasMinLen = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>_\-+=]/.test(password);

  const switchMode = (next: AuthViewMode) => {
    setMode(next);
    setFeedback(null);
  };

  const handleBack = () => {
    if (mode !== 'login') {
      switchMode('login');
      return;
    }
    router.replace('/settings');
  };

  const handleSubmit = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);

    if (mode === 'forgot') {
      const res = await resetPassword(email);
      setFeedback({ ok: res.ok, text: res.message });
      setBusy(false);
      return;
    }

    if (mode === 'register') {
      const res = await registerWithSupabase(email, password, fullName);
      setFeedback({ ok: res.ok, text: res.message });
      setBusy(false);
      return;
    }

    const res = await signInWithSupabase(email, password);
    setFeedback({ ok: res.ok, text: res.message });
    setBusy(false);
    if (res.ok) {
      router.replace('/');
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* Greenhouse Photo Backdrop with Dark Frosted Scrim */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={GREENHOUSE_BG} contentFit="cover" style={StyleSheet.absoluteFill} />
        <BlurView intensity={16} tint="dark" style={StyleSheet.absoluteFill} />
        <LinearGradient
          colors={['rgba(7, 12, 9, 0.58)', 'rgba(10, 18, 13, 0.42)', 'rgba(6, 10, 8, 0.66)']}
          locations={[0, 0.5, 1]}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <ScrollView
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 14, 24),
            paddingBottom: Math.max(insets.bottom + 28, 36),
          },
        ]}>
        {/* Top Left Circular Back Button (hidden on Welcome Back screen) */}
        <View style={styles.topNav}>
          {user.authenticated || mode !== 'login' ? (
            <Pressable
              onPress={handleBack}
              accessibilityLabel="Kembali"
              style={({ pressed }) => [styles.backCircle, pressed && { opacity: 0.75 }]}>
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>

        {user.authenticated ? (
          <View style={styles.centerBody}>
            <View style={styles.iconCircle}>
              <Ionicons name="checkmark-circle-outline" size={28} color="#FFFFFF" />
            </View>
            <Text style={styles.heroTitle}>{user.fullName}</Text>
            <Text style={styles.heroSubtitle}>{user.email}</Text>

            <View style={styles.spacerLg} />

            <Pressable
              onPress={() => router.replace('/')}
              style={({ pressed }) => [styles.whitePillBtn, pressed && { opacity: 0.9 }]}>
              <Text style={styles.whitePillText}>Masuk ke Kebun</Text>
            </Pressable>

            <Pressable
              onPress={() => void signOut()}
              style={({ pressed }) => [styles.ghostOutlineBtn, pressed && { opacity: 0.75 }]}>
              <Text style={styles.ghostOutlineText}>Keluar Akun</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.centerBody}>
            {/* Center Icon Badge on Register / Forgot Password */}
            {mode !== 'login' ? (
              <View style={styles.iconCircle}>
                <Ionicons
                  name={mode === 'forgot' ? 'lock-closed-outline' : 'person-add-outline'}
                  size={26}
                  color="#FFFFFF"
                />
              </View>
            ) : null}

            <Text style={styles.heroTitle}>
              {mode === 'login'
                ? 'Welcome Back!'
                : mode === 'register'
                  ? 'Buat Akun Baru'
                  : 'Lupa Password?'}
            </Text>
            <Text style={styles.heroSubtitle}>
              {mode === 'login'
                ? 'Masuk untuk memantau dan mengelola kebun pintar Anda.'
                : mode === 'register'
                  ? 'Daftarkan akun untuk mulai mengelola kebun hidroponik Anda.'
                  : 'Masukkan email Anda dan kami akan mengirim tautan reset password.'}
            </Text>

            {/* Glass Pill Inputs */}
            <View style={styles.formStack}>
              {mode === 'register' ? (
                <View style={styles.pillInputWrap}>
                  <Ionicons name="person-outline" size={18} color="rgba(255, 255, 255, 0.65)" />
                  <TextInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Nama lengkap"
                    placeholderTextColor="rgba(255, 255, 255, 0.48)"
                    style={styles.pillInput}
                  />
                </View>
              ) : null}

              <View style={styles.pillInputWrap}>
                <Ionicons name="mail-outline" size={18} color="rgba(255, 255, 255, 0.65)" />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="nama@email.com"
                  placeholderTextColor="rgba(255, 255, 255, 0.48)"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={styles.pillInput}
                />
              </View>

              {mode !== 'forgot' ? (
                <View style={styles.pillInputWrap}>
                  <Ionicons name="lock-closed-outline" size={18} color="rgba(255, 255, 255, 0.65)" />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    placeholderTextColor="rgba(255, 255, 255, 0.48)"
                    secureTextEntry={!showPassword}
                    style={styles.pillInput}
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={10}
                    accessibilityLabel="Tampilkan atau sembunyikan password">
                    <Ionicons
                      name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                      size={18}
                      color="rgba(255, 255, 255, 0.58)"
                    />
                  </Pressable>
                </View>
              ) : null}

              {/* Remember me & Forgot password row (Login mode) */}
              {mode === 'login' ? (
                <View style={styles.helperRow}>
                  <Pressable
                    onPress={() => setRememberMe((prev) => !prev)}
                    style={styles.rememberWrap}>
                    <View style={[styles.checkboxBox, rememberMe && styles.checkboxBoxChecked]}>
                      {rememberMe ? <Ionicons name="checkmark" size={12} color="#0A0F0C" /> : null}
                    </View>
                    <Text style={styles.helperText}>Ingat saya</Text>
                  </Pressable>

                  <Pressable onPress={() => switchMode('forgot')}>
                    <Text style={styles.linkText}>Lupa Password?</Text>
                  </Pressable>
                </View>
              ) : null}

              {/* Password Strength Checklist (Register mode, matching Screen 3) */}
              {mode === 'register' ? (
                <View style={styles.checkList}>
                  <CheckRow met={hasMinLen} label="Minimal 8 karakter" />
                  <CheckRow met={hasUpper} label="Satu huruf kapital (A–Z)" />
                  <CheckRow met={hasNumOrSymbol} label="Satu angka atau simbol" />
                </View>
              ) : null}
            </View>

            {feedback ? (
              <View style={[styles.feedbackPill, !feedback.ok && styles.feedbackPillError]}>
                <Ionicons
                  name={feedback.ok ? 'checkmark-circle-outline' : 'alert-circle-outline'}
                  size={16}
                  color={feedback.ok ? '#B9F694' : '#FCA5A5'}
                />
                <Text style={[styles.feedbackText, !feedback.ok && styles.feedbackTextError]}>
                  {feedback.text}
                </Text>
              </View>
            ) : null}

            {/* Primary White Pill CTA */}
            <Pressable
              disabled={busy}
              onPress={() => void handleSubmit()}
              style={({ pressed }) => [
                styles.whitePillBtn,
                busy && { opacity: 0.65 },
                pressed && { opacity: 0.9 },
              ]}>
              <Text style={styles.whitePillText}>
                {busy
                  ? 'Memproses...'
                  : mode === 'login'
                    ? 'Masuk'
                    : mode === 'register'
                      ? 'Daftar Akun'
                      : 'Kirim Tautan Reset'}
              </Text>
            </Pressable>

            {/* Bottom Mode Switch Footer */}
            <View style={styles.footerRow}>
              <Text style={styles.footerMuted}>
                {mode === 'login'
                  ? 'Belum punya akun?'
                  : mode === 'register'
                    ? 'Sudah punya akun?'
                    : 'Ingat password Anda?'}
              </Text>
              <Pressable
                onPress={() => switchMode(mode === 'login' ? 'register' : 'login')}
                hitSlop={8}>
                <Text style={styles.footerLink}>
                  {mode === 'login' ? 'Daftar' : 'Masuk'}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function CheckRow({ met, label }: { met: boolean; label: string }) {
  return (
    <View style={styles.checkRow}>
      <View style={[styles.checkDot, met && styles.checkDotMet]}>
        <Ionicons
          name="checkmark"
          size={11}
          color={met ? '#09100C' : 'rgba(255, 255, 255, 0.42)'}
        />
      </View>
      <Text style={[styles.checkLabel, met && styles.checkLabelMet]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    height: '100%',
    minHeight: 0,
    backgroundColor: '#0A0D0E',
  },
  scrollView: {
    flex: 1,
    minHeight: 0,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    marginBottom: 24,
  },
  backCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBody: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 24,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },
  heroTitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 28,
    fontWeight: '600',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    fontFamily: FarmFonts.sans,
    fontSize: 13.5,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.84)',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    paddingHorizontal: 14,
  },
  formStack: {
    marginTop: 28,
    gap: 14,
  },
  pillInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 54,
    borderRadius: 999,
    paddingHorizontal: 18,
    backgroundColor: 'rgba(10, 18, 13, 0.44)',
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.34)',
  },
  pillInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '500',
    color: '#FFFFFF',
    height: '100%',
  },
  helperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginTop: 2,
  },
  rememberWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkboxBox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  helperText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.78)',
  },
  linkText: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  checkList: {
    gap: 9,
    paddingHorizontal: 6,
    marginTop: 2,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDotMet: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  checkLabel: {
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.52)',
  },
  checkLabelMet: {
    color: '#FFFFFF',
  },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    backgroundColor: 'rgba(79, 148, 15, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(185, 246, 148, 0.45)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  feedbackPillError: {
    backgroundColor: 'rgba(220, 38, 38, 0.22)',
    borderColor: 'rgba(252, 165, 165, 0.45)',
  },
  feedbackText: {
    flex: 1,
    fontFamily: FarmFonts.sans,
    fontSize: 12.5,
    fontWeight: '500',
    color: '#E7FCE0',
  },
  feedbackTextError: {
    color: '#FECACA',
  },
  whitePillBtn: {
    marginTop: 22,
    height: 54,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whitePillText: {
    fontFamily: FarmFonts.sans,
    fontSize: 15,
    fontWeight: '600',
    color: '#0B120E',
  },
  ghostOutlineBtn: {
    marginTop: 12,
    height: 50,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.26)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostOutlineText: {
    fontFamily: FarmFonts.sans,
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  spacerLg: {
    height: 16,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 26,
  },
  footerMuted: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '400',
    color: 'rgba(255, 255, 255, 0.62)',
  },
  footerLink: {
    fontFamily: FarmFonts.sans,
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
