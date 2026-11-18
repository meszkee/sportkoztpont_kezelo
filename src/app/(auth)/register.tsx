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

import { Radius, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function RegisterScreen() {
  const { palette } = useAppPalette();
  const { backendMode, register, verifyEmail } = useAppStore();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [verificationState, setVerificationState] = useState<{
    email: string;
    expectedCode?: string;
  } | null>(null);
  const [codeInput, setCodeInput] = useState('');

  const handleRegister = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await register({ name, email, phone, password });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Sikertelen regisztráció.');
        return;
      }
      if (res.data.needsEmailConfirmation) {
        setVerificationState({
          email: res.data.email,
          expectedCode: res.data.verificationCode,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (codeToUse: string) => {
    if (!verificationState) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await verifyEmail(verificationState.email, codeToUse);
      if (!res.ok) {
        setError(res.error ?? 'Hibás megerősítő kód.');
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
            <Link href="/(auth)/login" asChild>
              <Pressable style={styles.backLink}>
                <Ionicons name="arrow-back" size={18} color={palette.primaryText} />
                <Text style={[styles.backText, { color: palette.primaryText }]}>
                  Vissza a bejelentkezéshez
                </Text>
              </Pressable>
            </Link>

            {!verificationState ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <Text style={[styles.title, { color: palette.text }]}>Játékos regisztráció</Text>
                <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
                  Egy e-mail-címmel és telefonszámmal csak egy fiók hozható létre. Új fiókkal 100
                  megbízhatósági ponttal indulsz.
                </Text>

                <View style={styles.field}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>Teljes név *</Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="pl. Kiss Péter"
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
                  <Text style={[styles.label, { color: palette.textSecondary }]}>E-mail-cím *</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    placeholder="peter@pelda.hu"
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
                  <Text style={[styles.label, { color: palette.textSecondary }]}>
                    Telefonszám *
                  </Text>
                  <TextInput
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    placeholder="+36 30 123 4567"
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
                  <Text style={[styles.label, { color: palette.textSecondary }]}>
                    Jelszó (min. 6 karakter) *
                  </Text>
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
                    <Pressable onPress={() => setShowPassword((v) => !v)} style={styles.eyeBtn}>
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color={palette.textMuted}
                      />
                    </Pressable>
                  </View>
                </View>

                {error && (
                  <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
                    <Ionicons name="alert-circle" size={18} color={palette.danger} />
                    <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                  </View>
                )}

                <Pressable
                  onPress={handleRegister}
                  disabled={submitting}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    {
                      backgroundColor: palette.primary,
                      opacity: submitting ? 0.6 : pressed ? 0.85 : 1,
                    },
                  ]}>
                  <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                    {submitting ? 'Regisztráció...' : 'Regisztráció és megerősítés'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}>
                <View style={[styles.mailBadge, { backgroundColor: palette.primarySoft }]}>
                  <Ionicons name="mail-unread-outline" size={28} color={palette.primaryText} />
                </View>
                <Text style={[styles.title, { color: palette.text }]}>E-mail megerősítés</Text>
                <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
                  A fiók csak az e-mailben kapott megerősítés után válik aktívvá. Elküldtük a
                  megerősítő levelet a(z) <Text style={{ fontWeight: '700' }}>{verificationState.email}</Text> címre.
                </Text>

                {verificationState.expectedCode ? (
                  <View
                    style={[
                      styles.simMailBox,
                      { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                    ]}>
                    <Text style={[styles.simMailLabel, { color: palette.textMuted }]}>
                      SZIMULÁLT E-MAIL MEGERŐSÍTŐ LINK / KÓD (HELYI DEMÓ)
                    </Text>
                    <Text style={[styles.simMailCode, { color: palette.primaryText }]}>
                      {verificationState.expectedCode}
                    </Text>
                    <Pressable
                      onPress={() => handleVerify(verificationState.expectedCode ?? '')}
                      disabled={submitting}
                      style={[styles.simLinkBtn, { backgroundColor: palette.primarySoft }]}>
                      <Ionicons name="checkmark-done" size={16} color={palette.primaryText} />
                      <Text style={[styles.simLinkText, { color: palette.primaryText }]}>
                        Megerősítő link megnyitása (1 kattintás)
                      </Text>
                    </Pressable>
                  </View>
                ) : (
                  <View
                    style={[
                      styles.simMailBox,
                      { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                    ]}>
                    <Text style={[styles.simMailLabel, { color: palette.textMuted }]}>
                      {backendMode === 'supabase'
                        ? 'Kattints a Supabase által küldött e-mailben lévő linkre, vagy írd be az e-mailben kapott kódot:'
                        : 'Add meg a megerősítő kódot:'}
                    </Text>
                  </View>
                )}

                <View style={styles.field}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>
                    6 jegyű megerősítő kód:
                  </Text>
                  <TextInput
                    value={codeInput}
                    onChangeText={setCodeInput}
                    keyboardType="number-pad"
                    placeholder="123456"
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

                {error && (
                  <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
                    <Ionicons name="alert-circle" size={18} color={palette.danger} />
                    <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
                  </View>
                )}

                <Pressable
                  onPress={() => handleVerify(codeInput)}
                  disabled={submitting}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: palette.primary, opacity: submitting ? 0.6 : 1 },
                  ]}>
                  <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
                    {submitting ? 'Ellenőrzés...' : 'Fiók aktiválása'}
                  </Text>
                </Pressable>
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
    gap: Space.md,
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingVertical: Space.xs,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Space.lg,
    gap: Space.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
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
  mailBadge: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  simMailBox: {
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: Space.sm,
  },
  simMailLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  simMailCode: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 6,
  },
  simLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    paddingHorizontal: Space.md,
    paddingVertical: 10,
    borderRadius: Radius.sm,
  },
  simLinkText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
