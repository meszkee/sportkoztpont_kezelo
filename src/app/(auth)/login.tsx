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
import { DEMO_ACCOUNTS, DemoAccountPreset } from '@/data/seedData';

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

  const handleQuickLogin = async (acc: DemoAccountPreset) => {
    setError(null);
    if (backendMode === 'local') {
      const res = await quickLoginDemo(acc.id);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen belépés.');
      }
      return;
    }

    setEmail(acc.email);
    setPassword(acc.password);
    setSubmitting(true);
    try {
      const res = await login(acc.email, acc.password);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen belépés.');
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
            {/* Compact Cinematic Glass Stadium Hero */}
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
                  <Ionicons name="tennisball" size={24} color={palette.accent} />
                </View>

                <View style={styles.heroTextWrap}>
                  <Text style={styles.heroTitle}>PályaPont</Text>
                  <Text style={styles.heroTagline} numberOfLines={1}>
                    {state.center.name} • Online pályafoglalás
                  </Text>
                </View>
              </View>
            </FadeSlideIn>

            {/* Stacked Mobile-First Frosted Glass Login Form */}
            <FadeSlideIn delay={90} duration={380}>
              <View style={styles.sectionBlock}>
                <IOSSectionHeader title="Bejelentkezés" />
                <IOSGroupedCard elevated style={styles.formCard}>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                      E-mail-cím
                    </Text>
                    <View
                      style={[
                        styles.fieldBox,
                        { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                      ]}>
                      <Ionicons name="mail-outline" size={18} color={palette.primaryText} />
                      <TextInput
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoComplete="email"
                        keyboardType="email-address"
                        placeholder="nev@pelda.hu"
                        placeholderTextColor={palette.textMuted}
                        accessibilityLabel="E-mail-cím"
                        style={[styles.fieldInput, { color: palette.text }]}
                      />
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                      Jelszó
                    </Text>
                    <View
                      style={[
                        styles.fieldBox,
                        { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                      ]}>
                      <Ionicons name="lock-closed-outline" size={18} color={palette.primaryText} />
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        autoComplete="password"
                        placeholder="Add meg a jelszavad"
                        placeholderTextColor={palette.textMuted}
                        accessibilityLabel="Jelszó"
                        style={[styles.fieldInput, { color: palette.text }]}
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

            {/* Quick Demo Login (both local & Supabase modes) */}
            <FadeSlideIn delay={170} duration={380}>
              <View style={styles.sectionBlock}>
                <IOSSectionHeader
                  title="Gyors bejelentkezés"
                  rightLabel={backendMode === 'supabase' ? 'Supabase' : 'Helyi demó'}
                />
                <IOSGroupedCard>
                  {DEMO_ACCOUNTS.map((acc, idx) => {
                    const initials = acc.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    const isLow = acc.role === 'player' && acc.points < 50;
                    const badgeBg =
                      acc.role === 'manager'
                        ? palette.primarySoft
                        : isLow
                          ? palette.warningSoft
                          : acc.role === 'receptionist'
                            ? palette.ownBg
                            : palette.freeBg;
                    const badgeFg =
                      acc.role === 'manager'
                        ? palette.primaryText
                        : isLow
                          ? palette.closedText
                          : acc.role === 'receptionist'
                            ? palette.ownText
                            : palette.freeText;

                    return (
                      <React.Fragment key={acc.id}>
                        {idx > 0 ? <IOSSeparator inset={60} /> : null}
                        <AnimatedPressable
                          disabled={submitting}
                          onPress={() => handleQuickLogin(acc)}
                          accessibilityRole="button"
                          accessibilityLabel={`Belépés mint ${acc.name} (${ROLE_LABELS[acc.role]})`}
                          style={styles.demoRow}>
                          <View
                            style={[
                              styles.demoAvatar,
                              {
                                backgroundColor:
                                  acc.role === 'manager' ? palette.heroBg : palette.primarySoft,
                              },
                            ]}>
                            <Text
                              style={[
                                styles.demoAvatarText,
                                {
                                  color:
                                    acc.role === 'manager' ? palette.accent : palette.primaryText,
                                },
                              ]}>
                              {initials}
                            </Text>
                          </View>
                          <View style={styles.demoCenter}>
                            <View style={styles.demoTopLine}>
                              <Text style={[styles.demoName, { color: palette.text }]} numberOfLines={1}>
                                {acc.name}
                              </Text>
                              <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                                <Text style={[styles.badgeText, IOSType.tabular, { color: badgeFg }]}>
                                  {ROLE_LABELS[acc.role]}
                                  {acc.role === 'player' ? ` • ${acc.points} pt` : ''}
                                </Text>
                              </View>
                            </View>
                            <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]} numberOfLines={1}>
                              {acc.email} • {acc.password}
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
    paddingHorizontal: Space.md,
    paddingTop: Space.md,
    paddingBottom: Space.xxl,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 460,
    gap: Space.lg,
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.lg,
    alignItems: 'center',
    gap: 10,
  },
  logoBox: {
    width: 52,
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextWrap: {
    alignItems: 'center',
    gap: 2,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  heroTagline: {
    color: 'rgba(255, 255, 255, 0.84)',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  sectionBlock: {
    gap: Space.md,
  },
  formCard: {
    padding: Space.md,
    gap: Space.md,
  },
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 2,
  },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 46,
    gap: 10,
  },
  fieldInput: {
    flex: 1,
    fontSize: 16,
    minHeight: 42,
  },
  eyeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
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
    paddingHorizontal: Space.md,
    paddingVertical: 11,
    minHeight: 58,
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
    fontWeight: '800',
  },
  demoCenter: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  demoTopLine: {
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
});
