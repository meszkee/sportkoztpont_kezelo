import { Ionicons } from '@expo/vector-icons';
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

import { AccountManagement } from '@/components/AccountManagement';
import { ClosureModal } from '@/components/ClosureModal';
import { CourtFormModal } from '@/components/CourtFormModal';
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
  getSportAccent,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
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

  const [centerDraft, setCenterDraft] = useState<{
    name?: string;
    address?: string;
    lat?: string;
    lng?: string;
  }>({});
  const [rulesDraft, setRulesDraft] = useState<{
    noShowPenalty?: string;
    lateCancelPenalty?: string;
    attendanceBonus?: string;
    restrictionThreshold?: string;
    maxPoints?: string;
  }>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [centerFeedback, setCenterFeedback] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null);

  const [closuresOpen, setClosuresOpen] = useState(false);
  const [centerOpen, setCenterOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const [courtModalVisible, setCourtModalVisible] = useState(false);
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [closingCourt, setClosingCourt] = useState<Court | null>(null);

  const centerName = centerDraft.name ?? state.center.name;
  const centerAddress = centerDraft.address ?? state.center.address;
  const centerLat = centerDraft.lat ?? String(state.center.latitude);
  const centerLng = centerDraft.lng ?? String(state.center.longitude);
  const noShowPenalty = rulesDraft.noShowPenalty ?? String(state.scoringRules.noShowPenalty);
  const lateCancelPenalty =
    rulesDraft.lateCancelPenalty ?? String(state.scoringRules.lateCancelPenalty);
  const attendanceBonus = rulesDraft.attendanceBonus ?? String(state.scoringRules.attendanceBonus);
  const restrictionThreshold =
    rulesDraft.restrictionThreshold ?? String(state.scoringRules.restrictionThreshold);
  const maxPoints = rulesDraft.maxPoints ?? String(state.scoringRules.maxPoints);

  const setCenterName = (v: string) => setCenterDraft((d) => ({ ...d, name: v }));
  const setCenterAddress = (v: string) => setCenterDraft((d) => ({ ...d, address: v }));
  const setCenterLat = (v: string) => setCenterDraft((d) => ({ ...d, lat: v }));
  const setCenterLng = (v: string) => setCenterDraft((d) => ({ ...d, lng: v }));
  const setNoShowPenalty = (v: string) => setRulesDraft((d) => ({ ...d, noShowPenalty: v }));
  const setLateCancelPenalty = (v: string) =>
    setRulesDraft((d) => ({ ...d, lateCancelPenalty: v }));
  const setAttendanceBonus = (v: string) => setRulesDraft((d) => ({ ...d, attendanceBonus: v }));
  const setRestrictionThreshold = (v: string) =>
    setRulesDraft((d) => ({ ...d, restrictionThreshold: v }));
  const setMaxPoints = (v: string) => setRulesDraft((d) => ({ ...d, maxPoints: v }));

  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  if (currentUser?.role !== 'manager' || currentUser.isActive === false) {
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

  const activeCourts = state.courts.filter((c) => !c.isArchived);
  const activeBookingsCount = state.bookings.filter((b) => b.status === 'active').length;

  const handleLatChange = (text: string) => {
    const pairMatch = text.match(/^\s*(-?\d+(?:[.,]\d+)?)\s*[,;\s]+\s*(-?\d+(?:[.,]\d+)?)\s*$/);
    if (pairMatch) {
      setCenterDraft((d) => ({
        ...d,
        lat: pairMatch[1].replace(',', '.'),
        lng: pairMatch[2].replace(',', '.'),
      }));
      return;
    }
    setCenterLat(text);
  };

  const handleSaveCenter = async () => {
    setCenterFeedback(null);
    const latNum = Number(centerLat.trim().replace(',', '.'));
    const lngNum = Number(centerLng.trim().replace(',', '.'));
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      setCenterFeedback({
        tone: 'danger',
        text: 'Érvénytelen szélességi (Lat) érték. Használj pontot (pl. 46.0945397).',
      });
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      setCenterFeedback({
        tone: 'danger',
        text: 'Érvénytelen hosszúsági (Lng) érték. Használj pontot (pl. 19.6621480).',
      });
      return;
    }
    const res = await updateCenterSettings({
      name: centerName,
      address: centerAddress,
      latitude: latNum,
      longitude: lngNum,
    });
    if (res.ok) {
      setCenterDraft({});
      const msg = res.queuedOffline
        ? 'Sportközpont adatai mentve (offline sorba állítva).'
        : 'Sportközpont adatai és GPS-koordinátái mentve.';
      setFeedback(msg);
      setCenterFeedback({ tone: 'info', text: msg });
    } else {
      const errMsg = res.error ?? 'Hiba a mentéskor.';
      setFeedback(errMsg);
      setCenterFeedback({ tone: 'danger', text: errMsg });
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
      setRulesDraft({});
      setFeedback('Pontrendszer szabályai mentve.');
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
          {/* Clean Header */}
          <View style={styles.headerRow}>
            <Text style={[IOSType.largeTitle, { color: palette.text }]}>Pályakezelés</Text>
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

          {/* Flat 3-Column KPI Strip */}
          <IOSGroupedCard style={styles.kpiStrip}>
            <View style={styles.kpiCell}>
              <Text style={[IOSType.caption, { color: palette.textMuted }]}>Pályák</Text>
              <Text style={[styles.kpiVal, IOSType.tabular, { color: palette.text }]}>
                {activeCourts.length}
              </Text>
            </View>
            <View style={[styles.kpiDivider, { backgroundColor: palette.separator }]} />
            <View style={styles.kpiCell}>
              <Text style={[IOSType.caption, { color: palette.textMuted }]}>Lezárás</Text>
              <Text style={[styles.kpiVal, IOSType.tabular, { color: palette.text }]}>
                {state.closures.length}
              </Text>
            </View>
            <View style={[styles.kpiDivider, { backgroundColor: palette.separator }]} />
            <View style={styles.kpiCell}>
              <Text style={[IOSType.caption, { color: palette.textMuted }]}>Aktív foglalás</Text>
              <Text style={[styles.kpiVal, IOSType.tabular, { color: palette.primaryText }]}>
                {activeBookingsCount}
              </Text>
            </View>
          </IOSGroupedCard>

          {feedback ? <IOSBanner tone="info" icon="checkmark-circle" text={feedback} /> : null}

          {/* Courts List */}
          <View>
            <IOSSectionHeader title="Pályák" />
            <IOSGroupedCard>
              {activeCourts.map((court, idx) => {
                const rel = getRelatedCourtIds(court, activeCourts);
                const sportAccent = getSportAccent(court.sport, isDark);
                const hoursLabel = `${String(court.openHour).padStart(2, '0')}:00–${String(court.closeHour).padStart(2, '0')}:00`;
                const metaLine = `${SPORT_META[court.sport].label} · ${formatCurrency(court.hourlyRate)}/óra · ${hoursLabel}`;
                const relLabel = rel.parentCourt
                  ? `Részpálya · ${rel.parentCourt.name}`
                  : rel.childCourts.length > 0
                    ? `Osztható főterem · ${rel.childCourts.length} részpálya`
                    : null;

                return (
                  <React.Fragment key={court.id}>
                    {idx > 0 ? <IOSSeparator inset={Space.md} /> : null}
                    <View style={styles.courtRow}>
                      <View style={styles.courtHeader}>
                        <View
                          style={[styles.sportCircle, { backgroundColor: sportAccent.softBg }]}>
                          <SportIcon sport={court.sport} size={17} color={sportAccent.color} />
                        </View>
                        <View style={styles.courtInfo}>
                          <Text
                            style={[IOSType.headline, { color: palette.text }]}
                            numberOfLines={1}>
                            {court.name}
                          </Text>
                          <Text
                            style={[IOSType.caption, IOSType.tabular, { color: palette.textMuted }]}
                            numberOfLines={1}>
                            {metaLine}
                          </Text>
                          {relLabel ? (
                            <Text
                              style={[IOSType.caption, { color: palette.primaryText }]}
                              numberOfLines={1}>
                              {relLabel}
                            </Text>
                          ) : null}
                        </View>
                      </View>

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
                        <IOSButton
                          label="Lezárás"
                          icon="lock-closed-outline"
                          variant="secondary"
                          compact
                          style={styles.flexAction}
                          onPress={() => setClosingCourt(court)}
                        />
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
                  </React.Fragment>
                );
              })}
            </IOSGroupedCard>
          </View>

          {/* Secondary Settings as Collapsible Accordions */}
          <View style={styles.accordions}>
            <IOSSectionHeader title="Központ és fiókok" />

            <AccountManagement />

            {/* Closures Accordion */}
            <IOSGroupedCard>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: closuresOpen }}
                onPress={() => setClosuresOpen((v) => !v)}
                style={styles.accordionHeader}>
                <Ionicons name="lock-closed-outline" color={palette.primaryText} size={20} />
                <View style={styles.accordionTitleWrap}>
                  <Text style={[IOSType.headline, { color: palette.text }]}>Lezárások</Text>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                    {state.closures.length === 0 ? 'Nincs aktív' : `${state.closures.length} aktív`}
                  </Text>
                </View>
                <Ionicons
                  name={closuresOpen ? 'chevron-up' : 'chevron-down'}
                  color={palette.textMuted}
                  size={18}
                />
              </Pressable>

              {closuresOpen ? (
                <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator }}>
                  {state.closures.length === 0 ? (
                    <View style={styles.emptyInner}>
                      <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
                        Jelenleg nincs aktív pályalezárás.
                      </Text>
                    </View>
                  ) : (
                    state.closures.map((cl, idx) => {
                      const cName = state.courts.find((c) => c.id === cl.courtId)?.name ?? 'Pálya';
                      return (
                        <React.Fragment key={cl.id}>
                          {idx > 0 ? <IOSSeparator inset={Space.md} /> : null}
                          <View style={styles.closureRow}>
                            <View style={styles.closureBody}>
                              <Text style={[IOSType.callout, IOSType.tabular, { color: palette.text }]}>
                                {cName} · {cl.startDate} – {cl.endDate}
                              </Text>
                              <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                                {cl.reason}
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
                    })
                  )}
                </View>
              ) : null}
            </IOSGroupedCard>

            {/* Center Settings Accordion */}
            <IOSGroupedCard>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: centerOpen }}
                onPress={() => setCenterOpen((v) => !v)}
                style={styles.accordionHeader}>
                <Ionicons name="location-outline" color={palette.primaryText} size={20} />
                <View style={styles.accordionTitleWrap}>
                  <Text style={[IOSType.headline, { color: palette.text }]}>Sportközpont</Text>
                  <Text style={[IOSType.caption, { color: palette.textMuted }]} numberOfLines={1}>
                    {state.center.name}
                  </Text>
                </View>
                <Ionicons
                  name={centerOpen ? 'chevron-up' : 'chevron-down'}
                  color={palette.textMuted}
                  size={18}
                />
              </Pressable>

              {centerOpen ? (
                <View
                  style={[
                    styles.accordionBody,
                    { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                  ]}>
                  <View style={styles.fieldGroup}>
                    <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                      Sportközpont neve
                    </Text>
                    <View
                      style={[
                        styles.fieldBox,
                        { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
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
                        { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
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
                          { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
                        ]}>
                        <TextInput
                          value={centerLat}
                          onChangeText={handleLatChange}
                          keyboardType="decimal-pad"
                          placeholder="pl. 46.0945397"
                          placeholderTextColor={palette.textMuted}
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
                          { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
                        ]}>
                        <TextInput
                          value={centerLng}
                          onChangeText={setCenterLng}
                          keyboardType="decimal-pad"
                          placeholder="pl. 19.6621480"
                          placeholderTextColor={palette.textMuted}
                          style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                        />
                      </View>
                    </View>
                  </View>

                  {centerFeedback ? (
                    <IOSBanner
                      tone={centerFeedback.tone}
                      icon={centerFeedback.tone === 'info' ? 'checkmark-circle' : 'alert-circle'}
                      text={centerFeedback.text}
                    />
                  ) : null}

                  <IOSButton
                    label="Mentés"
                    icon="save-outline"
                    compact
                    fullWidth
                    onPress={handleSaveCenter}
                  />
                </View>
              ) : null}
            </IOSGroupedCard>

            {/* Scoring Rules Accordion */}
            <IOSGroupedCard>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: rulesOpen }}
                onPress={() => setRulesOpen((v) => !v)}
                style={styles.accordionHeader}>
                <Ionicons name="shield-checkmark-outline" color={palette.primaryText} size={20} />
                <View style={styles.accordionTitleWrap}>
                  <Text style={[IOSType.headline, { color: palette.text }]}>
                    Pontrendszer szabályai
                  </Text>
                  <Text style={[IOSType.caption, IOSType.tabular, { color: palette.textMuted }]}>
                    Küszöb {restrictionThreshold} pt · max {maxPoints} pt
                  </Text>
                </View>
                <Ionicons
                  name={rulesOpen ? 'chevron-up' : 'chevron-down'}
                  color={palette.textMuted}
                  size={18}
                />
              </Pressable>

              {rulesOpen ? (
                <View
                  style={[
                    styles.accordionBody,
                    { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.separator },
                  ]}>
                  <View style={styles.gpsRow}>
                    <View style={[styles.fieldGroup, { flex: 1 }]}>
                      <Text style={[styles.fieldLabel, { color: palette.textSecondary }]}>
                        No-show levonás (pt)
                      </Text>
                      <View
                        style={[
                          styles.fieldBox,
                          { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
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
                          { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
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
                          { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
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
                          { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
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
                      Maximális pontszám
                    </Text>
                    <View
                      style={[
                        styles.fieldBox,
                        { backgroundColor: palette.surfaceSubtle, borderColor: palette.separator },
                      ]}>
                      <TextInput
                        value={maxPoints}
                        onChangeText={setMaxPoints}
                        keyboardType="numeric"
                        style={[styles.fieldInput, IOSType.tabular, { color: palette.text }]}
                      />
                    </View>
                  </View>

                  <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                    Csak a jövőbeli eseményekre érvényes.
                  </Text>

                  <IOSButton
                    label="Pontszabályok mentése"
                    icon="shield-checkmark-outline"
                    compact
                    fullWidth
                    onPress={handleSaveScoringRules}
                  />
                </View>
              ) : null}
            </IOSGroupedCard>
          </View>
        </View>
      </ScrollView>

      <CourtFormModal
        visible={courtModalVisible}
        editingCourt={editingCourt}
        allCourts={activeCourts}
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
    paddingBottom: 120,
  },
  container: {
    maxWidth: 920,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  kpiStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: Space.sm,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  kpiVal: {
    fontSize: 20,
    fontWeight: '700',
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
  courtRow: {
    padding: Space.md,
    gap: 10,
  },
  courtHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  sportCircle: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  courtInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  flexAction: {
    flex: 1,
  },
  iconDeleteBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  accordions: {
    gap: Space.sm + 2,
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    padding: Space.md,
    minHeight: 56,
  },
  accordionTitleWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  accordionBody: {
    padding: Space.md,
    gap: Space.md,
  },
  emptyInner: {
    padding: Space.md,
    alignItems: 'center',
  },
  closureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Space.md,
    gap: Space.sm,
  },
  closureBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  fieldBox: {
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 42,
    justifyContent: 'center',
  },
  fieldInput: {
    fontSize: 15,
    minHeight: 38,
  },
  gpsRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
});
