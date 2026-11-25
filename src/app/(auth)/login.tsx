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

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { getCardShadow, IOSType, Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function LoginScreen() {
  const { palette, isDark } = useAppPalette();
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
    setError(null);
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
              <View
                style={[
                  styles.logoBox,
                  { backgroundColor: palette.primary },
                  getCardShadow(isDark),
                ]}>
                <Ionicons name="tennisball" size={32} color={palette.onPrimary} />
              </View>
              <Text style={[IOSType.largeTitle, { color: palette.text }]}>PályaPont</Text>
              <Text style={[styles.tagline, { color: palette.textMuted }]}>
                {state.center.name} • Online pályafoglalás
              </Text>
            </View>

            {/* Inset Grouped Login Form */}
            <View style={styles.sectionBlock}>
              <IOSSectionHeader title="Bejelentkezés" />
              <IOSGroupedCard>
                <View style={styles.inputRow}>
                  <Text style={[styles.rowLabel, { color: palette.text }]}>E-mail</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    placeholder="nev@pelda.hu"
                    placeholderTextColor={palette.textMuted}
                    accessibilityLabel="E-mail-cím"
                    style={[styles.rowInput, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.inputRow}>
                  <Text style={[styles.rowLabel, { color: palette.text }]}>Jelszó</Text>
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoComplete="password"
                    placeholder="Kötelező"
                    placeholderTextColor={palette.textMuted}
                    accessibilityLabel="Jelszó"
                    style={[styles.rowInput, { color: palette.text }]}
                  />
                  <Pressable
                    onPress={() => setShowPassword((v) => !v)}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Jelszó elrejtése' : 'Jelszó mutatása'}
                    hitSlop={6}
                    style={styles.eyeBtn}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={palette.textMuted}
                    />
                  </Pressable>
                </View>
              </IOSGroupedCard>

              {pendingVerifyEmail ? (
                <IOSGroupedCard style={styles.verifyCard}>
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
                        IOSType.tabular,
                        {
                          color: palette.text,
                          backgroundColor: palette.surfaceSubtle,
                        },
                      ]}
                    />
                    <IOSButton
                      label="Aktiválás"
                      compact
                      loading={submitting}
                      onPress={handleVerifyPending}
                    />
                  </View>
                </IOSGroupedCard>
              ) : null}

              {error ? <IOSBanner tone="danger" text={error} /> : null}

              <IOSButton
                label={submitting ? 'Belépés...' : 'Belépés'}
                loading={submitting}
                fullWidth
                onPress={handleLogin}
              />

              <View style={styles.registerRow}>
                <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                  Még nincs fiókod?
                </Text>
                <Link href="/(auth)/register" asChild>
                  <Pressable
                    accessibilityRole="link"
                    hitSlop={8}
                    style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
                    <Text style={[styles.registerLink, { color: palette.primary }]}>
                      Fiók létrehozása (100 induló pont)
                    </Text>
                  </Pressable>
                </Link>
              </View>
            </View>

            {/* Backend Connection Status / Quick Demo */}
            {backendMode === 'supabase' ? (
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Adatbázis kapcsolat" />
                <IOSGroupedCard style={styles.statusCard}>
                  <View style={styles.statusRow}>
                    <View style={[styles.statusDot, { backgroundColor: palette.freeDot }]} />
                    <View style={styles.statusTextWrap}>
                      <Text style={[IOSType.callout, { color: palette.text }]}>
                        Supabase adatbázis csatlakoztatva
                      </Text>
                      <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                        Élő Supabase Auth & PostgreSQL mód aktív.
                      </Text>
                    </View>
                  </View>
                  {syncError ? <IOSBanner tone="danger" text={syncError} /> : null}
                </IOSGroupedCard>
              </View>
            ) : (
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Gyors demó belépés" rightLabel="Helyi MVP" />
                <IOSGroupedCard>
                  {state.users
                    .filter((u) => u.emailVerified)
                    .slice(0, 4)
                    .map((u, idx) => {
                      const initials = u.name
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase();
                      const isLow = u.role === 'player' && u.reliabilityPoints < 50;
                      const badgeBg =
                        u.role === 'manager'
                          ? palette.primarySoft
                          : isLow
                            ? palette.warningSoft
                            : palette.freeBg;
                      const badgeFg =
                        u.role === 'manager'
                          ? palette.primaryText
                          : isLow
                            ? palette.closedText
                            : palette.freeText;

                      return (
                        <React.Fragment key={u.id}>
                          {idx > 0 ? <IOSSeparator inset={64} /> : null}
                          <Pressable
                            onPress={() => quickLoginDemo(u.id)}
                            accessibilityRole="button"
                            accessibilityLabel={`Belépés mint ${u.name}`}
                            style={({ pressed }) => [
                              styles.demoRow,
                              { opacity: pressed ? 0.65 : 1 },
                            ]}>
                            <View style={[styles.demoAvatar, { backgroundColor: palette.primarySoft }]}>
                              <Text style={[styles.demoAvatarText, { color: palette.primaryText }]}>
                                {initials}
                              </Text>
                            </View>
                            <View style={styles.demoCenter}>
                              <View style={styles.demoTopLine}>
                                <Text style={[styles.demoName, { color: palette.text }]} numberOfLines={1}>
                                  {u.name}
                                </Text>
                                <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                                  <Text style={[styles.badgeText, IOSType.tabular, { color: badgeFg }]}>
                                    {ROLE_LABELS[u.role]}
                                    {u.role === 'player' ? ` • ${u.reliabilityPoints} pt` : ''}
                                  </Text>
                                </View>
                              </View>
                              <Text style={[IOSType.footnote, { color: palette.textMuted }]} numberOfLines={1}>
                                {u.email}
                              </Text>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={palette.textMuted} />
                          </Pressable>
                        </React.Fragment>
                      );
                    })}
                </IOSGroupedCard>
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
    paddingHorizontal: Space.lg,
    paddingTop: Space.xl,
    paddingBottom: Space.xxl,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 440,
    gap: Space.xl,
  },
  hero: {
    alignItems: 'center',
    gap: 6,
    paddingTop: Space.sm,
  },
  logoBox: {
    width: 68,
    height: 68,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  tagline: {
    fontSize: 15,
    textAlign: 'center',
  },
  sectionBlock: {
    gap: Space.md,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: Space.lg,
    gap: Space.md,
  },
  rowLabel: {
    width: 64,
    fontSize: 16,
    fontWeight: '500',
  },
  rowInput: {
    flex: 1,
    fontSize: 16,
    minHeight: 46,
  },
  eyeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -10,
  },
  verifyCard: {
    padding: Space.lg,
    gap: Space.sm,
  },
  verifyTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  verifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  verifyInput: {
    flex: 1,
    height: 42,
    borderRadius: Radius.sm,
    paddingHorizontal: Space.md,
    fontSize: 16,
    fontWeight: '600',
  },
  registerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    paddingVertical: 4,
  },
  registerLink: {
    fontSize: 14,
    fontWeight: '600',
  },
  statusCard: {
    padding: Space.lg,
    gap: Space.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusTextWrap: {
    flex: 1,
    gap: 2,
  },
  demoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Space.lg,
    paddingVertical: 12,
    minHeight: 60,
    gap: Space.md,
  },
  demoAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoAvatarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  demoCenter: {
    flex: 1,
    gap: 2,
  },
  demoTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  demoName: {
    fontSize: 15,
    fontWeight: '600',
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
});
