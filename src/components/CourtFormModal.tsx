import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { IOSType, Radius, Space, SPORT_META } from '@/constants/designSystem';
import { CourtInput, useAppPalette } from '@/context/AppStoreContext';
import { Court, SportType } from '@/types/domain';

interface CourtFormModalProps {
  visible: boolean;
  editingCourt: Court | null;
  allCourts: Court[];
  onClose: () => void;
  onSave: (input: CourtInput) => Promise<{ ok: boolean; error?: string }>;
}

const SPORTS: SportType[] = ['foci', 'kosarlabda', 'kezilabda', 'vizilabda', 'egyeb'];

export function CourtFormModal({
  visible,
  editingCourt,
  allCourts,
  onClose,
  onSave,
}: CourtFormModalProps) {
  const { palette } = useAppPalette();
  const [name, setName] = useState('');
  const [sport, setSport] = useState<SportType>('foci');
  const [hourlyRate, setHourlyRate] = useState('3600');
  const [openHour, setOpenHour] = useState('7');
  const [closeHour, setCloseHour] = useState('22');
  const [capacity, setCapacity] = useState('10');
  const [isDivisibleParent, setIsDivisibleParent] = useState(false);
  const [parentCourtId, setParentCourtId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (editingCourt) {
      setName(editingCourt.name);
      setSport(editingCourt.sport);
      setHourlyRate(String(editingCourt.hourlyRate));
      setOpenHour(String(editingCourt.openHour));
      setCloseHour(String(editingCourt.closeHour));
      setCapacity(String(editingCourt.recommendedCapacity));
      setIsDivisibleParent(Boolean(editingCourt.isDivisibleParent));
      setParentCourtId(editingCourt.parentCourtId ?? null);
    } else {
      setName('');
      setSport('foci');
      setHourlyRate('3600');
      setOpenHour('7');
      setCloseHour('22');
      setCapacity('10');
      setIsDivisibleParent(false);
      setParentCourtId(null);
    }
    setError(null);
  }, [editingCourt, visible]);

  const divisibleParents = allCourts.filter(
    (c) => c.isDivisibleParent && c.id !== editingCourt?.id
  );

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await onSave({
        name,
        sport,
        hourlyRate: Number(hourlyRate),
        openHour: Number(openHour),
        closeHour: Number(closeHour),
        recommendedCapacity: Number(capacity),
        isDivisibleParent: parentCourtId ? false : isDivisibleParent,
        parentCourtId,
      });
      if (!res.ok) {
        setError(res.error ?? 'Hibás adatok.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }]}>
        <View style={[styles.sheet, { backgroundColor: palette.canvas }]}>
          <View style={{ backgroundColor: palette.surface }}>
            <IOSSheetHeader
              title={editingCourt ? 'Pálya szerkesztése' : 'Új pálya felvétele'}
              onClose={onClose}
            />
          </View>

          <ScrollView contentContainerStyle={styles.formBody} keyboardShouldPersistTaps="handled">
            {/* Basic info */}
            <View>
              <IOSSectionHeader title="Alapadatok" />
              <IOSGroupedCard>
                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Név *</Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="pl. Nagyterem – Kosár C"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.formInput, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.chipsSection}>
                  <Text style={[IOSType.footnote, { color: palette.textMuted }]}>Sportág *</Text>
                  <View style={styles.chipGrid}>
                    {SPORTS.map((s) => {
                      const active = sport === s;
                      return (
                        <Pressable
                          key={s}
                          onPress={() => setSport(s)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={({ pressed }) => [
                            styles.chip,
                            {
                              backgroundColor: active ? palette.primary : palette.surfaceSubtle,
                              opacity: pressed ? 0.78 : 1,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? palette.onPrimary : palette.textSecondary },
                            ]}>
                            {SPORT_META[s].label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </IOSGroupedCard>
            </View>

            {/* Pricing & Hours */}
            <View>
              <IOSSectionHeader title="Árazás és nyitvatartás" />
              <IOSGroupedCard>
                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Óradíj (din) *</Text>
                  <TextInput
                    value={hourlyRate}
                    onChangeText={setHourlyRate}
                    keyboardType="numeric"
                    style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Ajánlott fő *</Text>
                  <TextInput
                    value={capacity}
                    onChangeText={setCapacity}
                    keyboardType="numeric"
                    style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Nyitás (óra)</Text>
                  <TextInput
                    value={openHour}
                    onChangeText={setOpenHour}
                    keyboardType="numeric"
                    style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>

                <IOSSeparator inset={Space.lg} />

                <View style={styles.formRow}>
                  <Text style={[styles.formLabel, { color: palette.text }]}>Zárás (óra)</Text>
                  <TextInput
                    value={closeHour}
                    onChangeText={setCloseHour}
                    keyboardType="numeric"
                    style={[styles.formInput, IOSType.tabular, { color: palette.text }]}
                  />
                </View>
              </IOSGroupedCard>
            </View>

            {/* US-12 Divisible Hall Configuration */}
            <View>
              <IOSSectionHeader title="Osztható terem (US-12)" />
              <IOSGroupedCard>
                <View style={styles.switchRow}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[IOSType.callout, { color: palette.text }]}>
                      Osztható főterem
                    </Text>
                    <Text style={[IOSType.caption, { color: palette.textMuted }]}>
                      Részpályák kapcsolhatók hozzá (pl. Nagyterem → Kosár A, B)
                    </Text>
                  </View>
                  <Switch
                    value={isDivisibleParent && !parentCourtId}
                    onValueChange={(val) => {
                      setIsDivisibleParent(val);
                      if (val) setParentCourtId(null);
                    }}
                    trackColor={{ false: palette.surfaceMuted, true: palette.success }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                {divisibleParents.length > 0 ? (
                  <>
                    <IOSSeparator inset={Space.lg} />
                    <View style={styles.chipsSection}>
                      <Text style={[IOSType.footnote, { color: palette.textMuted }]}>
                        Vagy részpályája egy főteremnek:
                      </Text>
                      <View style={styles.chipGrid}>
                        <Pressable
                          onPress={() => setParentCourtId(null)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: !parentCourtId }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: !parentCourtId
                                ? palette.primary
                                : palette.surfaceSubtle,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.chipText,
                              { color: !parentCourtId ? palette.onPrimary : palette.textSecondary },
                            ]}>
                            Önálló pálya
                          </Text>
                        </Pressable>
                        {divisibleParents.map((p) => {
                          const active = parentCourtId === p.id;
                          return (
                            <Pressable
                              key={p.id}
                              onPress={() => {
                                setParentCourtId(p.id);
                                setIsDivisibleParent(false);
                              }}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              style={[
                                styles.chip,
                                {
                                  backgroundColor: active
                                    ? palette.primary
                                    : palette.surfaceSubtle,
                                },
                              ]}>
                              <Text
                                style={[
                                  styles.chipText,
                                  { color: active ? palette.onPrimary : palette.textSecondary },
                                ]}>
                                {p.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </>
                ) : null}
              </IOSGroupedCard>
            </View>

            {error ? <IOSBanner tone="danger" text={error} /> : null}

            <IOSButton
              label={submitting ? 'Mentés...' : 'Mentés'}
              loading={submitting}
              fullWidth
              onPress={handleSubmit}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 540,
    maxHeight: '92%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    overflow: 'hidden',
  },
  formBody: {
    padding: Space.lg,
    paddingBottom: Space.xxl,
    gap: Space.lg,
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: Space.lg,
    gap: Space.md,
  },
  formLabel: {
    width: 108,
    fontSize: 15,
    fontWeight: '500',
  },
  formInput: {
    flex: 1,
    fontSize: 15,
    minHeight: 44,
  },
  chipsSection: {
    padding: Space.lg,
    gap: Space.sm,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: Space.md,
    borderRadius: Radius.full,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Space.lg,
    gap: Space.md,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
});
