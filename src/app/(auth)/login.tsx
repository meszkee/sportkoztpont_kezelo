import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Link } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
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

import { IOSBanner } from '@/components/ios/IOSPrimitives';
import { GlowButton } from '@/components/night/GlowButton';
import { NightBackground } from '@/components/night/NightBackground';
import { PalyaLogo } from '@/components/night/PalyaLogo';
import { Fonts, ROLE_LABELS } from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppStore } from '@/context/AppStoreContext';
import { DEMO_ACCOUNTS, DemoAccountPreset } from '@/data/seedData';

type Step = 'intro' | 'form';

export default function LoginScreen() {
  const { backendMode, syncError, isOnline, login, quickLoginDemo, requestPasswordReset } =
    useAppStore();
  const showDemoAccounts =
    backendMode === 'local' || __DEV__ || process.env.EXPO_PUBLIC_SHOW_DEMO === 'true';

  const [step, setStep] = useState<Step>('intro');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const sheet = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  useEffect(() => {
    if (step !== 'form') return;
    sheet.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) {
      Animated.timing(sheet, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [step, reduceMotion, sheet]);

  const handleLogin = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await login(email, password);
      if (!res.ok) setError(res.error ?? 'Sikertelen bejelentkezés.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok) {
        setError(res.error ?? 'Sikertelen jelszó-visszaállítás.');
        return;
      }
      setInfo(res.data ?? 'Elküldtük a jelszó-visszaállító linket.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async (acc: DemoAccountPreset) => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await quickLoginDemo(acc.id);
      if (!res.ok) setError(res.error ?? 'Sikertelen belépés.');
    } finally {
      setSubmitting(false);
    }
  };

  const intro = step === 'intro';

  return (
    <View style={styles.root}>
      <NightBackground variant="mist" />
      <Image
        source={SPORT_IMAGES.kezilabda}
        style={styles.photo}
        contentFit="cover"
        accessibilityIgnoresInvertColors
      />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            bounces={false}>
            <View style={styles.logoRow}>
              <PalyaLogo size={34} />
            </View>

            <View style={[styles.hero, intro ? styles.heroIntro : styles.heroForm]}>
              <Text style={styles.caption}>PályaPont sportközpont</Text>
              <Text style={styles.title} accessibilityRole="header">
                A pálya vár
              </Text>
              {intro ? (
                <Text style={styles.lead}>
                  Nézd meg a szabad órákat, és foglalj pár másodperc alatt.
                </Text>
              ) : null}
            </View>

            {intro ? (
              <View style={styles.introBottom}>
                <GlowButton
                  label="Kezdjük"
                  icon="paper-plane"
                  onPress={() => setStep('form')}
                  style={styles.fullWidth}
                />
                <Text style={styles.registerDark}>
                  Még nincs fiókod?{' '}
                  <Link href="/(auth)/register" style={styles.registerDarkLink}>
                    Regisztráció
                  </Link>
                </Text>
              </View>
            ) : (
              <Animated.View
                style={[
                  styles.sheet,
                  {
                    opacity: sheet,
                    transform: [
                      { translateY: sheet.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
                    ],
                  },
                ]}>
                <View style={styles.sheetHead}>
                  <Text style={styles.sheetTitle} accessibilityRole="header">
                    Bejelentkezés
                  </Text>
                  <Pressable
                    onPress={() => setStep('intro')}
                    accessibilityRole="button"
                    accessibilityLabel="Vissza a nyitóképre"
                    style={styles.closeBtn}>
                    <Ionicons name="close" size={20} color="#EEF2FF" />
                  </Pressable>
                </View>

                {!isOnline ? (
                  <IOSBanner
                    tone="warning"
                    icon="cloud-offline-outline"
                    text="Offline mód: valódi fiókos belépéshez internetkapcsolat szükséges, vagy használd a lenti helyi demó fiókokat."
                  />
                ) : null}
                {error ? <IOSBanner tone="danger" text={error} /> : null}
                {info ? <IOSBanner tone="info" text={info} /> : null}
                {syncError ? <IOSBanner tone="danger" text={syncError} /> : null}

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>E-mail-cím</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    placeholder="nev@pelda.hu"
                    placeholderTextColor="#7D89A8"
                    style={styles.input}
                    accessibilityLabel="E-mail-cím"
                  />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Jelszó</Text>
                  <View>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoComplete="password"
                      placeholder="Add meg a jelszavad"
                      placeholderTextColor="#7D89A8"
                      style={[styles.input, { paddingRight: 52 }]}
                      accessibilityLabel="Jelszó"
                      onSubmitEditing={handleLogin}
                    />
                    <Pressable
                      onPress={() => setShowPassword((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Jelszó elrejtése' : 'Jelszó megjelenítése'}
                      style={styles.eye}>
                      <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={20} color="#8D98B8" />
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={handleForgotPassword}
                    disabled={submitting}
                    accessibilityRole="button"
                    accessibilityLabel="Elfelejtett jelszó?"
                    style={({ pressed }) => [styles.forgotBtn, pressed && { opacity: 0.7 }]}>
                    <Text style={styles.forgotText}>Elfelejtett jelszó?</Text>
                  </Pressable>
                </View>

                <GlowButton
                  label="Belépés"
                  icon="log-in-outline"
                  loading={submitting}
                  onPress={handleLogin}
                  style={styles.fullWidth}
                />

                {showDemoAccounts ? (
                  <>
                    <Text style={styles.demoTitle}>Gyors belépés demó fiókkal</Text>
                    <View style={styles.demoGrid}>
                      {DEMO_ACCOUNTS.map((acc) => (
                        <DemoPill
                          key={acc.id}
                          acc={acc}
                          disabled={submitting}
                          onPress={() => handleQuickLogin(acc)}
                        />
                      ))}
                    </View>
                  </>
                ) : null}

                <Text style={styles.register}>
                  Még nincs fiókod?{' '}
                  <Link href="/(auth)/register" style={styles.registerLink}>
                    Regisztráció
                  </Link>
                </Text>
              </Animated.View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

function DemoPill({
  acc,
  onPress,
  disabled,
}: {
  acc: DemoAccountPreset;
  onPress: () => void;
  disabled?: boolean;
}) {
  const initials = acc.name
    .replace('Dr. ', '')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const low = acc.role === 'player' && acc.points < 50;
  const avatar =
    acc.role === 'manager'
      ? { bg: '#EEF2FF', fg: '#070B14' }
      : acc.role === 'receptionist'
        ? { bg: '#1B2540', fg: '#B9C9FF' }
        : low
          ? { bg: '#FF8A2A', fg: '#1A0E03' }
          : { bg: '#3D6BFF', fg: '#FFFFFF' };
  const role = ROLE_LABELS[acc.role] + (acc.role === 'player' ? `, ${acc.points} pt` : '');
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`Belépés mint ${acc.name} (${role})`}
      style={({ pressed }) => [styles.demoPill, pressed && { opacity: 0.8 }]}>
      <View style={[styles.demoAvatar, { backgroundColor: avatar.bg }]}>
        <Text style={[styles.demoInitials, { color: avatar.fg }]}>{initials}</Text>
      </View>
      <View style={styles.flexShrink}>
        <Text style={styles.demoName} numberOfLines={1}>
          {acc.name.replace('Dr. ', '')}
        </Text>
        <Text style={styles.demoRole} numberOfLines={1}>
          {role}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#081426' },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  photo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '55%',
    opacity: 0.18,
  },
  scroll: { flexGrow: 1 },
  logoRow: { alignItems: 'center', paddingTop: 24 },
  hero: { alignItems: 'center', paddingHorizontal: 32, gap: 10 },
  heroIntro: { marginTop: 150 },
  heroForm: { marginTop: 36, marginBottom: 24 },
  caption: { fontFamily: Fonts.medium, fontSize: 13, letterSpacing: 0.4, color: '#B9C6DE' },
  title: {
    fontFamily: Fonts.light,
    fontSize: 46,
    lineHeight: 50,
    letterSpacing: -1.2,
    color: '#EEF2FF',
    textAlign: 'center',
  },
  lead: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: '#C9D4E8',
    textAlign: 'center',
    maxWidth: 280,
  },
  introBottom: {
    marginTop: 'auto',
    paddingHorizontal: 40,
    paddingBottom: 32,
    gap: 18,
    alignItems: 'center',
  },
  fullWidth: { alignSelf: 'stretch' },
  registerDark: { fontFamily: Fonts.regular, fontSize: 13, color: '#1F2C45' },
  registerDarkLink: { fontFamily: Fonts.bold, color: '#0A1222', textDecorationLine: 'underline' },
  sheet: {
    marginTop: 'auto',
    backgroundColor: 'rgba(8,14,28,0.94)',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 24,
    paddingTop: 26,
    paddingBottom: 28,
    gap: 14,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: Fonts.semibold, fontSize: 22, color: '#EEF2FF', letterSpacing: -0.3 },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { gap: 6 },
  fieldLabel: { fontFamily: Fonts.semibold, fontSize: 13, color: '#C3CBE3' },
  input: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 20,
    fontFamily: Fonts.regular,
    fontSize: 15,
    color: '#EEF2FF',
  },
  eye: {
    position: 'absolute',
    right: 3,
    top: 3,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoTitle: { fontFamily: Fonts.semibold, fontSize: 12, color: '#8D98B8', marginTop: 4 },
  demoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoPill: {
    flexBasis: '48%',
    flexGrow: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 6,
    paddingRight: 12,
  },
  demoAvatar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  demoInitials: { fontFamily: Fonts.bold, fontSize: 12 },
  demoName: { fontFamily: Fonts.semibold, fontSize: 13, color: '#EEF2FF' },
  demoRole: { fontFamily: Fonts.regular, fontSize: 11, color: '#8D98B8' },
  register: { fontFamily: Fonts.regular, fontSize: 13, color: '#8D98B8', textAlign: 'center' },
  registerLink: { fontFamily: Fonts.bold, color: '#B9C9FF' },
  forgotBtn: { alignSelf: 'flex-end', paddingVertical: 4, paddingHorizontal: 4 },
  forgotText: { fontFamily: Fonts.medium, fontSize: 12.5, color: '#B9C9FF' },
});
