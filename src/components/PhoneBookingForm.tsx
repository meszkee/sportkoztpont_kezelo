import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { IOSBanner, IOSButton, IOSGroupedCard } from '@/components/ios/IOSPrimitives';
import { IOSType, Radius, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { supabase } from '@/lib/supabase';
import { formatCurrency, formatHourRange, getUpcomingDates } from '@/utils/bookingRules';
import { isValidPhone, normalizePhone } from '@/utils/crypto';
import { isPhoneSlotFree, lookupPhone, type PhoneCustomer } from '@/utils/phoneBooking';

interface Props {
  selectedDate: string;
  onBooked: (date: string, message: string) => void;
  onClose: () => void;
}

export function PhoneBookingForm({ selectedDate, onBooked, onClose }: Props) {
  const { state, backendMode, isOnline, createPhoneBooking } = useAppStore();
  const { palette } = useAppPalette();
  const dates = getUpcomingDates();
  const activeCourts = state.courts.filter((c) => !c.isArchived);
  const [phone, setPhone] = useState('');
  const [customer, setCustomer] = useState<PhoneCustomer | null>(null);
  const [guestName, setGuestName] = useState('');
  const [courtId, setCourtId] = useState(activeCourts[0]?.id);
  const [date, setDate] = useState(selectedDate < dates[0].dateKey ? dates[0].dateKey : selectedDate);
  const [hour, setHour] = useState<number | null>(null);
  const [count, setCount] = useState('1');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const court = activeCourts.find(c => c.id === courtId);
  const hours = court ? Array.from({ length: court.closeHour - court.openHour }, (_, i) => court.openHour + i)
    .filter(h => isPhoneSlotFree(state, court, date, h)) : [];
  const blocked = customer && !customer.playerId && customer.noShows >= 2;
  const field = [styles.input, {
    borderColor: palette.glassStroke, color: palette.text, backgroundColor: palette.glassBgSubtle,
  }];
  const label = [IOSType.subhead, { color: palette.textSecondary }];

  async function search() {
    if (busy) return;
    setError('');
    setCustomer(null);
    setBusy(true);
    try {
      if (!isValidPhone(phone)) throw new Error('Adj meg egy érvényes telefonszámot.');
      if (backendMode === 'local') {
        setCustomer(lookupPhone(state, phone));
      } else {
        if (!supabase || !isOnline) throw new Error('A kereséshez internetkapcsolat kell.');
        const result = await supabase.rpc('lookup_phone_customer', { p_phone: normalizePhone(phone) });
        if (result.error) throw new Error(result.error.message);
        setCustomer(result.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sikertelen keresés.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!court || hour === null || !customer || blocked || busy) return;
    setError('');
    setBusy(true);
    const result = await createPhoneBooking({
      phone: customer.phone, playerId: customer.playerId, guestName,
      courtId: court.id, date, hour, participants: Number(count),
    });
    setBusy(false);
    if (result.ok) {
      onBooked(date, 'Foglalás rögzítve • ' + court.name + ' • ' + date + ' • ' + formatHourRange(hour));
    } else {
      setError(result.error ?? 'A foglalás sikertelen.');
    }
  }

  function choice(key: string, title: string, active: boolean, select: () => void) {
    return (
      <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }}
        disabled={busy} onPress={select}
        style={[styles.choice, {
          backgroundColor: active ? palette.primary : palette.glassBgSubtle,
          borderColor: active ? palette.primary : palette.glassStroke,
        }]}>
        <Text style={[IOSType.subhead, { color: active ? palette.onPrimary : palette.text }]}>{title}</Text>
      </Pressable>
    );
  }

  return (
    <IOSGroupedCard style={styles.form}>
      <View style={styles.heading}>
        <Text style={[IOSType.headline, { color: palette.text }]}>Telefonos foglalás</Text>
        <IOSButton label="Mégse" compact disabled={busy} variant="secondary" onPress={onClose} />
      </View>
      <Text style={label}>Telefonszám</Text>
      <View style={styles.heading}>
        <TextInput accessibilityLabel="Telefonszám" placeholder="+36 30 123 4567"
          placeholderTextColor={palette.textMuted} keyboardType="phone-pad" editable={!busy}
          style={[field, styles.grow]} value={phone} onSubmitEditing={search}
          onChangeText={value => {
            setPhone(value);
            setCustomer(null);
            setGuestName('');
            setError('');
          }} />
        <IOSButton label="Keresés" compact icon="search" onPress={search} disabled={busy || !phone.trim()} />
      </View>
      {customer && (
        <IOSBanner tone={blocked ? 'warning' : 'info'} text={customer.playerId
          ? customer.name + ' • Regisztrált játékos • ' + customer.points + ' pont'
          : blocked ? 'Két távolmaradás után csak regisztrált fiókkal lehet foglalni.'
          : 'Vendég • Korábbi távolmaradások száma: ' + customer.noShows} />
      )}
      {customer && !blocked && (
        <>
          {!customer.playerId && (
            <TextInput accessibilityLabel="Vendég neve" placeholder="Vendég neve" style={field}
              placeholderTextColor={palette.textMuted} maxLength={100} value={guestName}
              editable={!busy} onChangeText={setGuestName} />
          )}
          <Text style={label}>Pálya</Text>
          <View style={styles.wrap}>
            {activeCourts.map(c => choice(c.id, c.name, c.id === courtId, () => {
              setCourtId(c.id);
              setHour(null);
              setError('');
            }))}
          </View>
          <Text style={label}>Dátum</Text>
          <ScrollView horizontal contentContainerStyle={styles.dates} keyboardShouldPersistTaps="handled">
            {dates.map(d => choice(d.dateKey, d.dayShort + ' ' + d.dateKey.slice(5), d.dateKey === date, () => {
              setDate(d.dateKey);
              setHour(null);
              setError('');
            }))}
          </ScrollView>
          <Text style={label}>Szabad időpontok</Text>
          <View style={styles.wrap}>
            {hours.map(h => choice(String(h), formatHourRange(h), hour === h, () => {
              setHour(h);
              setError('');
            }))}
            {!hours.length && <Text style={label}>Válassz másik napot vagy pályát.</Text>}
          </View>
          <View style={styles.heading}>
            <Text style={label}>Létszám (1–40 fő)</Text>
            <TextInput accessibilityLabel="Létszám" keyboardType="number-pad" style={[field, styles.count]}
              editable={!busy} maxLength={2} value={count} onChangeText={v => setCount(v.replace(/\D/g, ''))} />
          </View>
          {court && <Text style={label}>Fizetés a helyszínen • {formatCurrency(court.hourlyRate)}</Text>}
          <IOSButton label="Foglalás rögzítése" icon="checkmark" onPress={submit} loading={busy}
            disabled={busy || !hours.includes(hour ?? -1) || (!customer.playerId && guestName.trim().length < 2)
              || Number(count) < 1 || Number(count) > 40} />
        </>
      )}
      {error ? <IOSBanner text={error} tone="danger" /> : null}
    </IOSGroupedCard>
  );
}

const styles = StyleSheet.create({
  form: { padding: Space.md, gap: Space.sm },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Space.sm, flexWrap: 'wrap' },
  input: { minHeight: 44, fontSize: 16, borderRadius: Radius.sm, borderWidth: 1, paddingHorizontal: Space.sm },
  grow: { flex: 1, minWidth: 145 },
  count: { width: 68 },
  choice: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Space.sm, minHeight: 42, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.xs },
  dates: { gap: Space.xs, paddingBottom: Space.xs },
});
