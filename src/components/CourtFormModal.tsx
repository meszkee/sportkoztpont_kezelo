import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  IOSBanner,
  IOSButton,
  IOSGroupedCard,
  IOSSectionHeader,
  IOSSeparator,
  IOSSheetHeader,
} from '@/components/ios/IOSPrimitives';
import { SportIcon } from '@/components/SportIcon';
import {
  getGlassStyle,
  getSportAccent,
  getWebBlurStyle,
  IOSType,
  Radius,
  Space,
  SPORT_META,
} from '@/constants/designSystem';
import { CourtInput, useAppPalette } from '@/context/AppStoreContext';
import { Court, SportType } from '@/types/domain';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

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
  const { palette, isDark } = useAppPalette();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [sport, setSport] = useState<SportType>('foci');
  const [hourlyRate, setHourlyRate] = useState('3500');
  const [openHour, setOpenHour] = useState('7');
  const [closeHour, setCloseHour] = useState('22');
  const [capacity, setCapacity] = useState('10');
  const [isDivisibleParent, setIsDivisibleParent] = useState(false);
  const [parentCourtId, setParentCourtId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const entrance = useRef(new Animated.Value(0)).current;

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
      setHourlyRate('3500');
      setOpenHour('7');
      setCloseHour('22');
      setCapacity('10');
      setIsDivisibleParent(false);
      setParentCourtId(null);
    }
    setError(null);
    if (visible) {
      entrance.setValue(0);
      Animated.spring(entrance, {
        toValue: 1,
        useNativeDriver: USE_NATIVE_DRIVER,
        speed: 18,
        bounciness: 5,
      }).start();
    }
  }, [editingCourt, visible, entrance]);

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
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.scrim }, getWebBlurStyle(10)]}>
        <Animated.View
          style={[
            styles.sheet,
            getGlassStyle(isDark, 'strong'),
            {
              opacity: entrance.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }),
              transform: [
                {
                  translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }),
                },
              ],
            },
          ]}>
          <View style={{ backgroundColor: palette.glassBgStrong }}>
            <IOSSheetHeader
              title={editingCourt ? 'Pálya szerkesztése' : 'Új pálya felvétele'}
              onClose={onClose}
            />
          </View>

          <ScrollView
            contentContainerStyle={[
              styles.formBody,
              { paddingBottom: Math.max(insets.bottom + 24, 36) },
            ]}
            keyboardShouldPersistTaps="handled">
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
                      const accent = getSportAccent(s, isDark);
                      return (
                        <Pressable
                          key={s}
                          onPress={() => setSport(s)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={({ pressed }) => [
                            styles.chip,
                            {
                              backgroundColor: active ? accent.color : palette.glassBgSubtle,
                              borderColor: active ? accent.color : palette.glassStroke,
                              borderWidth: 1,
                              opacity: pressed ? 0.78 : 1,
                            },
                          ]}>
                          <SportIcon
                            sport={s}
                            size={14}
                            color={active ? '#FFFFFF' : accent.color}
                          />
                          <Text
                            style={[
                              styles.chipText,
                              { color: active ? '#FFFFFF' : palette.textSecondary },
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
              <IOSSectionHeader title="Osztható terem" />
              <IOSGroupedCard>
                <View style={styles.switchRow}>
                  <View style={styles.switchLabelWrap}>
                    <Text style={[IOSType.callout, { color: palette.text }]}>
                      Osztható főterem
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
                        Főterem:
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
                                : palette.glassBgSubtle,
                              borderColor: !parentCourtId ? palette.primary : palette.glassStroke,
                              borderWidth: 1,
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
                                    : palette.glassBgSubtle,
                                  borderColor: active ? palette.primary : palette.glassStroke,
                                  borderWidth: 1,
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
        </Animated.View>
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
    fontWeight: '600',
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
    flexDirection: 'row',
    gap: 6,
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
