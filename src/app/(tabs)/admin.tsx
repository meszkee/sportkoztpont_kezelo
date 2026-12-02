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
  View,
} from 'react-native';

import { ClosureModal } from '@/components/ClosureModal';
import { CourtFormModal } from '@/components/CourtFormModal';
import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
  SplitTitle,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import { FLOATING_TAB_BAR_SPACE, IOSType, Radius, Space, SPORT_META } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { Court } from '@/types/domain';
import { formatCurrency, getRelatedCourtIds } from '@/utils/bookingRules';

export default function ManagerAdminScreen() {
  const { palette } = useAppPalette();
  const {
    state,
    currentUser,
    updateCenterSettings,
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
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(null), 4000);
    return () => clearTimeout(t);
  }, [feedback]);

  if (currentUser?.role !== 'manager') {
    return (
      <View style={[styles.centerWrap, { backgroundColor: palette.canvas }]}>
        <IOSGroupedCard style={styles.lockCard}>
          <View style={[styles.lockIconCircle, { backgroundColor: palette.surfaceSubtle }]}>
            <Ionicons name="lock-closed-outline" size={28} color={palette.textMuted} />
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
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.canvas }]}
      contentContainerStyle={styles.scrollContent}>
      <View style={styles.container}>
        <View style={styles.topRow}>
          <View style={styles.titleWrap}>
            <SplitTitle size={32} parts={['Pályák ', { bold: 'kezelése' }]} />
            <Text style={[IOSType.subhead, { color: palette.textMuted }]}>
              Pályák, árak, lezárások és osztható termek kezelése
            </Text>
          </View>
          <IOSButton
            label="Új pálya"
            icon="add"
            compact
            onPress={() => {
              setEditingCourt(null);
              setCourtModalVisible(true);
            }}
          />
        </View>

        {feedback ? <IOSBanner tone="info" icon="checkmark-circle" text={feedback} /> : null}

        {/* Courts List */}
        <View>
          <IOSSectionHeader title="Pályák" rightLabel={`${state.courts.length} db`} />
          <IOSGroupedCard>
            {state.courts.map((court, idx) => {
              const rel = getRelatedCourtIds(court, state.courts);
              return (
                <React.Fragment key={court.id}>
                  {idx > 0 ? <IOSSeparator inset={Space.lg} /> : null}
                  <View style={styles.courtRow}>
                    <View style={styles.courtHeader}>
                      <View style={[styles.iconBox, { backgroundColor: palette.primarySoft }]}>
                        <SportIcon sport={court.sport} size={18} color={palette.primary} />
                      </View>
                      <View style={styles.courtInfo}>
                        <Text style={[IOSType.headline, { color: palette.text }]}>
                          {court.name}
                        </Text>
                        <Text
                          style={[
                            IOSType.footnote,
                            IOSType.tabular,
                            { color: palette.textMuted },
                          ]}>
                          {SPORT_META[court.sport].label} • {formatCurrency(court.hourlyRate)}/óra •{' '}
                          {String(court.openHour).padStart(2, '0')}:00–
                          {String(court.closeHour).padStart(2, '0')}:00
                        </Text>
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
                      <Pressable
                        onPress={() => setClosingCourt(court)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.closeCourtBtn,
                          {
                            backgroundColor: palette.warningSoft,
                            opacity: pressed ? 0.72 : 1,
                          },
                        ]}>
                        <Ionicons name="lock-closed-outline" size={16} color={palette.closedText} />
                        <Text style={[styles.closeCourtText, { color: palette.closedText }]}>
                          Lezárás
                        </Text>
                      </Pressable>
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

        {/* Active Closures */}
        <View>
          <IOSSectionHeader
            title="Időszakos lezárások"
            rightLabel={`${state.closures.length} aktív`}
          />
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

        {/* Sport Center Settings (US-11) */}
        <View style={styles.centerSection}>
          <IOSSectionHeader title="Sportközpont adatai és GPS" />
          <IOSGroupedCard>
            <View style={styles.formRow}>
              <Text style={[styles.formLabel, { color: palette.text }]}>Név</Text>
              <TextInput
                value={centerName}
                onChangeText={setCenterName}
                placeholder="Sportközpont neve"
                placeholderTextColor={palette.textMuted}
                style={[styles.formInput, { color: palette.text }]}
              />
            </View>
            <IOSSeparator inset={Space.lg} />
            <View style={styles.formRow}>
              <Text style={[styles.formLabel, { color: palette.text }]}>Cím</Text>
              <TextInput
                value={centerAddress}
                onChangeText={setCenterAddress}
                placeholder="Város, utca, házszám"
                placeholderTextColor={palette.textMuted}
                style={[styles.formInput, { color: palette.text }]}
              />
            </View>
            <IOSSeparator inset={Space.lg} />
            <View style={styles.formRow}>
              <Text style={[styles.formLabel, { color: palette.text }]}>Szélesség</Text>
              <TextInput
                value={centerLat}
                onChangeText={setCenterLat}
                keyboardType="numeric"
                style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
              />
            </View>
            <IOSSeparator inset={Space.lg} />
            <View style={styles.formRow}>
              <Text style={[styles.formLabel, { color: palette.text }]}>Hosszúság</Text>
              <TextInput
                value={centerLng}
                onChangeText={setCenterLng}
                keyboardType="numeric"
                style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
              />
            </View>
          </IOSGroupedCard>

          <IOSButton
            label="Központ adatok mentése"
            fullWidth
            onPress={handleSaveCenter}
          />
        </View>
      </View>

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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    padding: Space.lg,
    paddingBottom: FLOATING_TAB_BAR_SPACE,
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Space.md,
    flexWrap: 'wrap',
  },
  titleWrap: {
    flex: 1,
    minWidth: 200,
    gap: 2,
  },
  courtRow: {
    padding: Space.lg,
    gap: Space.md,
  },
  courtHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courtInfo: {
    flex: 1,
    gap: 2,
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
    fontWeight: '600',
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
    flex: 1,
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
    fontWeight: '600',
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
    padding: Space.lg,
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
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: Space.lg,
    gap: Space.md,
  },
  formLabel: {
    width: 84,
    fontSize: 15,
    fontWeight: '500',
  },
  formInput: {
    flex: 1,
    fontSize: 15,
    minHeight: 44,
  },
});
