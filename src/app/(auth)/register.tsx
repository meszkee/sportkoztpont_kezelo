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
import { IOSType, Radius, Space } from '@/constants/designSystem';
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
              <Pressable
                accessibilityRole="link"
                style={({ pressed }) => ({
                  alignSelf: 'flex-start',
                  opacity: pressed ? 0.6 : 1,
                })}>
                <View style={styles.backLink}>
                  <Ionicons name="chevron-back" size={22} color={palette.primary} />
                  <Text style={[styles.backText, { color: palette.primary }]}>Bejelentkezés</Text>
                </View>
              </Pressable>
            </Link>

            {!verificationState ? (
              <View style={styles.sectionBlock}>
                <View style={styles.titleBlock}>
                  <Text style={[IOSType.largeTitle, { color: palette.text }]}>
                    Játékos regisztráció
                  </Text>
                  <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                    Egy e-mail-címmel és telefonszámmal csak egy fiók hozható létre. Új fiókkal 100
                    megbízhatósági ponttal indulsz.
                  </Text>
                </View>

                <View>
                  <IOSSectionHeader title="Személyes adatok" />
                  <IOSGroupedCard>
                    <View style={styles.inputRow}>
                      <Text style={[styles.rowLabel, { color: palette.text }]}>Név *</Text>
                      <TextInput
                        value={name}
                        onChangeText={setName}
                        autoComplete="name"
                        placeholder="pl. Kiss Péter"
                        placeholderTextColor={palette.textMuted}
                        accessibilityLabel="Teljes név"
                        style={[styles.rowInput, { color: palette.text }]}
                      />
                    </View>

                    <IOSSeparator inset={Space.lg} />

                    <View style={styles.inputRow}>
                      <Text style={[styles.rowLabel, { color: palette.text }]}>E-mail *</Text>
                      <TextInput
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoComplete="email"
                        keyboardType="email-address"
                        placeholder="peter@pelda.hu"
                        placeholderTextColor={palette.textMuted}
                        accessibilityLabel="E-mail-cím"
                        style={[styles.rowInput, { color: palette.text }]}
                      />
                    </View>

                    <IOSSeparator inset={Space.lg} />

                    <View style={styles.inputRow}>
                      <Text style={[styles.rowLabel, { color: palette.text }]}>Telefon *</Text>
                      <TextInput
                        value={phone}
                        onChangeText={setPhone}
                        autoComplete="tel"
                        keyboardType="phone-pad"
                        placeholder="+36 30 123 4567"
                        placeholderTextColor={palette.textMuted}
                        accessibilityLabel="Telefonszám"
                        style={[styles.rowInput, { color: palette.text }]}
                      />
                    </View>

                    <IOSSeparator inset={Space.lg} />

                    <View style={styles.inputRow}>
                      <Text style={[styles.rowLabel, { color: palette.text }]}>Jelszó *</Text>
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        placeholder="Min. 6 karakter"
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
                </View>

                {error ? <IOSBanner tone="danger" text={error} /> : null}

                <IOSButton
                  label={submitting ? 'Regisztráció...' : 'Regisztráció és megerősítés'}
                  loading={submitting}
                  fullWidth
                  onPress={handleRegister}
                />
              </View>
            ) : (
              <View style={styles.sectionBlock}>
                <IOSGroupedCard style={styles.verifyCard}>
                  <View style={[styles.mailBadge, { backgroundColor: palette.primarySoft }]}>
                    <Ionicons name="mail-unread" size={28} color={palette.primary} />
                  </View>
                  <Text style={[IOSType.title2, { color: palette.text }]}>E-mail megerősítés</Text>
                  <Text style={[IOSType.subhead, { color: palette.textSecondary }]}>
                    A fiók csak az e-mailben kapott megerősítés után válik aktívvá. Elküldtük a
                    megerősítő levelet a(z){' '}
                    <Text style={{ fontWeight: '700', color: palette.text }}>
                      {verificationState.email}
                    </Text>{' '}
                    címre.
                  </Text>

                  {verificationState.expectedCode ? (
                    <View
                      style={[
                        styles.simMailBox,
                        { backgroundColor: palette.surfaceSubtle },
                      ]}>
                      <Text style={[IOSType.sectionHeader, { color: palette.textMuted }]}>
                        Szimulált megerősítő kód (Helyi demó)
                      </Text>
                      <Text style={[styles.simMailCode, IOSType.tabular, { color: palette.primary }]}>
                        {verificationState.expectedCode}
                      </Text>
                      <IOSButton
                        label="Megerősítő link megnyitása"
                        icon="checkmark-done"
                        variant="tinted"
                        compact
                        loading={submitting}
                        onPress={() => handleVerify(verificationState.expectedCode ?? '')}
                      />
                    </View>
                  ) : (
                    <IOSBanner
                      tone="info"
                      text={
                        backendMode === 'supabase'
                          ? 'Kattints a Supabase által küldött e-mailben lévő linkre, vagy írd be az e-mailben kapott kódot:'
                          : 'Add meg az e-mailben kapott megerősítő kódot:'
                      }
                    />
                  )}

                  <View style={[styles.codeField, { backgroundColor: palette.surfaceSubtle }]}>
                    <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                      6 jegyű megerősítő kód
                    </Text>
                    <TextInput
                      value={codeInput}
                      onChangeText={setCodeInput}
                      keyboardType="number-pad"
                      placeholder="123456"
                      placeholderTextColor={palette.textMuted}
                      style={[styles.codeInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>

                  {error ? <IOSBanner tone="danger" text={error} /> : null}

                  <IOSButton
                    label={submitting ? 'Ellenőrzés...' : 'Fiók aktiválása'}
                    loading={submitting}
                    fullWidth
                    onPress={() => handleVerify(codeInput)}
                  />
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
    paddingTop: Space.sm,
    paddingBottom: Space.xxl,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 440,
    gap: Space.md,
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: 44,
    marginLeft: -6,
    gap: 2,
  },
  backText: {
    fontSize: 17,
    fontWeight: '500',
  },
  sectionBlock: {
    gap: Space.lg,
  },
  titleBlock: {
    gap: 6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: Space.lg,
    gap: Space.md,
  },
  rowLabel: {
    width: 78,
    fontSize: 15,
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
    padding: Space.xl,
    gap: Space.md,
  },
  mailBadge: {
    width: 56,
    height: 56,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  simMailBox: {
    padding: Space.md,
    borderRadius: Radius.md,
    alignItems: 'center',
    gap: Space.sm,
  },
  simMailCode: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 6,
  },
  codeField: {
    paddingHorizontal: Space.md,
    paddingVertical: 10,
    borderRadius: Radius.md,
    gap: 2,
  },
  codeInput: {
    fontSize: 18,
    fontWeight: '600',
    minHeight: 34,
  },
});
