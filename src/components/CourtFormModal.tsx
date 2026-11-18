import { Ionicons } from '@expo/vector-icons';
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

import { Radius, Space, SPORT_META } from '@/constants/designSystem';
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
  const [hourlyRate, setHourlyRate] = useState('4500');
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
      setHourlyRate('4500');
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
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <View style={[styles.header, { borderBottomColor: palette.border }]}>
            <Text style={[styles.title, { color: palette.text }]}>
              {editingCourt ? 'Pálya szerkesztése' : 'Új pálya felvétele'}
            </Text>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={palette.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.formBody}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Pálya neve *</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="pl. Nagyterem – Kosár C"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: palette.textSecondary }]}>Sportág *</Text>
              <View style={styles.chipGrid}>
                {SPORTS.map((s) => {
                  const active = sport === s;
                  return (
                    <Pressable
                      key={s}
                      onPress={() => setSport(s)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceSubtle,
                          borderColor: active ? palette.primary : palette.border,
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

            <View style={styles.row2}>
              <View style={[styles.field, styles.half]}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Óradíj (RSD / din) *</Text>
                <TextInput
                  value={hourlyRate}
                  onChangeText={setHourlyRate}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}
                />
              </View>
              <View style={[styles.field, styles.half]}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Ajánlott fő *</Text>
                <TextInput
                  value={capacity}
                  onChangeText={setCapacity}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}
                />
              </View>
            </View>

            <View style={styles.row2}>
              <View style={[styles.field, styles.half]}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Nyitás (óra)</Text>
                <TextInput
                  value={openHour}
                  onChangeText={setOpenHour}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}
                />
              </View>
              <View style={[styles.field, styles.half]}>
                <Text style={[styles.label, { color: palette.textSecondary }]}>Zárás (óra)</Text>
                <TextInput
                  value={closeHour}
                  onChangeText={setCloseHour}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    { color: palette.text, backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                  ]}
                />
              </View>
            </View>

            {/* US-12 Divisible Hall Configuration */}
            <View
              style={[
                styles.divisibleBox,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Osztható terem beállítás (US-12)
              </Text>

              <View style={styles.switchRow}>
                <View style={styles.switchLabelWrap}>
                  <Text style={[styles.switchTitle, { color: palette.text }]}>
                    Ez egy osztható főterem
                  </Text>
                  <Text style={[styles.switchDesc, { color: palette.textMuted }]}>
                    Részpályák kapcsolhatók hozzá (pl. Nagyterem → Kosár A, B)
                  </Text>
                </View>
                <Switch
                  value={isDivisibleParent && !parentCourtId}
                  onValueChange={(val) => {
                    setIsDivisibleParent(val);
                    if (val) setParentCourtId(null);
                  }}
                  trackColor={{ true: palette.primary }}
                />
              </View>

              {divisibleParents.length > 0 && (
                <View style={styles.field}>
                  <Text style={[styles.label, { color: palette.textSecondary }]}>
                    Vagy részpályája egy főteremnek:
                  </Text>
                  <View style={styles.chipGrid}>
                    <Pressable
                      onPress={() => setParentCourtId(null)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: !parentCourtId ? palette.primary : palette.surface,
                          borderColor: !parentCourtId ? palette.primary : palette.border,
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
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? palette.primary : palette.surface,
                              borderColor: active ? palette.primary : palette.border,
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
              )}
            </View>

            {error && (
              <View style={[styles.errorBanner, { backgroundColor: palette.dangerSoft }]}>
                <Ionicons name="alert-circle" size={18} color={palette.danger} />
                <Text style={[styles.errorText, { color: palette.danger }]}>{error}</Text>
              </View>
            )}

            <View style={styles.actions}>
              <Pressable onPress={onClose} style={[styles.secBtn, { borderColor: palette.border }]}>
                <Text style={[styles.secBtnText, { color: palette.text }]}>Mégse</Text>
              </Pressable>
              <Pressable
                onPress={handleSubmit}
                disabled={submitting}
                style={[styles.priBtn, { backgroundColor: palette.primary, opacity: submitting ? 0.6 : 1 }]}>
                <Text style={[styles.priBtnText, { color: palette.onPrimary }]}>
                  {submitting ? 'Mentés...' : 'Mentés'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Space.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '90%',
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formBody: {
    padding: Space.lg,
    gap: Space.md,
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
    fontSize: 15,
  },
  row2: {
    flexDirection: 'row',
    gap: Space.md,
  },
  half: {
    flex: 1,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Space.sm,
  },
  chip: {
    paddingHorizontal: Space.md,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  divisibleBox: {
    padding: Space.md,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: Space.md,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
  },
  switchLabelWrap: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  switchDesc: {
    fontSize: 12,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radius.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: Space.sm,
    marginTop: Space.xs,
  },
  secBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  priBtn: {
    flex: 2,
    height: 46,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
