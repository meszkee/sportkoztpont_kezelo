import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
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

import { AmbientBackdrop, FadeSlideIn } from '@/components/glass/GlassPrimitives';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import {
  getCardShadow,
  getHeroScrimStyle,
  IOSType,
  Radius,
  Space,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function RegisterScreen() {
  const { palette, isDark } = useAppPalette();
  const { register } = useAppStore();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRegister = async () => {
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await register({ name, email, phone, password });
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Sikertelen regisztráció.');
        return;
      }
      if (res.data.needsEmailConfirmation) {
        setInfoMsg(
          'A fiók létrejött. Az azonnali belépéshez kapcsold ki a Confirm email opciót a Supabase Auth beállításokban.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.canvas }]}>
      <AmbientBackdrop />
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
                  <Ionicons name="chevron-back" size={22} color={palette.primaryText} />
                  <Text style={[styles.backText, { color: palette.primaryText }]}>
                    Bejelentkezés
                  </Text>
                </View>
              </Pressable>
            </Link>

            <FadeSlideIn duration={360}>
              <View style={[styles.heroCard, { borderColor: palette.heroBorder }, getCardShadow(isDark)]}>
                <Image
                  source={SPORT_IMAGES.kosarlabda}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
                <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

                <View style={[styles.startChip, { backgroundColor: palette.accent }]}>
                  <Ionicons name="shield-checkmark" size={14} color={palette.accentText} />
                  <Text style={[styles.startChipText, { color: palette.accentText }]}>
                    100 induló megbízhatósági pont
                  </Text>
                </View>
                <Text style={styles.heroTitle}>Játékos regisztráció</Text>
                <Text style={styles.heroSub}>
                  Egy e-mail-címmel és telefonszámmal csak egy fiók hozható létre.
                </Text>
              </View>
            </FadeSlideIn>

            <FadeSlideIn delay={90} duration={360}>
              <View style={styles.sectionBlock}>
                <View>
                  <IOSSectionHeader title="Személyes adatok" />
                  <IOSGroupedCard elevated>
                    <View style={styles.inputRow}>
                      <Ionicons name="person-outline" size={18} color={palette.primaryText} />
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
                      <Ionicons name="mail-outline" size={18} color={palette.primaryText} />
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
                      <Ionicons name="call-outline" size={18} color={palette.primaryText} />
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
                      <Ionicons name="lock-closed-outline" size={18} color={palette.primaryText} />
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
                {infoMsg ? <IOSBanner tone="info" text={infoMsg} /> : null}

                <IOSButton
                  label={submitting ? 'Regisztráció...' : 'Fiók létrehozása'}
                  icon="person-add-outline"
                  loading={submitting}
                  fullWidth
                  onPress={handleRegister}
                />
              </View>
            </FadeSlideIn>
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
    maxWidth: 460,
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
    fontWeight: '600',
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.lg,
    gap: 6,
  },
  startChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  startChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.45,
  },
  heroSub: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 13,
    lineHeight: 18,
  },
  sectionBlock: {
    gap: Space.lg,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: Space.lg,
    gap: 10,
  },
  rowLabel: {
    width: 72,
    fontSize: 15,
    fontWeight: '600',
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
});
