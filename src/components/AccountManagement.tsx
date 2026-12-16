import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { IOSBanner, IOSButton, IOSGroupedCard, IOSSegmentedControl, IOSSeparator } from '@/components/ios/IOSPrimitives';
import { IOSType, Radius, ROLE_LABELS, Space } from '@/constants/designSystem';
import { useAppPalette, useAppStore } from '@/context/AppStoreContext';
import { supabase } from '@/lib/supabase';
import { type AccountChange, type AccountSummary, type StaffRole, validateStaff } from '@/utils/accounts';

const pageSize = 20;

export function AccountManagement() {
  const { palette } = useAppPalette();
  const [open, setOpen] = useState(false);
  return (
    <IOSGroupedCard>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)} style={styles.header}>
        <Ionicons name="people-outline" color={palette.primaryText} size={22} />
        <Text style={[IOSType.headline, styles.grow, { color: palette.text }]}>Felhasználók</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} color={palette.textMuted} size={18} />
      </Pressable>
      {open && <AccountDirectory />}
    </IOSGroupedCard>
  );
}

function AccountDirectory() {
  const { palette } = useAppPalette();
  const { state, currentUser, backendMode, isOnline, manageLocalAccount } = useAppStore();
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [remote, setRemote] = useState<{ key: string; rows: AccountSummary[]; error?: string }>();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('receptionist');
  const [editing, setEditing] = useState<string>();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [password, setPassword] = useState('');
  const query = search.trim().toLocaleLowerCase('hu');
  const queryKey = JSON.stringify([currentUser?.id, query, offset, refresh]);
  const local = backendMode === 'local';

  useEffect(() => {
    const client = supabase;
    if (local || !client || !isOnline) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await client.rpc('manager_accounts', { p_search: query, p_offset: offset });
      if (cancelled) return;
      setRemote({
        key: queryKey,
        rows: result.data ?? [],
        error: result.error ? 'A felhasználók betöltése sikertelen.' : undefined,
      });
    }, 200);
    return () => { clearTimeout(timer); cancelled = true; };
  }, [local, isOnline, query, offset, queryKey]);

  const page = local
    ? state.users.filter(u => (u.name + ' ' + u.email).toLocaleLowerCase('hu').includes(query))
        .sort((a, b) => a.name.localeCompare(b.name, 'hu')).slice(offset, offset + pageSize + 1)
    : remote?.key === queryKey ? remote.rows : undefined;
  const readError = !local && remote?.key === queryKey ? remote.error : undefined;
  const input = [styles.input, { color: palette.text, borderColor: palette.glassStroke, backgroundColor: palette.glassBgSubtle }];

  function closeForm() {
    setCreating(false);
    setEditing(undefined);
    setReason('');
    setError('');
  }

  async function save(change: AccountChange) {
    if (saving) return;
    setError('');
    setSuccess('');
    setPassword('');
    if (change.kind === 'create') {
      const invalid = validateStaff(change.name, change.email, change.role);
      if (invalid) { setError(invalid); return; }
    }
    setSaving(true);
    try {
      if (local) {
        const result = manageLocalAccount(change);
        if (!result.ok) throw new Error(result.error);
        setPassword(result.data?.password ?? '');
      } else {
        if (!supabase || !isOnline) throw new Error('A módosításhoz internetkapcsolat szükséges.');
        if (change.kind === 'create') {
          const result = await supabase.functions.invoke('create-staff', { body: change });
          if (result.error || !result.data?.password) {
            const conflict = result.error?.context?.status === 409;
            throw new Error(conflict ? 'Az e-mail-cím már foglalt.' : 'A dolgozói fiók létrehozása sikertelen.');
          }
          setPassword(result.data.password);
        } else {
          const result = await supabase.rpc('set_account_status', {
            p_user: change.id, p_active: change.active, p_reason: change.reason,
          });
          if (result.error) throw new Error('A módosítás sikertelen. Ellenőrizd a jogosultságot és az indoklást.');
        }
        setRefresh(v => v + 1);
      }
      closeForm();
      if (change.kind === 'create') {
        setName('');
        setEmail('');
        setSearch(change.email.trim());
        setOffset(0);
        setRole('receptionist');
        setSuccess('Dolgozói fiók létrehozva. A kezdő jelszó csak itt látható.');
      } else {
        setSuccess('A fiók állapota frissült.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sikertelen művelet.');
    } finally {
      setSaving(false);
    }
  }

  if (!local && !isOnline) {
    return <IOSBanner tone="warning" text="A fiókok kezeléséhez internetkapcsolat szükséges." />;
  }

  return (
    <View style={styles.body}>
      <TextInput value={search} placeholder="Keresés név vagy e-mail alapján" accessibilityLabel="Felhasználó keresése"
        placeholderTextColor={palette.textMuted} style={input} autoCapitalize="none" editable={!saving}
        onChangeText={value => { setSearch(value); setOffset(0); setEditing(undefined); setReason(''); }} />
      {creating ? (
        <View style={styles.form}>
          <TextInput value={name} onChangeText={setName} style={input} placeholder="Teljes név" accessibilityLabel="Dolgozó neve"
            placeholderTextColor={palette.textMuted} maxLength={100} editable={!saving} />
          <TextInput value={email} onChangeText={setEmail} style={input} placeholder="E-mail-cím" accessibilityLabel="Dolgozó e-mail-címe"
            placeholderTextColor={palette.textMuted} maxLength={254} autoCorrect={false}
            autoCapitalize="none" keyboardType="email-address" editable={!saving} />
          <IOSSegmentedControl<StaffRole> options={[
            { value: 'receptionist', label: 'Recepciós' }, { value: 'manager', label: 'Vezető' },
          ]} value={role} onChange={setRole} />
          <View style={styles.actions}>
            <IOSButton compact label="Mégsem" variant="secondary" disabled={saving} onPress={closeForm} />
            <IOSButton compact label="Létrehozás" loading={saving} onPress={() => save({ kind: 'create', name, email, role })} />
          </View>
        </View>
      ) : (
        <IOSButton compact label="Új dolgozó" icon="person-add-outline" variant="tinted"
          disabled={saving} onPress={() => { closeForm(); setSuccess(''); setPassword(''); setCreating(true); }} />
      )}
      {!!success && <IOSBanner tone="success" text={success} />}
      {!!password && (
        <View style={styles.form}>
          <Text selectable style={[IOSType.headline, { color: palette.text }]}>{password}</Text>
          <IOSButton compact label="Jelszó elrejtése" variant="secondary" onPress={() => { setPassword(''); setSuccess(''); }} />
        </View>
      )}
      {!!error && <IOSBanner tone="danger" text={error} />}
      {readError ? (
        <View style={styles.form}>
          <IOSBanner tone="danger" text={readError} />
          <IOSButton compact label="Újrapróbálás" onPress={() => setRefresh(v => v + 1)} />
        </View>
      ) : !page?.length ? (
        <Text style={{ color: palette.textSecondary }}>{page ? 'Nincs találat.' : 'Betöltés…'}</Text>
      ) : null}
      {page?.slice(0, pageSize).map(account => {
        const active = account.isActive !== false;
        const player = account.role === 'player';
        const action = !active ? 'Aktiválás' : player ? 'Letiltás' : 'Inaktiválás';
        const blocking = active && player;
        return (
          <View key={account.id} style={styles.form}>
            <IOSSeparator inset={0} />
            <View style={styles.row}>
              <View style={styles.grow}>
                <Text style={[IOSType.headline, { color: palette.text }]}>{account.name}</Text>
                <Text style={{ color: palette.textSecondary }}>{account.email}</Text>
              </View>
              {account.id !== currentUser?.id && editing !== account.id && (
                <IOSButton compact label={action} variant="secondary" disabled={saving}
                  onPress={() => { closeForm(); setSuccess(''); setPassword(''); setEditing(account.id); }} />
              )}
            </View>
            <Text style={[IOSType.caption, { color: active ? palette.textSecondary : palette.dangerText }]}>
              {ROLE_LABELS[account.role]} · {account.reliabilityPoints} pont · {active ? 'Aktív' : player ? 'Letiltva' : 'Inaktív'}
            </Text>
            {!!account.blockReason && <Text style={{ color: palette.textSecondary }}>{account.blockReason}</Text>}
            {editing === account.id && (
              <View style={styles.form}>
                {blocking && (
                  <TextInput value={reason} onChangeText={setReason} placeholder="Letiltás indoka (kötelező)"
                    accessibilityLabel="Letiltás indoka" maxLength={500} multiline editable={!saving}
                    placeholderTextColor={palette.textMuted} style={input} />
                )}
                <View style={styles.actions}>
                  <IOSButton compact label="Mégsem" variant="secondary" disabled={saving} onPress={closeForm} />
                  <IOSButton compact label={action + ' megerősítése'} variant={active ? 'destructive' : 'primary'}
                    disabled={blocking && !reason.trim()} loading={saving}
                    onPress={() => save({ kind: 'status', id: account.id, active: !active, reason })} />
                </View>
              </View>
            )}
          </View>
        );
      })}
      {(offset > 0 || (page && page.length > pageSize)) && (
        <View style={styles.actions}>
          <IOSButton compact label="Előző" disabled={saving || offset === 0} variant="secondary"
            onPress={() => { closeForm(); setOffset(offset - pageSize); }} />
          <IOSButton compact label="Következő" disabled={saving || !page || page.length <= pageSize} variant="secondary"
            onPress={() => { closeForm(); setOffset(offset + pageSize); }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { padding: Space.lg, flexDirection: 'row', gap: Space.md, alignItems: 'center' },
  body: { paddingHorizontal: Space.lg, paddingBottom: Space.lg, gap: Space.md },
  form: { gap: Space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, alignItems: 'center' },
  grow: { flexGrow: 1, flexBasis: 155, flexShrink: 1 },
  input: { padding: Space.md, borderWidth: 1, borderRadius: Radius.sm, fontSize: 15 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm, justifyContent: 'flex-end' },
});
