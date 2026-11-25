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

import {
  AmbientBackdrop,
  AnimatedPressable,
  FadeSlideIn,
} from '@/components/glass/GlassPrimitives';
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
  getWebBlurStyle,
  IOSType,
  Radius,
  ROLE_LABELS,
  Space,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';

export default function LoginScreen() {
  const { palette, isDark } = useAppPalette();
  const { backendMode, syncError, state, login, quickLoginDemo } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen bejelentkezés.');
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
            {/* Cinematic Glass Stadium Hero */}
            <FadeSlideIn duration={380}>
              <View style={[styles.heroCard, { borderColor: palette.heroBorder }, getCardShadow(isDark)]}>
                <Image
                  source={SPORT_IMAGES.foci}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
                <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

                <View
                  style={[
                    styles.logoBox,
                    { backgroundColor: palette.darkGlassBg, borderColor: palette.darkGlassBorder },
                    getWebBlurStyle(16),
                  ]}>
                  <Ionicons name="tennisball" size={28} color={palette.accent} />
                </View>

                <View style={styles.heroTextWrap}>
                  <Text style={styles.heroTitle}>PályaPont</Text>
                  <Text style={styles.heroTagline}>
                    {state.center.name} • Online pályafoglalás
                  </Text>
                </View>
              </View>
            </FadeSlideIn>

            {/* Frosted Glass Login Form */}
            <FadeSlideIn delay={90} duration={380}>
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Bejelentkezés" />
                <IOSGroupedCard elevated>
                  <View style={styles.inputRow}>
                    <Ionicons name="mail-outline" size={18} color={palette.primaryText} />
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
                    <Ionicons name="lock-closed-outline" size={18} color={palette.primaryText} />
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

                {error ? <IOSBanner tone="danger" text={error} /> : null}
                {syncError ? <IOSBanner tone="danger" text={syncError} /> : null}

                <IOSButton
                  label={submitting ? 'Belépés...' : 'Belépés'}
                  icon="log-in-outline"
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
                      <Text style={[styles.registerLink, { color: palette.primaryText }]}>
                        Fiók létrehozása (100 induló pont)
                      </Text>
                    </Pressable>
                  </Link>
                </View>
              </View>
            </FadeSlideIn>

            {/* Quick Demo Switcher in local MVP mode */}
            {backendMode === 'local' ? (
              <FadeSlideIn delay={170} duration={380}>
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
                            <AnimatedPressable
                              onPress={() => quickLoginDemo(u.id)}
                              accessibilityRole="button"
                              accessibilityLabel={`Belépés mint ${u.name}`}
                              style={styles.demoRow}>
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
                            </AnimatedPressable>
                          </React.Fragment>
                        );
                      })}
                  </IOSGroupedCard>
                </View>
              </FadeSlideIn>
            ) : null}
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
    paddingTop: Space.lg,
    paddingBottom: Space.xxl,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    gap: Space.xl,
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.xl,
    alignItems: 'center',
    gap: Space.md,
  },
  logoBox: {
    width: 60,
    height: 60,
    borderRadius: Radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextWrap: {
    alignItems: 'center',
    gap: 4,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  heroTagline: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  sectionBlock: {
    gap: Space.md,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: Space.lg,
    gap: 10,
  },
  rowLabel: {
    width: 58,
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
    fontWeight: '700',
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
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoAvatarText: {
    fontSize: 13,
    fontWeight: '800',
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
});
