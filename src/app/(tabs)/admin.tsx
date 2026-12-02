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
import { AnimatedPressable, FadeSlideIn } from '@/components/glass/GlassPrimitives';
import { NightBackground } from '@/components/night/NightBackground';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  getHeroScrimStyle,
  getSportAccent,
  getWebBlurStyle,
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
          {/* Stadium Operations Hero Card */}
          <FadeSlideIn duration={340}>
            <View style={[styles.opsHero, { borderColor: palette.heroBorder }]}>
              <Image
                source={SPORT_IMAGES.egyeb}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              <View style={[StyleSheet.absoluteFill, getHeroScrimStyle()]} />

              <View style={styles.opsTop}>
                <View style={styles.titleWrap}>
                  <Text style={styles.opsTitle}>Pályakezelés</Text>
                </View>
                <IOSButton
                  label="Új pálya"
                  icon="add"
                  variant="accent"
                  compact
                  onPress={() => {
                    setEditingCourt(null);
                    setCourtModalVisible(true);
                  }}
                />
              </View>

              <View style={styles.opsKpiRow}>
                <View
                  style={[
                    styles.opsKpiGlass,
                    { backgroundColor: palette.darkGlassBg, borderColor: palette.darkGlassBorder },
                    getWebBlurStyle(14),
                  ]}>
                  <Text style={styles.opsKpiLabel} numberOfLines={1}>
                    Pályák
                  </Text>
                  <Text style={[styles.opsKpiVal, IOSType.tabular]}>{state.courts.length}</Text>
                </View>
                <View
                  style={[
                    styles.opsKpiGlass,
                    { backgroundColor: palette.darkGlassBg, borderColor: palette.darkGlassBorder },
                    getWebBlurStyle(14),
                  ]}>
                  <Text style={styles.opsKpiLabel} numberOfLines={1}>
                    Lezárás
                  </Text>
                  <Text style={[styles.opsKpiVal, IOSType.tabular]}>{state.closures.length}</Text>
                </View>
                <View
                  style={[
                    styles.opsKpiGlass,
                    { backgroundColor: palette.darkGlassBg, borderColor: palette.darkGlassBorder },
                    getWebBlurStyle(14),
                  ]}>
                  <Text style={styles.opsKpiLabel} numberOfLines={1}>
                    Foglalás
                  </Text>
                  <Text style={[styles.opsKpiVal, IOSType.tabular, { color: palette.accent }]}>
                    {activeBookingsCount}
                  </Text>
                </View>
              </View>
            </View>
          </FadeSlideIn>

          {feedback ? <IOSBanner tone="info" icon="checkmark-circle" text={feedback} /> : null}

          {/* Courts List */}
          <View>
            <IOSSectionHeader title="Pályák" />
            <IOSGroupedCard>
              {state.courts.map((court, idx) => {
                const rel = getRelatedCourtIds(court, state.courts);
                const sportAccent = getSportAccent(court.sport, isDark);
                return (
                  <React.Fragment key={court.id}>
                    {idx > 0 ? <IOSSeparator inset={Space.lg} /> : null}
                    <FadeSlideIn delay={Math.min(idx * 45, 220)} duration={320} distance={10}>
                      <View style={styles.courtRow}>
                        <View style={styles.courtHeader}>
                          <View style={styles.thumbWrap}>
                            <Image
                              source={SPORT_IMAGES[court.sport]}
                              style={StyleSheet.absoluteFill}
                              contentFit="cover"
                            />
                            <View style={[styles.thumbBadge, { backgroundColor: sportAccent.color }]}>
                              <SportIcon sport={court.sport} size={11} color="#FFFFFF" />
                            </View>
                          </View>
                          <View style={styles.courtInfo}>
                            <Text style={[IOSType.headline, { color: palette.text }]}>
                              {court.name}
                            </Text>
                            <View style={styles.metaChips}>
                              <View style={[styles.metaChip, { backgroundColor: sportAccent.softBg }]}>
                                <Text style={[styles.metaChipText, { color: sportAccent.color }]}>
                                  {SPORT_META[court.sport].label}
                                </Text>
                              </View>
                              <View style={[styles.metaChip, { backgroundColor: palette.glassBgSubtle }]}>
                                <Text style={[styles.metaChipText, IOSType.tabular, { color: palette.text }]}>
                                  {formatCurrency(court.hourlyRate)}/óra
                                </Text>
                              </View>
                              <View style={[styles.metaChip, { backgroundColor: palette.glassBgSubtle }]}>
                                <Text style={[styles.metaChipText, IOSType.tabular, { color: palette.textMuted }]}>
                                  {String(court.openHour).padStart(2, '0')}:00–
                                  {String(court.closeHour).padStart(2, '0')}:00
                                </Text>
                              </View>
                            </View>
                          </View>
                        </View>

                        {rel.parentCourt || rel.childCourts.length > 0 ? (
                          <View style={[styles.relBadge, { backgroundColor: palette.primarySoft }]}>
                            <Ionicons name="git-branch-outline" size={14} color={palette.primaryText} />
                            <Text style={[styles.relText, { color: palette.primaryText }]}>
                              {rel.parentCourt
                                ? `Részpálya → ${rel.parentCourt.name}`
                                : `Osztható főterem (${rel.childCourts.map((c) => c.name).join(', ')})`}
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.cardActions}>
                          <IOSButton
                            label="Szerkesztés"
                            icon="create-outline"
                            variant="secondary"
                            compact
                            style={styles.flexAction}
                            onPress={() => {
                              setEditingCourt(court);
                              setCourtModalVisible(true);
                            }}
                          />
                          <AnimatedPressable
                            onPress={() => setClosingCourt(court)}
                            accessibilityRole="button"
                            containerStyle={styles.flexAction}
                            style={[
                              styles.closeCourtBtn,
                              {
                                backgroundColor: palette.warningSoft,
                                borderColor: palette.closedBorder,
                                borderWidth: 1,
                              },
                            ]}>
                            <Ionicons name="lock-closed-outline" size={16} color={palette.closedText} />
                            <Text style={[styles.closeCourtText, { color: palette.closedText }]}>
                              Lezárás
                            </Text>
                          </AnimatedPressable>
                          <Pressable
                            onPress={() => handleDeleteCourt(court)}
                            accessibilityRole="button"
                            accessibilityLabel={`${court.name} törlése`}
                            hitSlop={4}
                            style={({ pressed }) => [
                              styles.iconDeleteBtn,
                              {
                                backgroundColor: palette.dangerSoft,
                                opacity: pressed ? 0.72 : 1,
                              },
                            ]}>
                            <Ionicons name="trash-outline" size={17} color={palette.dangerText} />
                          </Pressable>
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
                        <View style={[styles.closureIcon, { backgroundColor: palette.warningSoft }]}>
                          <Ionicons name="lock-closed" size={16} color={palette.closedText} />
                        </View>
                        <View style={styles.closureBody}>
                          <Text style={[IOSType.callout, IOSType.tabular, { color: palette.text }]}>
                            {cName} • {cl.startDate} – {cl.endDate}
                          </Text>
                          <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                            Indok: {cl.reason}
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
              label="Központ adatok mentése"
              icon="save-outline"
              fullWidth
              onPress={handleSaveCenter}
            />
          </View>

          {/* Scoring Rules Configuration (US-14 / AGI-40) */}
          <View style={styles.centerSection}>
            <IOSSectionHeader title="Pontrendszer szabályai (US-14)" />
            <IOSGroupedCard style={styles.settingsCard}>
              <IOSBanner
                tone="info"
                icon="information-circle-outline"
                text="A módosított pontszabályok csak a mentés utáni foglalásokra és eseményekre érvényesülnek; a korábbi pontnapló-bejegyzések változatlanok maradnak."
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
              icon="shield-checkmark-outline"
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
  opsHero: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    padding: Space.md,
    gap: Space.md,
  },
  opsTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Space.sm,
    flexWrap: 'wrap',
  },
  titleWrap: {
    flex: 1,
    minWidth: 180,
    gap: 3,
  },
  opsTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  opsSubtitle: {
    color: 'rgba(255, 255, 255, 0.80)',
    fontSize: 13,
    fontWeight: '500',
  },
  opsKpiRow: {
    flexDirection: 'row',
    gap: 8,
  },
  opsKpiGlass: {
    flex: 1,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 2,
  },
  opsKpiLabel: {
    color: 'rgba(255, 255, 255, 0.74)',
    fontSize: 11,
    fontWeight: '600',
  },
  opsKpiVal: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  courtRow: {
    padding: Space.md,
    gap: Space.md,
  },
  courtHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  thumbWrap: {
    width: 54,
    height: 54,
    borderRadius: Radius.md,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: 4,
  },
  thumbBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courtInfo: {
    flex: 1,
    gap: 6,
  },
  metaChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  metaChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  relBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    alignSelf: 'flex-start',
  },
  relText: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  flexAction: {
    flex: 1,
  },
  closeCourtBtn: {
    minHeight: 38,
    borderRadius: Radius.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Space.md,
  },
  closeCourtText: {
    fontSize: 13,
    fontWeight: '700',
  },
  iconDeleteBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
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
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 2,
  },
  fieldBox: {
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  fieldInput: {
    fontSize: 15,
    minHeight: 40,
  },
  gpsRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
});
