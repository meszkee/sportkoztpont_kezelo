import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GpsCheckInModal } from '@/components/GpsCheckInModal';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
} from '@/components/ios/IOSPrimitives';
import { NightBackground } from '@/components/night/NightBackground';
import { PalyaLogo } from '@/components/night/PalyaLogo';
import { SportIcon } from '@/components/SportIcon';
import {
  Fonts,
  getHeroScrimStyle,
  getWebBlurStyle,
  Glow,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { BookingInviteDetails } from '@/types/domain';
import { formatCurrency } from '@/utils/bookingRules';
import { formatDayLabel, pad2 } from '@/utils/dateLabels';
import { buildInviteShareUrl, copyTextToClipboard } from '@/utils/locationService';

export default function InviteDetailScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette, isDark } = useAppPalette();
  const topPad = Platform.OS === 'web' ? 14 : Math.max(insets.top, 14);
  const bottomPad = Platform.OS === 'web' ? 32 : Math.max(insets.bottom, 24);
  const {
    isHydrated,
    currentUser,
    getBookingInviteDetails,
    respondToInvite,
  } = useAppStore();

  const [details, setDetails] = useState<BookingInviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [gpsModalOpen, setGpsModalOpen] = useState(false);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4500);
    return () => clearTimeout(t);
  }, [feedback]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 3500);
    return () => clearTimeout(t);
  }, [copied]);

  const loadInvite = useCallback(async () => {
    if (!token) {
      setError('Hiányzó meghívó token.');
      setLoading(false);
      return;
    }
    const res = await getBookingInviteDetails(String(token));
    if (!res.ok || !res.data) {
      setError(res.error ?? 'A meghívó nem található.');
    } else {
      setError(null);
      setDetails(res.data);
    }
    setLoading(false);
  }, [getBookingInviteDetails, token]);

  useEffect(() => {
    if (!isHydrated) return;
    let active = true;
    (async () => {
      if (!token) {
        if (!active) return;
        setError('Hiányzó meghívó token.');
        setLoading(false);
        return;
      }
      const res = await getBookingInviteDetails(String(token));
      if (!active) return;
      if (!res.ok || !res.data) {
        setError(res.error ?? 'A meghívó nem található.');
      } else {
        setError(null);
        setDetails(res.data);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [isHydrated, getBookingInviteDetails, token]);

  // 30s live refresh for participant list (US-06)
  useEffect(() => {
    if (!isHydrated || !token) return;
    const t = setInterval(loadInvite, 30000);
    return () => clearInterval(t);
  }, [isHydrated, loadInvite, token]);

  const handleRsvp = async (status: 'going' | 'not_going') => {
    if (!details) return;
    if (!currentUser && guestName.trim().length < 2) {
      setFeedback('Add meg a neved (legalább 2 karakter) a visszajelzéshez.');
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await respondToInvite(
        details.inviteToken,
        status,
        currentUser ? undefined : guestName.trim()
      );
      if (!res.ok || !res.data) {
        setFeedback(res.error ?? 'Sikertelen visszajelzés.');
        return;
      }
      setDetails(res.data);
      setFeedback(
        status === 'going'
          ? 'Visszajelzés mentve: Jövök!'
          : 'Visszajelzés mentve: Nem jövök.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.centerWrap, { backgroundColor: palette.canvas }]}>
        {isDark ? <NightBackground /> : null}
        <ActivityIndicator size="large" color={palette.primary} />
        <Text style={[IOSType.subhead, { color: palette.textMuted, marginTop: 10 }]}>
          Meghívó betöltése...
        </Text>
      </View>
    );
  }

  if (error || !details) {
    return (
      <View style={[styles.centerWrap, { backgroundColor: palette.canvas, padding: Space.lg }]}>
        {isDark ? <NightBackground /> : null}
        <IOSGroupedCard style={styles.errorCard}>
          <Ionicons name="link-outline" size={34} color={palette.dangerText} />
          <Text style={[IOSType.headline, { color: palette.text }]}>
            Meghívó nem elérhető
          </Text>
          <Text style={[IOSType.subhead, { color: palette.textMuted, textAlign: 'center' }]}>
            {error ?? 'Érvénytelen vagy lejárt meghívó link.'}
          </Text>
          <IOSButton
            label={currentUser ? 'Vissza a foglalásokhoz' : 'Bejelentkezés'}
            onPress={() => router.replace(currentUser ? '/(tabs)/bookings' : '/(auth)/login')}
          />
        </IOSGroupedCard>
      </View>
    );
  }

  const perPerson = Math.round(details.totalPrice / Math.max(1, details.participantsCount));

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark ? <NightBackground /> : null}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: topPad, paddingBottom: bottomPad },
        ]}>
        <View style={styles.container}>
          <View style={{ paddingBottom: 2 }}>
            <PalyaLogo size={24} />
          </View>
          <Text style={[styles.eyebrow, { color: palette.textMuted }]}>
            {details.organizerName} meghívott egy játékra
          </Text>

          <View style={[styles.heroCard, { borderColor: palette.glassBorder }]}>
            <View style={styles.heroBanner}>
              <Image
                source={SPORT_IMAGES[details.sport]}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />
              <View style={styles.heroTop}>
                <View style={[styles.glassChip, getWebBlurStyle(12)]}>
                  <SportIcon sport={details.sport} size={13} color="#FFFFFF" />
                  <Text style={styles.glassChipText}>{SPORT_META[details.sport].label}</Text>
                </View>
                <View style={[styles.glassChip, getWebBlurStyle(12)]}>
                  <View
                    style={[styles.dot, { backgroundColor: details.isExpired ? '#F87171' : '#4ADE80' }]}
                  />
                  <Text style={styles.glassChipText}>
                    {details.isExpired ? 'Lejárt' : 'Aktív meghívó'}
                  </Text>
                </View>
              </View>
              <View style={{ gap: 2 }}>
                <Text style={styles.heroDay}>{formatDayLabel(details.date)}</Text>
                <View style={styles.heroTimeRow}>
                  <Text style={styles.heroTime}>{pad2(details.hour)}:00</Text>
                  <Text style={styles.heroTimeEnd}>–{pad2(details.hour + 1)}:00</Text>
                </View>
                <Text style={styles.heroTitle} numberOfLines={1}>
                  {details.courtName}
                </Text>
              </View>
            </View>

            <View style={[styles.infoBody, { backgroundColor: palette.surfaceElevated }]}>
              <Text style={[styles.infoLine, { color: palette.textSecondary }]}>
                {details.centerName} · fizetés a helyszínen
              </Text>
              <Text style={[styles.infoLine, { color: palette.textSecondary }]}>
                <Text style={{ color: palette.text, fontFamily: Fonts.semibold }}>
                  ~{formatCurrency(perPerson)}/fő
                </Text>{' '}
                ({formatCurrency(details.totalPrice)}, {details.participantsCount} főre)
              </Text>
              <View style={styles.kpiRow}>
                <View style={styles.kpi}>
                  <View style={[styles.dot, { backgroundColor: palette.ownDot }]} />
                  <Text style={[styles.kpiValue, { color: palette.text }]}>
                    {details.goingCount}/{details.participantsCount}
                  </Text>
                  <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>jön</Text>
                </View>
                <View style={styles.kpi}>
                  <View style={[styles.dot, { backgroundColor: palette.freeDot }]} />
                  <Text style={[styles.kpiValue, { color: palette.text }]}>{details.checkedInCount}</Text>
                  <Text style={[styles.kpiLabel, { color: palette.textMuted }]}>már ott van</Text>
                </View>
              </View>
            </View>
          </View>

          {details.isExpired ? (
            <IOSBanner
              tone="warning"
              text="Ez a meghívó link lejárt (a foglalás véget ért vagy törölve lett)."
            />
          ) : (
            <IOSGroupedCard style={styles.rsvpCard}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {currentUser ? 'Ott leszel?' : 'Ott leszel? Fiók nem kell hozzá.'}
              </Text>

              {!currentUser ? (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>A neved</Text>
                  <TextInput
                    value={guestName}
                    onChangeText={setGuestName}
                    placeholder="Pl. Kovács Péter"
                    placeholderTextColor={palette.textMuted}
                    style={[
                      styles.input,
                      {
                        color: palette.text,
                        backgroundColor: palette.glassBgSubtle,
                        borderColor: palette.glassStroke,
                      },
                    ]}
                  />
                </View>
              ) : null}

              <View style={styles.btnRow}>
                <IOSButton
                  label="Jövök"
                  icon="checkmark-circle-outline"
                  variant="primary"
                  style={{ flex: 1 }}
                  disabled={submitting}
                  onPress={() => handleRsvp('going')}
                />
                <IOSButton
                  label="Nem jövök"
                  icon="close-circle-outline"
                  variant="secondary"
                  style={{ flex: 1 }}
                  disabled={submitting}
                  onPress={() => handleRsvp('not_going')}
                />
              </View>

              {details.canCheckInWindow ? (
                <IOSButton
                  label="Megérkeztem"
                  icon="navigate"
                  variant="accent"
                  fullWidth
                  onPress={() => {
                    if (!currentUser && guestName.trim().length < 2) {
                      setFeedback('Add meg a neved a vendég GPS check-in előtt.');
                      return;
                    }
                    setGpsModalOpen(true);
                  }}
                />
              ) : (
                <Text style={[styles.hint, { color: palette.textMuted }]}>
                  A „Megérkeztem” gomb kezdés előtt 15 perccel nyílik.
                </Text>
              )}
            </IOSGroupedCard>
          )}

          <View>
            <IOSSectionHeader title="Ki jön" />
            <IOSGroupedCard style={styles.listCard}>
              {details.participants.length === 0 ? (
                <Text style={[styles.hint, { color: palette.textMuted, textAlign: 'left' }]}>
                  Még senki nem válaszolt a meghívóra.
                </Text>
              ) : (
                details.participants.map((p, i) => {
                  const arrived = Boolean(p.checkedInAt);
                  const declined = !arrived && p.rsvpStatus === 'not_going';
                  const dotColor = arrived ? palette.freeDot : declined ? palette.bookedDot : palette.ownDot;
                  return (
                    <View
                      key={p.id}
                      style={[
                        styles.partRow,
                        i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                      ]}>
                      <Text
                        style={[styles.partName, { color: declined ? palette.textMuted : palette.text }]}
                        numberOfLines={1}>
                        {p.displayName}
                        <Text style={{ color: palette.textMuted }}>
                          {p.isOrganizer ? ' · szervező' : ''}
                        </Text>
                      </Text>
                      <View style={styles.partStatus}>
                        <View style={[styles.dot, { backgroundColor: dotColor }]} />
                        <Text style={[styles.partStatusText, { color: palette.textMuted }]}>
                          {arrived ? 'Ott van' : declined ? 'Nem jön' : 'Jön'}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </IOSGroupedCard>
          </View>

          <View style={styles.footerActions}>
            <IOSButton
              label={copied ? 'Másolva' : 'Link másolása'}
              icon={copied ? 'checkmark-outline' : 'copy-outline'}
              variant={copied ? 'primary' : 'secondary'}
              style={{ flex: 1 }}
              onPress={async () => {
                const url = buildInviteShareUrl(details.inviteToken);
                const ok = await copyTextToClipboard(url);
                if (ok) {
                  setCopied(true);
                  setFeedback('Meghívó link a vágólapra másolva!');
                } else {
                  setFeedback('Nem sikerült a másolás — próbáld újra.');
                }
              }}
            />
            <IOSButton
              label={currentUser ? 'Foglalásaim' : 'Bejelentkezés'}
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => router.replace(currentUser ? '/(tabs)/bookings' : '/(auth)/login')}
            />
          </View>
        </View>
      </ScrollView>

      <GpsCheckInModal
        visible={gpsModalOpen}
        courtName={details.courtName}
        dateKey={details.date}
        hour={details.hour}
        inviteToken={details.inviteToken}
        guestName={currentUser ? undefined : guestName.trim()}
        onClose={() => setGpsModalOpen(false)}
        onSuccess={(msg) => {
          setFeedback(msg);
          loadInvite();
        }}
      />

      {feedback ? (
        <View pointerEvents="box-none" style={[styles.toastAnchor, { top: topPad }]}>
          <View
            style={[
              styles.toastCard,
              getWebBlurStyle(18),
            ]}>
            <Ionicons name="checkmark-circle" size={20} color={Glow.icon} />
            <Text style={styles.toastText} numberOfLines={2}>
              {feedback}
            </Text>
            <Pressable
              onPress={() => setFeedback(null)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Értesítés bezárása">
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centerWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorCard: {
    padding: Space.xl,
    alignItems: 'center',
    gap: Space.sm,
    maxWidth: 420,
    width: '100%',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Space.lg,
  },
  container: {
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
    gap: Space.md,
  },
  eyebrow: {
    fontFamily: Fonts.regular,
    fontSize: 14,
    marginTop: Space.sm,
  },
  heroCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  heroBanner: {
    height: 250,
    padding: Space.lg,
    justifyContent: 'space-between',
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  glassChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(7, 11, 20, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  glassChipText: { fontFamily: Fonts.medium, fontSize: 12, color: '#FFFFFF' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  heroDay: { fontFamily: Fonts.medium, fontSize: 13, color: 'rgba(238, 242, 255, 0.8)' },
  heroTimeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  heroTime: {
    fontFamily: Fonts.serif,
    fontSize: 68,
    lineHeight: 70,
    color: '#FFFFFF',
    letterSpacing: -1.5,
  },
  heroTimeEnd: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    color: 'rgba(238, 242, 255, 0.7)',
    marginBottom: 11,
  },
  heroTitle: {
    fontFamily: Fonts.semibold,
    color: '#FFFFFF',
    fontSize: 18,
  },
  infoBody: {
    padding: Space.lg,
    gap: 4,
  },
  infoLine: { fontFamily: Fonts.regular, fontSize: 14 },
  kpiRow: {
    flexDirection: 'row',
    gap: Space.lg,
    marginTop: 8,
  },
  kpi: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kpiValue: { fontFamily: Fonts.semibold, fontSize: 14, fontVariant: ['tabular-nums'] },
  kpiLabel: { fontFamily: Fonts.regular, fontSize: 14 },
  rsvpCard: {
    padding: Space.lg,
    gap: Space.md,
  },
  cardTitle: { fontFamily: Fonts.medium, fontSize: 18 },
  hint: { fontFamily: Fonts.regular, fontSize: 12, textAlign: 'center' },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
  input: {
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 18,
    fontFamily: Fonts.regular,
    fontSize: 15,
  },
  btnRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
  listCard: {
    paddingHorizontal: Space.lg,
    paddingVertical: 4,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 12,
  },
  partName: { flex: 1, fontFamily: Fonts.medium, fontSize: 15 },
  partStatus: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  partStatusText: { fontFamily: Fonts.regular, fontSize: 13 },
  footerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  toastAnchor: {
    position: 'absolute',
    left: Space.md,
    right: Space.md,
    alignItems: 'center',
    zIndex: 50,
  },
  toastCard: {
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Space.md,
    paddingVertical: 12,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Glow.border,
    backgroundColor: 'rgba(10, 17, 34, 0.94)',
  },
  toastText: {
    flex: 1,
    flexShrink: 1,
    color: '#FFFFFF',
    fontFamily: Fonts.medium,
    fontSize: 13,
  },
});
