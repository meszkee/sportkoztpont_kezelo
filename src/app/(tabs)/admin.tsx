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
import { SportIcon } from '@/components/SportIcon';
import { Radius, Space, SPORT_META } from '@/constants/designSystem';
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
        <Ionicons name="lock-closed-outline" size={36} color={palette.textMuted} />
        <Text style={[styles.lockTitle, { color: palette.text }]}>
          Vezetői jogosultság szükséges
        </Text>
        <Text style={[styles.lockSub, { color: palette.textMuted }]}>
          A pályák és a sportközpont beállításait csak a Sportközpont vezető módosíthatja.
        </Text>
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
          <View>
            <Text style={[styles.pageTitle, { color: palette.text }]}>
              Pályák és Sportközpont kezelése
            </Text>
            <Text style={[styles.pageSub, { color: palette.textMuted }]}>
              US-11 • US-12: Pályák, árak, lezárások és osztható termek
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setEditingCourt(null);
              setCourtModalVisible(true);
            }}
            style={[styles.addBtn, { backgroundColor: palette.primary }]}>
            <Ionicons name="add" size={18} color={palette.onPrimary} />
            <Text style={[styles.addBtnText, { color: palette.onPrimary }]}>Új pálya</Text>
          </Pressable>
        </View>

        {feedback && (
          <View style={[styles.feedbackBanner, { backgroundColor: palette.primarySoft }]}>
            <Ionicons name="checkmark-circle" size={18} color={palette.primaryText} />
            <Text style={[styles.feedbackText, { color: palette.primaryText }]}>{feedback}</Text>
          </View>
        )}

        {/* Courts List */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Pályák ({state.courts.length})
          </Text>
          <View style={styles.list}>
            {state.courts.map((court) => {
              const rel = getRelatedCourtIds(court, state.courts);
              return (
                <View
                  key={court.id}
                  style={[
                    styles.card,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}>
                  <View style={styles.cardHeader}>
                    <View style={styles.courtTitleRow}>
                      <View style={[styles.iconBox, { backgroundColor: palette.surfaceSubtle }]}>
                        <SportIcon sport={court.sport} size={18} color={palette.primaryText} />
                      </View>
                      <View style={styles.courtInfo}>
                        <Text style={[styles.courtName, { color: palette.text }]}>
                          {court.name}
                        </Text>
                        <Text style={[styles.courtMeta, { color: palette.textMuted }]}>
                          {SPORT_META[court.sport].label} • {formatCurrency(court.hourlyRate)}/óra •{' '}
                          {String(court.openHour).padStart(2, '0')}:00–
                          {String(court.closeHour).padStart(2, '0')}:00
                        </Text>
                      </View>
                    </View>
                  </View>

                  {(rel.parentCourt || rel.childCourts.length > 0) && (
                    <View
                      style={[
                        styles.relBadge,
                        { backgroundColor: palette.primarySoft },
                      ]}>
                      <Ionicons name="git-branch-outline" size={14} color={palette.primaryText} />
                      <Text style={[styles.relText, { color: palette.primaryText }]}>
                        {rel.parentCourt
                          ? `Részpálya → ${rel.parentCourt.name}`
                          : `Osztható főterem (${rel.childCourts.map((c) => c.name).join(', ')})`}
                      </Text>
                    </View>
                  )}

                  <View style={styles.cardActions}>
                    <Pressable
                      onPress={() => {
                        setEditingCourt(court);
                        setCourtModalVisible(true);
                      }}
                      style={[styles.actionBtn, { borderColor: palette.border }]}>
                      <Ionicons name="create-outline" size={16} color={palette.text} />
                      <Text style={[styles.actionBtnText, { color: palette.text }]}>
                        Szerkesztés
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setClosingCourt(court)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: palette.closedBg, borderColor: palette.closedBorder },
                      ]}>
                      <Ionicons name="lock-closed-outline" size={16} color={palette.closedText} />
                      <Text style={[styles.actionBtnText, { color: palette.closedText }]}>
                        Lezárás
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleDeleteCourt(court)}
                      accessibilityLabel={`${court.name} törlése`}
                      style={[styles.iconDeleteBtn, { borderColor: palette.border }]}>
                      <Ionicons name="trash-outline" size={16} color={palette.danger} />
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        {/* Active Closures */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Időszakos lezárások ({state.closures.length})
          </Text>
          {state.closures.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}>
              <Text style={[styles.emptyText, { color: palette.textMuted }]}>
                Jelenleg nincs aktív pályalezárás.
              </Text>
            </View>
          ) : (
            <View style={styles.list}>
              {state.closures.map((cl) => {
                const cName = state.courts.find((c) => c.id === cl.courtId)?.name ?? 'Pálya';
                return (
                  <View
                    key={cl.id}
                    style={[
                      styles.closureCard,
                      { backgroundColor: palette.closedBg, borderColor: palette.closedBorder },
                    ]}>
                    <View style={styles.closureBody}>
                      <Text style={[styles.closureTitle, { color: palette.closedText }]}>
                        {cName} • {cl.startDate} – {cl.endDate}
                      </Text>
                      <Text style={[styles.closureReason, { color: palette.closedText }]}>
                        Indok: {cl.reason}
                      </Text>
                    </View>
                    <Pressable
                      onPress={async () => {
                        await removeClosure(cl.id);
                        setFeedback(`${cName} lezárása feloldva.`);
                      }}
                      style={[styles.unlockBtn, { backgroundColor: palette.surface }]}>
                      <Text style={[styles.unlockText, { color: palette.text }]}>Feloldás</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Sport Center Settings (US-11) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Sportközpont adatai és GPS-koordinátái
          </Text>
          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Központ neve</Text>
            <TextInput
              value={centerName}
              onChangeText={setCenterName}
              style={[
                styles.input,
                {
                  color: palette.text,
                  backgroundColor: palette.surfaceSubtle,
                  borderColor: palette.border,
                },
              ]}
            />
          </View>
          <View style={styles.field}>
            <Text style={[styles.label, { color: palette.textSecondary }]}>Cím</Text>
            <TextInput
              value={centerAddress}
              onChangeText={setCenterAddress}
              style={[
                styles.input,
                {
                  color: palette.text,
                  backgroundColor: palette.surfaceSubtle,
                  borderColor: palette.border,
                },
              ]}
            />
          </View>
          <View style={styles.row2}>
            <View style={[styles.field, styles.half]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Szélesség (Lat)</Text>
              <TextInput
                value={centerLat}
                onChangeText={setCenterLat}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    color: palette.text,
                    backgroundColor: palette.surfaceSubtle,
                    borderColor: palette.border,
                  },
                ]}
              />
            </View>
            <View style={[styles.field, styles.half]}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Hosszúság (Lng)</Text>
              <TextInput
                value={centerLng}
                onChangeText={setCenterLng}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    color: palette.text,
                    backgroundColor: palette.surfaceSubtle,
                    borderColor: palette.border,
                  },
                ]}
              />
            </View>
          </View>
          <Pressable
            onPress={handleSaveCenter}
            style={[styles.saveCenterBtn, { backgroundColor: palette.primary }]}>
            <Text style={[styles.saveCenterText, { color: palette.onPrimary }]}>
              Központ adatok mentése
            </Text>
          </Pressable>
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
    paddingBottom: Space.xxl,
  },
  container: {
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    gap: Space.lg,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Space.xl,
    gap: Space.sm,
  },
  lockTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  lockSub: {
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 300,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
    flexWrap: 'wrap',
  },
  pageTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  pageSub: {
    fontSize: 13,
    marginTop: 2,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Space.md,
    height: 42,
    borderRadius: Radius.md,
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.md,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    gap: Space.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  list: {
    gap: Space.md,
  },
  card: {
    padding: Space.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    gap: Space.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  courtTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    flex: 1,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  courtInfo: {
    flex: 1,
    gap: 2,
  },
  courtName: {
    fontSize: 15,
    fontWeight: '700',
  },
  courtMeta: {
    fontSize: 12,
  },
  relBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Space.sm,
    paddingVertical: 6,
    borderRadius: Radius.sm,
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
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  iconDeleteBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    padding: Space.lg,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
  },
  closureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  closureBody: {
    flex: 1,
    gap: 2,
  },
  closureTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  closureReason: {
    fontSize: 12,
  },
  unlockBtn: {
    paddingHorizontal: Space.md,
    paddingVertical: 8,
    borderRadius: Radius.sm,
  },
  unlockText: {
    fontSize: 12,
    fontWeight: '700',
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    height: 44,
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: Space.md,
    fontSize: 14,
  },
  row2: {
    flexDirection: 'row',
    gap: Space.md,
  },
  half: {
    flex: 1,
  },
  saveCenterBtn: {
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCenterText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
