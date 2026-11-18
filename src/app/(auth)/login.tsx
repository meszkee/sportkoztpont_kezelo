import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function LoginScreen() {
  const { palette } = useAppPalette();
  const { backendMode, syncError, state, login, quickLoginDemo, verifyEmail } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');

  const handleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen bejelentkezés.');
        if (res.data && !res.data.emailVerified) {
          setPendingVerifyEmail(res.data.email);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPending = async () => {
    if (!pendingVerifyEmail) return;
    setSubmitting(true);
    try {
      const res = await verifyEmail(pendingVerifyEmail, verifyCode);
      if (!res.ok) {
        setError(res.error ?? 'Hibás kód.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.container}>
            {/* Brand Hero */}
            <View style={styles.hero}>
              <View style={[styles.logoBox, { backgroundColor: palette.primary }]}>
                <Ionicons name="tennisball-outline" size={28} color={palette.onPrimary} />
              </View>
              <Text style={[styles.appName, { color: palette.text }]}>PályaPont</Text>
              <Text style={[styles.tagline, { color: palette.textSecondary }]}>
                {state.center.name} • Online pályafoglalás sorban állás nélkül
              </Text>
            </View>

            {/* Login Form */}
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>Bejelentkezés</Text>

              <View style={styles.field}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>E-mail-cím</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="nev@pelda.hu"
                  placeholderTextColor={palette.textMuted}
                  style={[
                    styles.input,
                    {
                      color: palette.text,
                      backgroundColor: palette.surfaceSubtle,
                      borderColor: palette.border,
                    },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Jelszó</Text>
                <View
                  style={[
                    styles.passwordWrap,
                    { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="••••••"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.passwordInput, { color: palette.text }]}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    accessibilityLabel={showPassword ? 'Jelszó elrejtése' : 'Jelszó mutatása'}
                    style={styles.eyeBtn}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={palette.textMuted}
                    />
                  </Pressable>
                </View>
              </View>

              {pendingVerifyEmail && (
                <View
                  style={[
                    styles.verifyBox,
                    { backgroundColor: palette.warningSoft, borderColor: palette.closedBorder },
                  ]}>
                  <Text style={[styles.verifyTitle, { color: palette.closedText }]}>
                    E-mail megerősítés szükséges ({pendingVerifyEmail})
                  </Text>
                  <View style={styles.verifyRow}>
                    <TextInput
                      value={verifyCode}
                      onChangeText={setVerifyCode}
                      placeholder="6 jegyű kód"
                      placeholderTextColor={palette.textMuted}
                      keyboardType="number-pad"
                      style={[
                        styles.verifyInput,
                        {
                          color: palette.text,
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    />
                    <Pressable
                      onPress={handleVerifyPending}
                      style={[styles.verifyBtn, { backgroundColor: palette.primary }]}>
                      <Text style={[styles.verifyBtnText, { color: palette.onPrimary }]}>
                        Aktiválás
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}

              {error && (
                <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
                  <Ionicons name="alert-circle" size={18} color={palette.danger} />
                  <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                </View>
              )}

              <Pressable
                onPress={handleLogin}
                disabled={submitting}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  { backgroundColor: palette.primary, opacity: submitting ? 0.6 : pressed ? 0.85 : 1 },
                ]}>
                <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                  {submitting ? 'Belépés...' : 'Belépés a fiókba'}
                </Text>
              </Pressable>

              <View style={styles.registerRow}>
                <Text style={[styles.registerPrompt, { color: palette.textSecondary }]}>
                  Még nincs fiókod?
                </Text>
                <Link href="/(auth)/register" asChild>
                  <Pressable>
                    <Text style={[styles.registerLink, { color: palette.primaryText }]}>
                      Regisztráció (100 induló pont)
                    </Text>
                  </Pressable>
                </Link>
              </View>
            </View>

            {/* Backend Connection Status + Quick Demo */}
            {backendMode === 'supabase' ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={styles.demoHeader}>
                  <Ionicons name="cloud-done-outline" size={18} color={palette.freeText} />
                  <Text style={[styles.demoTitle, { color: palette.text }]}>
                    Supabase adatbázis csatlakoztatva
                  </Text>
                </View>
                <Text style={[styles.demoDesc, { color: palette.textMuted }]}>
                  Élő Supabase Auth & PostgreSQL mód aktív. Regisztrálj egy fiókot, vagy lépj be a Supabase fiókoddal.
                </Text>
                {syncError && (
                  <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
                    <Ionicons name="alert-circle" size={18} color={palette.danger} />
                    <Text style={[styles.errorText, { color: palette.danger }]}>{syncError}</Text>
                  </View>
                )}
              </View>
            ) : (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={styles.demoHeader}>
                  <Ionicons name="flash-outline" size={18} color={palette.primaryText} />
                  <Text style={[styles.demoTitle, { color: palette.text }]}>
                    Gyors demó belépés (Helyi MVP mód)
                  </Text>
                </View>
                <Text style={[styles.demoDesc, { color: palette.textMuted }]}>
                  Próbáld ki a szerepköröket helyi módban, vagy add meg a Supabase kulcsokat a `.env` fájlban az élő adatbázishoz:
                </Text>

                <View style={styles.demoGrid}>
                  {state.users
                    .filter((u) => u.emailVerified)
                    .slice(0, 4)
                    .map((u) => (
                      <Pressable
                        key={u.id}
                        onPress={() => quickLoginDemo(u.id)}
                        style={({ pressed }) => [
                          styles.demoBtn,
                          {
                            backgroundColor: palette.surfaceSubtle,
                            borderColor: palette.border,
                            opacity: pressed ? 0.75 : 1,
                          },
                        ]}>
                        <View style={styles.demoBtnTop}>
                          <Text style={[styles.demoName, { color: palette.text }]} numberOfLines={1}>
                            {u.name}
                          </Text>
                          <View
                            style={[
                              styles.badge,
                              {
                                backgroundColor:
                                  u.role === 'manager'
                                    ? palette.primarySoft
                                    : u.reliabilityPoints < 50
                                      ? palette.warningSoft
                                      : palette.freeBg,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.badgeText,
                                {
                                  color:
                                    u.role === 'manager'
                                      ? palette.primaryText
                                      : u.reliabilityPoints < 50
                                        ? palette.warning
                                        : palette.freeText,
                                },
                              ]}>
                              {ROLE_LABELS[u.role]}
                              {u.role === 'player' ? ` • ${u.reliabilityPoints} pt` : ''}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.demoEmail, { color: palette.textMuted }]}>
                          {u.email}
                        </Text>
                      </Pressable>
                    ))}
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scroll: {
    padding: Space.lg,
    paddingBottom: Space.xxl,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 480,
    gap: Space.lg,
  },
  hero: {
    alignItems: 'center',
    gap: Space.sm,
    paddingTop: Space.md,
  },
  logoBox: {
    width: 56,
    height: 56,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appName: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 14,
    textAlign: 'center',
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Space.lg,
    gap: Space.md,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    height: 46,
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    fontSize: 15,
  },
  passwordWrap: {
    height: 46,
    borderRadius: Radius.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Space.md,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  eyeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyBox: {
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Space.sm,
  },
  verifyTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  verifyRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
  verifyInput: {
    flex: 1,
    height: 42,
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: Space.md,
  },
  verifyBtn: {
    paddingHorizontal: Space.md,
    borderRadius: Radius.sm,
    justifyContent: 'center',
  },
  verifyBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  primaryBtn: {
    height: 48,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  registerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.xs,
    flexWrap: 'wrap',
  },
  registerPrompt: {
    fontSize: 14,
  },
  registerLink: {
    fontSize: 14,
    fontWeight: '700',
  },
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  demoTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  demoDesc: {
    fontSize: 13,
    lineHeight: 18,
  },
  demoGrid: {
    gap: Space.sm,
  },
  demoBtn: {
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 4,
  },
  demoBtnTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  demoName: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  demoEmail: {
    fontSize: 12,
  },
});
