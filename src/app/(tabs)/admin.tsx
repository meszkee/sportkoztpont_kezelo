import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { ClosureModal } from '@/components/ClosureModal';
import { CourtFormModal } from '@/components/CourtFormModal';
import { FadeSlideIn } from '@/components/glass/GlassPrimitives';
import { NightBackground } from '@/components/night/NightBackground';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import {
  Fonts,
  getGlassStyle,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
import { SPORT_IMAGES } from '@/constants/sportMedia';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import { formatCurrency, getRelatedCourtIds } from '@/utils/bookingRules';

export default function ManagerAdminScreen() {
  const { palette, isDark } = useAppPalette();
  const { width } = useWindowDimensions();
  const isCompact = width < 430;
  const {
    state,
    currentUser,
    updateCenterSettings,
    updateScoringRules,
    createCourt,
    updateCourt,
    getAffectedBookingsForCourtDeletion,
    deleteCourt,
    removeClosure,
  } = useAppStore();

  const [centerName, setCenterName] = useState(state.center.name);
  const [centerAddress, setCenterAddress] = useState(state.center.address);
  const [centerLat, setCenterLat] = useState(String(state.center.latitude));
  const [centerLng, setCenterLng] = useState(String(state.center.longitude));
  const [noShowPenalty, setNoShowPenalty] = useState(String(state.scoringRules.noShowPenalty));
  const [lateCancelPenalty, setLateCancelPenalty] = useState(
    String(state.scoringRules.lateCancelPenalty)
  );
  const [attendanceBonus, setAttendanceBonus] = useState(
    String(state.scoringRules.attendanceBonus)
  );
  const [restrictionThreshold, setRestrictionThreshold] = useState(
    String(state.scoringRules.restrictionThreshold)
  );
  const [maxPoints, setMaxPoints] = useState(String(state.scoringRules.maxPoints));
  const [feedback, setFeedback] = useState<string | null>(null);

  const [courtModalVisible, setCourtModalVisible] = useState(false);
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [closingCourt, setClosingCourt] = useState<Court | null>(null);

  useEffect(() => {
    setCenterName(state.center.name);
    setCenterAddress(state.center.address);
    setCenterLat(String(state.center.latitude));
    setCenterLng(String(state.center.longitude));
  }, [state.center]);

  useEffect(() => {
    setNoShowPenalty(String(state.scoringRules.noShowPenalty));
    setLateCancelPenalty(String(state.scoringRules.lateCancelPenalty));
    setAttendanceBonus(String(state.scoringRules.attendanceBonus));
    setRestrictionThreshold(String(state.scoringRules.restrictionThreshold));
    setMaxPoints(String(state.scoringRules.maxPoints));
  }, [state.scoringRules]);

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  if (currentUser?.role !== 'manager') {
    return (
      <View style={[styles.centerWrap, { backgroundColor: palette.canvas }]}>
        <IOSGroupedCard style={styles.lockCard}>
          <View style={[styles.lockIconCircle, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="lock-closed-outline" size={28} color={palette.primaryText} />
          </View>
          <Text style={[IOSType.headline, { color: palette.text }]}>
            Vezetői jogosultság szükséges
          </Text>
          <Text style={[styles.lockSub, { color: palette.textMuted }]}>
            A pályák és a sportközpont beállításait csak a Sportközpont vezető módosíthatja.
          </Text>
        </IOSGroupedCard>
      </View>
    );
  }

  const activeBookingsCount = state.bookings.filter((b) => b.status === 'active').length;

  const handleSaveCenter = async () => {
    const res = await updateCenterSettings({
      name: centerName,
      address: centerAddress,
      latitude: Number(centerLat),
      longitude: Number(centerLng),
    });
    if (res.ok) {
      setFeedback('Sportközpont adatai és GPS-koordinátái mentve.');
    } else {
      setFeedback(res.error ?? 'Hiba a mentéskor.');
    }
  };

  const handleSaveScoringRules = async () => {
    const res = await updateScoringRules({
      noShowPenalty: Number(noShowPenalty),
      lateCancelPenalty: Number(lateCancelPenalty),
      attendanceBonus: Number(attendanceBonus),
      restrictionThreshold: Number(restrictionThreshold),
      maxPoints: Number(maxPoints),
    });
    if (res.ok) {
      setFeedback('Pontrendszer szabályai mentve (csak a jövőbeli eseményekre érvényesek).');
    } else {
      setFeedback(res.error ?? 'Hiba a pontszabályok mentésekor.');
    }
  };

  const handleDeleteCourt = (court: Court) => {
    const affected = getAffectedBookingsForCourtDeletion(court.id);
    const msg =
      affected.length > 0
        ? `Figyelem! A(z) "${court.name}" törlésével ${affected.length} aktív foglalás is törlődik, az érintett játékosok értesítést kapnak (pontlevonás nélkül). Folytatod?`
        : `Biztosan törlöd a(z) "${court.name}" pályát?`;

    const doDelete = async () => {
      const res = await deleteCourt(court.id);
      if (res.ok) {
        setFeedback(`"${court.name}" törölve (${res.data?.cancelledCount ?? 0} foglalás értesítve).`);
      } else if (res.error) {
        setFeedback(res.error);
      }
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(msg)) doDelete();
      return;
    }

    Alert.alert('Pálya törlése', msg, [
      { text: 'Mégsem', style: 'cancel' },
      { text: 'Törlés', style: 'destructive', onPress: doDelete },
    ]);
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.canvas }]}>
      {isDark ? <NightBackground /> : null}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: isCompact ? 12 : Space.lg },
        ]}>
        <View style={styles.container}>
          <View style={styles.headerRow}>
            <Text style={[styles.pageTitle, { color: palette.text }]}>Pályakezelés</Text>
            <IOSButton
              label="Új pálya"
              icon="add"
              variant="primary"
              compact
              onPress={() => {
                setEditingCourt(null);
                setCourtModalVisible(true);
              }}
            />
          </View>

          <FadeSlideIn duration={300}>
            <View style={styles.kpiRow}>
              {[
                { value: state.courts.length, label: 'pálya' },
                { value: state.closures.length, label: 'lezárás' },
                { value: activeBookingsCount, label: 'aktív foglalás' },
              ].map((k) => (
                <View key={k.label} style={[styles.kpiTile, getGlassStyle(isDark, 'regular')]}>
                  <Text style={[styles.kpiValue, { color: palette.text }]}>{k.value}</Text>
                  <Text style={[styles.kpiLabel, { color: palette.textMuted }]} numberOfLines={1}>
                    {k.label}
                  </Text>
                </View>
              ))}
            </View>
          </FadeSlideIn>

          {feedback ? <IOSBanner tone="info" icon="checkmark-circle" text={feedback} /> : null}

          {/* Courts List */}
          <View>
            <IOSSectionHeader title="Pályák" />
            <IOSGroupedCard>
              {state.courts.map((court, idx) => {
                const rel = getRelatedCourtIds(court, state.courts);
                const relText = rel.parentCourt
                  ? `Részpálya · ${rel.parentCourt.name}`
                  : rel.childCourts.length > 0
                    ? `Osztható: ${rel.childCourts.map((c) => c.name.replace(/^.*–\s*/, '')).join(', ')}`
                    : null;
                const iconBtn = (
                  icon: keyof typeof Ionicons.glyphMap,
                  label: string,
                  onPress: () => void,
                  color: string = palette.textSecondary
                ) => (
                  <Pressable
                    onPress={onPress}
                    accessibilityRole="button"
                    accessibilityLabel={`${court.name}: ${label}`}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.iconBtn,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassBorder },
                      pressed && { opacity: 0.7 },
                    ]}>
                    <Ionicons name={icon} size={17} color={color} />
                  </Pressable>
                );
                return (
                  <React.Fragment key={court.id}>
                    {idx > 0 ? <IOSSeparator inset={Space.md} /> : null}
                    <FadeSlideIn delay={Math.min(idx * 45, 220)} duration={300} distance={10}>
                      <View style={styles.courtRow}>
                        <Image source={SPORT_IMAGES[court.sport]} style={styles.thumb} contentFit="cover" />
                        <View style={styles.courtInfo}>
                          <Text style={[styles.courtName, { color: palette.text }]} numberOfLines={1}>
                            {court.name}
                          </Text>
                          <Text style={[styles.courtMeta, { color: palette.textMuted }]} numberOfLines={1}>
                            {SPORT_META[court.sport].label} · {formatCurrency(court.hourlyRate)}/óra ·{' '}
                            {String(court.openHour).padStart(2, '0')}–{String(court.closeHour).padStart(2, '0')}
                          </Text>
                          {relText ? (
                            <Text style={[styles.courtMeta, { color: palette.textMuted }]} numberOfLines={1}>
                              {relText}
                            </Text>
                          ) : null}
                        </View>
                        <View style={styles.iconRow}>
                          {iconBtn('create-outline', 'szerkesztés', () => {
                            setEditingCourt(court);
                            setCourtModalVisible(true);
                          })}
                          {iconBtn('lock-closed-outline', 'lezárás', () => setClosingCourt(court))}
                          {iconBtn('trash-outline', 'törlés', () => handleDeleteCourt(court), palette.dangerText)}
                        </View>
                      </View>
                    </FadeSlideIn>
                  </React.Fragment>
                );
              })}
            </IOSGroupedCard>
          </View>

          {/* Active Closures */}
          <View>
            <IOSSectionHeader title="Lezárások" />
            {state.closures.length === 0 ? (
              <IOSGroupedCard style={styles.emptyCard}>
                <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                  Jelenleg nincs aktív pályalezárás.
                </Text>
              </IOSGroupedCard>
            ) : (
              <IOSGroupedCard>
                {state.closures.map((cl, idx) => {
                  const cName = state.courts.find((c) => c.id === cl.courtId)?.name ?? 'Pálya';
                  return (
                    <React.Fragment key={cl.id}>
                      {idx > 0 ? <IOSSeparator inset={Space.lg} /> : null}
                      <View style={styles.closureRow}>
                        <View style={[styles.closureIcon, { backgroundColor: palette.glassBgSubtle }]}>
                          <Ionicons name="lock-closed-outline" size={16} color={palette.textSecondary} />
                        </View>
                        <View style={styles.closureBody}>
                          <Text style={[styles.courtName, { color: palette.text }]} numberOfLines={1}>
                            {cName}
                          </Text>
                          <Text style={[styles.courtMeta, IOSType.tabular, { color: palette.textMuted }]}>
                            {cl.startDate.slice(5).replace('-', '.')}. – {cl.endDate.slice(5).replace('-', '.')}. · {cl.reason}
                          </Text>
                        </View>
                        <IOSButton
                          label="Feloldás"
                          variant="secondary"
                          compact
                          onPress={async () => {
                            await removeClosure(cl.id);
                            setFeedback(`${cName} lezárása feloldva.`);
                          }}
                        />
                      </View>
                    </React.Fragment>
                  );
                })}
              </IOSGroupedCard>
            )}
          </View>

          {/* Sport Center Settings (US-11) — Stacked Mobile-First Fields */}
          <View style={styles.centerSection}>
            <IOSSectionHeader title="Sportközpont" />
            <IOSGroupedCard style={styles.settingsCard}>
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  Sportközpont neve
                </Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                  ]}>
                  <TextInput
                    value={centerName}
                    onChangeText={setCenterName}
                    placeholder="Sportközpont neve"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.fieldInput, { color: palette.text }]}
                  />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>Cím</Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                  ]}>
                  <TextInput
                    value={centerAddress}
                    onChangeText={setCenterAddress}
                    placeholder="Város, utca, házszám"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.fieldInput, { color: palette.text }]}
                  />
                </View>
              </View>

              <View style={styles.gpsRow}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Szélesség (Lat)
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <TextInput
                      value={centerLat}
                      onChangeText={setCenterLat}
                      keyboardType="numeric"
                      style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>
                </View>

                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Hosszúság (Lng)
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <TextInput
                      value={centerLng}
                      onChangeText={setCenterLng}
                      keyboardType="numeric"
                      style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>
                </View>
              </View>
            </IOSGroupedCard>

            <IOSButton
              label="Központ adatainak mentése"
              variant="secondary"
              fullWidth
              onPress={handleSaveCenter}
            />
          </View>

          {/* Scoring Rules Configuration (US-14 / AGI-40) */}
          <View style={styles.centerSection}>
            <IOSSectionHeader title="Pontrendszer" />
            <IOSGroupedCard style={styles.settingsCard}>
              <IOSBanner
                tone="info"
                icon="information-circle-outline"
                text="A módosítás csak a mentés utáni eseményekre érvényes, a korábbi pontnapló nem változik."
              />

              <View style={styles.gpsRow}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    No-show levonás (pt)
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <TextInput
                      value={noShowPenalty}
                      onChangeText={setNoShowPenalty}
                      keyboardType="numeric"
                      style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>
                </View>

                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Késői lemondás (pt)
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <TextInput
                      value={lateCancelPenalty}
                      onChangeText={setLateCancelPenalty}
                      keyboardType="numeric"
                      style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.gpsRow}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Megjelenési bónusz (+pt)
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <TextInput
                      value={attendanceBonus}
                      onChangeText={setAttendanceBonus}
                      keyboardType="numeric"
                      style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>
                </View>

                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                    Korlátozási küszöb (pt)
                  </Text>
                  <View
                    style={[
                      styles.fieldBox,
                      { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                    ]}>
                    <TextInput
                      value={restrictionThreshold}
                      onChangeText={setRestrictionThreshold}
                      keyboardType="numeric"
                      style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                  Maximális pontszám (plafon)
                </Text>
                <View
                  style={[
                    styles.fieldBox,
                    { backgroundColor: palette.glassBgSubtle, borderColor: palette.glassStroke },
                  ]}>
                  <TextInput
                    value={maxPoints}
                    onChangeText={setMaxPoints}
                    keyboardType="numeric"
                    style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>
              </View>
            </IOSGroupedCard>

            <IOSButton
              label="Pontszabályok mentése"
              variant="secondary"
              fullWidth
              onPress={handleSaveScoringRules}
            />
          </View>
        </View>
      </ScrollView>

      <CourtFormModal
        visible={courtModalVisible}
        editingCourt={editingCourt}
        allCourts={state.courts}
        onClose={() => setCourtModalVisible(false)}
        onSave={async (input) => {
          const res = editingCourt
            ? await updateCourt(editingCourt.id, input)
            : await createCourt(input);
          if (res.ok) {
            setFeedback(
              editingCourt ? `"${input.name}" frissítve.` : `"${input.name}" hozzáadva.`
            );
          }
          return res;
        }}
      />

      <ClosureModal
        visible={closingCourt !== null}
        court={closingCourt}
        onClose={() => setClosingCourt(null)}
        onClosed={(msg) => setFeedback(msg)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingVertical: Space.lg,
    paddingBottom: Space.xxl,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.xl,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Space.xl,
  },
  lockCard: {
    padding: Space.xxl,
    alignItems: 'center',
    gap: Space.sm,
    maxWidth: 360,
  },
  lockIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Space.xs,
  },
  lockSub: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  pageTitle: {
    fontFamily: Fonts.light,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiTile: {
    flex: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Space.md,
    paddingVertical: Space.md,
  },
  kpiValue: { fontFamily: Fonts.serif, fontSize: 40, lineHeight: 44 },
  kpiLabel: { fontFamily: Fonts.regular, fontSize: 13 },
  courtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
  },
  thumb: { width: 44, height: 44, borderRadius: 12 },
  courtInfo: {
    flex: 1,
    gap: 1,
  },
  courtName: { fontFamily: Fonts.semibold, fontSize: 15 },
  courtMeta: { fontFamily: Fonts.regular, fontSize: 12 },
  iconRow: { flexDirection: 'row', gap: 4 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    padding: Space.lg,
    alignItems: 'center',
  },
  closureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Space.md,
    gap: Space.md,
  },
  closureIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closureBody: {
    flex: 1,
    gap: 2,
  },
  centerSection: {
    gap: Space.md,
  },
  settingsCard: {
    padding: Space.md,
    gap: Space.md,
  },
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontFamily: Fonts.medium,
    fontSize: 12,
    paddingHorizontal: 4,
  },
  fieldBox: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: 'center',
  },
  fieldInput: {
    fontFamily: Fonts.regular,
    fontSize: 15,
    minHeight: 40,
  },
  gpsRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
});
