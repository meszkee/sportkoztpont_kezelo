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
import { formatCurrency, formatHourRange } from '@/utils/bookingRules';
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
            <PalyaLogo size={24} color={isDark ? Glow.lavender : palette.primary} />
          </View>
          <IOSGroupedCard style={styles.heroCard}>
            <View style={styles.heroBanner}>
              <Image
                source={SPORT_IMAGES[details.sport]}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />
              <View style={styles.heroTop}>
                <View
                  style={[
                    styles.sportPill,
                    { backgroundColor: palette.darkGlassBg, borderColor: palette.darkGlassBorder },
                    getWebBlurStyle(12),
                  ]}>
                  <SportIcon sport={details.sport} size={13} color={palette.accent} />
                  <Text style={styles.sportText}>{SPORT_META[details.sport].label}</Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: details.isExpired ? palette.danger : palette.accent },
                  ]}>
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: details.isExpired ? '#FFFFFF' : palette.accentText },
                    ]}>
                    {details.isExpired ? 'Lejárt / Inaktív' : 'Meghívó aktív'}
                  </Text>
                </View>
              </View>
              <Text style={styles.heroTitle}>{details.courtName}</Text>
            </View>

            <View style={styles.infoBody}>
              <Text style={[IOSType.headline, { color: palette.text }]}>
                {details.date} • {formatHourRange(details.hour)}
              </Text>
              <Text style={[IOSType.subhead, { color: palette.textSecondary }]}>
                Szervező: <Text style={{ fontWeight: '700' }}>{details.organizerName}</Text> •{' '}
                {details.centerName}
              </Text>
              <Text style={[IOSType.footnote, IOSType.tabular, { color: palette.textMuted }]}>
                Helyszíni díj: {formatCurrency(details.totalPrice)} (~{formatCurrency(perPerson)}/fő,{' '}
                {details.participantsCount} főre tervezve)
              </Text>

              <View style={styles.kpiRow}>
                <View style={[styles.kpiChip, { backgroundColor: palette.ownBg }]}>
                  <Text style={[styles.kpiChipText, IOSType.tabular, { color: palette.ownText }]}>
                    Visszaigazolt: {details.goingCount} / {details.participantsCount} fő
                  </Text>
                </View>
                <View style={[styles.kpiChip, { backgroundColor: palette.freeBg }]}>
                  <Text style={[styles.kpiChipText, IOSType.tabular, { color: palette.freeText }]}>
                    Megérkezett: {details.checkedInCount} fő
                  </Text>
                </View>
              </View>
            </View>
          </IOSGroupedCard>

          {details.isExpired ? (
            <IOSBanner
              tone="warning"
              text="Ez a meghívó link lejárt (a foglalás véget ért vagy törölve lett)."
            />
          ) : (
            <IOSGroupedCard style={styles.rsvpCard}>
              <Text style={[IOSType.headline, { color: palette.text }]}>
                {currentUser
                  ? `Visszajelzés (${currentUser.name})`
                  : 'Vendég visszajelzés (fiók nélkül)'}
              </Text>

              {!currentUser ? (
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>
                    Teljes neved / Beceneved
                  </Text>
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
                  label="Megérkeztem (GPS check-in)"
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
                <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                  A „Megérkeztem” gomb a mérkőzés kezdése előtt 15 perccel aktiválódik.
                </Text>
              )}
            </IOSGroupedCard>
          )}

          <View>
            <IOSSectionHeader title="Résztvevői lista (élő)" />
            <IOSGroupedCard style={styles.listCard}>
              {details.participants.length === 0 ? (
                <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                  Még senki nem válaszolt a meghívóra.
                </Text>
              ) : (
                details.participants.map((p) => {
                  const arrived = Boolean(p.checkedInAt);
                  const declined = !arrived && p.rsvpStatus === 'not_going';
                  return (
                    <View key={p.id} style={styles.partRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[IOSType.callout, { color: palette.text, fontWeight: '600' }]}>
                          {p.displayName}
                          {p.isOrganizer ? ' (szervező)' : !p.isRegisteredUser ? ' (vendég)' : ''}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.partBadge,
                          {
                            backgroundColor: arrived
                              ? palette.freeBg
                              : declined
                                ? palette.bookedBg
                                : palette.ownBg,
                          },
                        ]}>
                        <Text
                          style={[
                            styles.partBadgeText,
                            {
                              color: arrived
                                ? palette.freeText
                                : declined
                                  ? palette.bookedText
                                  : palette.ownText,
                            },
                          ]}>
                          {arrived
                            ? 'Megérkezett'
                            : declined
                              ? 'Nem jön'
                              : 'Visszaigazolt'}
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
              label={copied ? 'Vágólapra másolva ✓' : 'Meghívó link másolása'}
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
              label={currentUser ? 'Vissza a Foglalásaimhoz' : 'Bejelentkezés'}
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
              {
                backgroundColor: palette.heroBg,
                borderColor: palette.accent,
              },
              getWebBlurStyle(18),
            ]}>
            <Ionicons name="checkmark-circle" size={20} color={palette.accent} />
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
  heroCard: {
    overflow: 'hidden',
  },
  heroBanner: {
    height: 112,
    padding: Space.md,
    justifyContent: 'space-between',
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sportText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
  },
  infoBody: {
    padding: Space.md,
    gap: 6,
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  kpiChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  kpiChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  rsvpCard: {
    padding: Space.md,
    gap: Space.sm,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  btnRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
  listCard: {
    padding: Space.md,
    gap: 10,
  },
  partRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  partBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  partBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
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
    borderWidth: 1.5,
  },
  toastText: {
    flex: 1,
    flexShrink: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
