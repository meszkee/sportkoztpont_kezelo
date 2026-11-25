import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';

import { AppPalette, Palette } from '@/constants/designSystem';
import { createInitialSeedState, DEMO_ACCOUNTS } from '@/data/seedData';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  fetchAuthenticatedBundle,
  fetchPublicCenterSettings,
  registerWithSupabase,
  signInWithSupabase,
  verifyEmailOtpWithSupabase,
} from '@/services/supabaseService';
import {
  AppNotification,
  Booking,
  Court,
  CourtClosure,
  PalyapontPersistedState,
  SportCenterSettings,
  SportType,
  User,
} from '@/types/domain';
import {
  checkUserBookingLimit,
  findAffectedBookingsForClosure,
  formatHourRange,
  getSlotState,
  isFreeCancellation,
} from '@/utils/bookingRules';
import {
  hashPassword,
  isValidEmail,
  isValidPhone,
  normalizeEmail,
  normalizePhone,
  verifyPassword,
} from '@/utils/crypto';

const STORAGE_KEY = '@palyapont_mvp_state_v3';
const LOCAL_DEMO_MODE_KEY = '@palyapont_demo_mode_v1';
const THEME_PREF_KEY = '@palyapont_theme_pref_v1';

async function loadPersistedLocalState(requiredUserId?: string): Promise<PalyapontPersistedState> {
  const seed = createInitialSeedState();
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PalyapontPersistedState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.courts) && parsed.courts.length > 0) {
        const existingIds = new Set(parsed.users.map((u) => u.id));
        const missingSeedUsers = seed.users.filter((u) => !existingIds.has(u.id));
        const mergedUsers = missingSeedUsers.length > 0 ? [...parsed.users, ...missingSeedUsers] : parsed.users;
        const candidate: PalyapontPersistedState = {
          ...parsed,
          users: mergedUsers,
        };
        if (!requiredUserId || candidate.users.some((u) => u.id === requiredUserId)) {
          return candidate;
        }
      }
    }
  } catch {
    // Fall back to fresh seed state
  }
  return seed;
}

export type ThemePreference = 'system' | 'light' | 'dark';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface RegisterPayload {
  name: string;
  email: string;
  phone: string;
  password: string;
}

export interface CourtInput {
  name: string;
  sport: SportType;
  hourlyRate: number;
  openHour: number;
  closeHour: number;
  recommendedCapacity: number;
  parentCourtId?: string | null;
  isDivisibleParent?: boolean;
}

interface AppStoreContextValue {
  isHydrated: boolean;
  backendMode: 'supabase' | 'local';
  syncError: string | null;
  state: PalyapontPersistedState;
  currentUser: User | null;
  unreadNotificationsCount: number;
  userNotifications: AppNotification[];

  // Auth (US-01)
  login: (email: string, password: string) => Promise<ActionResult<User>>;
  quickLoginDemo: (userId: string) => Promise<ActionResult<User>>;
  register: (
    payload: RegisterPayload
  ) => Promise<ActionResult<{ email: string; verificationCode?: string; needsEmailConfirmation: boolean }>>;
  verifyEmail: (email: string, code: string) => Promise<ActionResult>;
  refreshSupabaseData: () => Promise<void>;
  logout: () => Promise<void>;

  // Bookings (US-02)
  createBooking: (
    courtId: string,
    dateKey: string,
    hour: number,
    participantsCount: number
  ) => Promise<ActionResult>;
  cancelBooking: (bookingId: string) => Promise<ActionResult<{ penalized: boolean }>>;

  // Manager: Courts, Closures, Divisible Halls (US-11, US-12)
  updateCenterSettings: (settings: SportCenterSettings) => Promise<ActionResult>;
  createCourt: (input: CourtInput) => Promise<ActionResult>;
  updateCourt: (courtId: string, input: CourtInput) => Promise<ActionResult>;
  getAffectedBookingsForCourtDeletion: (courtId: string) => Booking[];
  deleteCourt: (courtId: string) => Promise<ActionResult<{ cancelledCount: number }>>;
  getAffectedBookingsForClosure: (courtId: string, startDate: string, endDate: string) => Booking[];
  createClosure: (
    courtId: string,
    startDate: string,
    endDate: string,
    reason: string
  ) => Promise<ActionResult<{ cancelledCount: number }>>;
  removeClosure: (closureId: string) => Promise<void>;

  // Notifications
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;

  // Demo utilities
  resetDemoData: () => Promise<void>;

  // Appearance
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);

function emptySupabaseShellState(): PalyapontPersistedState {
  return {
    center: {
      name: 'PályaPont Sportközpont',
      address: '1117 Budapest, Bogdánfy Ödön u. 10.',
      latitude: 47.4735,
      longitude: 19.0558,
    },
    users: [],
    courts: [],
    closures: [],
    bookings: [],
    notifications: [],
    currentUserId: null,
  };
}

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [localDemoOverride, setLocalDemoOverride] = useState(false);
  const localDemoOverrideRef = useRef(false);
  const backendMode: 'supabase' | 'local' =
    isSupabaseConfigured && !localDemoOverride ? 'supabase' : 'local';
  const [state, setState] = useState<PalyapontPersistedState>(() =>
    backendMode === 'supabase' ? emptySupabaseShellState() : createInitialSeedState()
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    AsyncStorage.getItem(THEME_PREF_KEY)
      .then((val) => {
        if (val === 'light' || val === 'dark' || val === 'system') {
          setThemePreferenceState(val);
        }
      })
      .catch(() => {});
  }, []);

  const setThemePreference = useCallback((pref: ThemePreference) => {
    setThemePreferenceState(pref);
    AsyncStorage.setItem(THEME_PREF_KEY, pref).catch(() => {});
  }, []);

  const loadSupabaseForUser = useCallback(async (userId: string | null) => {
    if (!supabase || localDemoOverrideRef.current) return;
    setSyncError(null);
    if (!userId) {
      try {
        const center = await fetchPublicCenterSettings();
        if (localDemoOverrideRef.current) return;
        setState((prev) => ({
          ...emptySupabaseShellState(),
          center: center ?? prev.center,
        }));
      } catch {
        if (localDemoOverrideRef.current) return;
        setState(emptySupabaseShellState());
      }
      return;
    }

    try {
      const bundle = await fetchAuthenticatedBundle(userId);
      if (localDemoOverrideRef.current) return;
      setState({
        center: bundle.center,
        users: [bundle.currentUser],
        courts: bundle.courts,
        closures: bundle.closures,
        bookings: bundle.bookings,
        notifications: bundle.notifications,
        currentUserId: bundle.currentUser.id,
      });
    } catch (err) {
      if (localDemoOverrideRef.current) return;
      const msg = err instanceof Error ? err.message : 'Supabase szinkronizálási hiba.';
      setSyncError(msg);
      setState(emptySupabaseShellState());
    }
  }, []);

  useEffect(() => {
    let active = true;

    if (backendMode === 'supabase' && supabase) {
      const client = supabase;
      let subscription: { unsubscribe: () => void } | null = null;

      (async () => {
        try {
          const savedDemo = await AsyncStorage.getItem(LOCAL_DEMO_MODE_KEY).catch(() => null);
          if (!active) return;
          if (savedDemo === 'true') {
            localDemoOverrideRef.current = true;
            setLocalDemoOverride(true);
            const persisted = await loadPersistedLocalState();
            if (!active) return;
            setState(persisted);
            return;
          }

          const { data: authSub } = client.auth.onAuthStateChange((event, session) => {
            if (!active || localDemoOverrideRef.current || event === 'INITIAL_SESSION') return;
            loadSupabaseForUser(session?.user?.id ?? null);
          });
          subscription = authSub.subscription;

          const { data } = await client.auth.getSession();
          if (!active || localDemoOverrideRef.current) return;
          await loadSupabaseForUser(data.session?.user?.id ?? null);
        } finally {
          if (active) setIsHydrated(true);
        }
      })();

      return () => {
        active = false;
        subscription?.unsubscribe();
      };
    }

    if (localDemoOverride) {
      setIsHydrated(true);
      return;
    }

    loadPersistedLocalState()
      .then((persisted) => {
        if (!active) return;
        setState(persisted);
      })
      .finally(() => {
        if (active) setIsHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [backendMode, localDemoOverride, loadSupabaseForUser]);

  // Realtime sync in Supabase mode when logged in
  useEffect(() => {
    if (backendMode !== 'supabase' || !supabase || !state.currentUserId) return;
    const uid = state.currentUserId;
    const channel = supabase
      .channel('palyapont-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courts' }, () => {
        loadSupabaseForUser(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'court_closures' }, () => {
        loadSupabaseForUser(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        loadSupabaseForUser(uid);
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` },
        () => {
          loadSupabaseForUser(uid);
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [backendMode, state.currentUserId, loadSupabaseForUser]);

  const updateLocalState = useCallback(
    (updater: (prev: PalyapontPersistedState) => PalyapontPersistedState) => {
      setState((prev) => {
        const next = updater(prev);
        AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    []
  );

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? null,
    [state.users, state.currentUserId]
  );

  const refreshSupabaseData = useCallback(async () => {
    if (backendMode !== 'supabase' || !supabase) return;
    const { data } = await supabase.auth.getSession();
    await loadSupabaseForUser(data.session?.user?.id ?? null);
  }, [backendMode, loadSupabaseForUser]);

  const userNotifications = useMemo(() => {
    if (!currentUser) return [];
    return state.notifications
      .filter((n) => n.userId === currentUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [state.notifications, currentUser]);

  const unreadNotificationsCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  const quickLoginDemo = useCallback(
    async (userId: string): Promise<ActionResult<User>> => {
      setSyncError(null);

      if (isSupabaseConfigured) {
        localDemoOverrideRef.current = true;
        setLocalDemoOverride(true);
        await AsyncStorage.setItem(LOCAL_DEMO_MODE_KEY, 'true').catch(() => {});
        supabase?.auth.signOut().catch(() => {});
      }

      const baseState =
        state.users.some((u) => u.id === userId) && state.courts.length > 0
          ? state
          : await loadPersistedLocalState(userId);

      const user = baseState.users.find((u) => u.id === userId);
      if (!user) {
        return { ok: false, error: 'A demó fiók nem található.' };
      }

      const nextState: PalyapontPersistedState = {
        ...baseState,
        currentUserId: user.id,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextState)).catch(() => {});
      setState(nextState);
      return { ok: true, data: user };
    },
    [state]
  );

  const login = useCallback(
    async (email: string, password: string): Promise<ActionResult<User>> => {
      const normEmail = normalizeEmail(email);

      if (backendMode === 'supabase') {
        const demoMatch = DEMO_ACCOUNTS.find(
          (acc) => normalizeEmail(acc.email) === normEmail && acc.password === password
        );
        if (demoMatch) {
          return quickLoginDemo(demoMatch.id);
        }
        try {
          const authUser = await signInWithSupabase(email, password);
          await loadSupabaseForUser(authUser.id);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Sikertelen belépés.' };
        }
      }

      const user = state.users.find((u) => normalizeEmail(u.email) === normEmail);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return { ok: false, error: 'Hibás e-mail-cím vagy jelszó.' };
      }
      updateLocalState((prev) => ({ ...prev, currentUserId: user.id }));
      return { ok: true, data: user };
    },
    [backendMode, loadSupabaseForUser, quickLoginDemo, state.users, updateLocalState]
  );

  const register = useCallback(
    async (
      payload: RegisterPayload
    ): Promise<
      ActionResult<{ email: string; verificationCode?: string; needsEmailConfirmation: boolean }>
    > => {
      const name = payload.name.trim();
      const email = normalizeEmail(payload.email);
      const phoneRaw = payload.phone.trim();
      const phoneNorm = normalizePhone(phoneRaw);

      if (name.length < 2) {
        return { ok: false, error: 'Add meg a teljes neved (legalább 2 karakter).' };
      }
      if (!isValidEmail(email)) {
        return { ok: false, error: 'Érvénytelen e-mail-cím formátum.' };
      }
      if (!isValidPhone(phoneRaw)) {
        return { ok: false, error: 'Érvénytelen telefonszám (pl. +36 30 123 4567).' };
      }
      if (payload.password.length < 6) {
        return { ok: false, error: 'A jelszónak legalább 6 karakter hosszúnak kell lennie.' };
      }

      if (backendMode === 'supabase') {
        try {
          const res = await registerWithSupabase({
            name,
            email,
            phone: phoneRaw,
            password: payload.password,
          });
          if (!res.needsEmailConfirmation) {
            await loadSupabaseForUser(res.userId);
          }
          return {
            ok: true,
            data: { email, needsEmailConfirmation: res.needsEmailConfirmation },
          };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Sikertelen regisztráció.',
          };
        }
      }

      if (state.users.some((u) => normalizeEmail(u.email) === email)) {
        return { ok: false, error: 'Ezzel az e-mail-címmel már létezik regisztrált fiók.' };
      }
      if (state.users.some((u) => normalizePhone(u.phone) === phoneNorm)) {
        return {
          ok: false,
          error:
            'Ezzel a telefonszámmal már létezik fiók (a pontszám védelme érdekében egy számmal csak egy fiók hozható létre).',
        };
      }

      const nowIso = new Date().toISOString();
      const newUser: User = {
        id: makeId('user'),
        name,
        email,
        phone: phoneRaw,
        passwordHash: hashPassword(payload.password),
        role: 'player',
        emailVerified: true,
        reliabilityPoints: 100,
        pointHistory: [
          {
            id: makeId('pt'),
            delta: 100,
            reason: 'Kezdő megbízhatósági egyenleg (új regisztráció)',
            createdAt: nowIso,
          },
        ],
        createdAt: nowIso,
      };

      const welcomeNotification: AppNotification = {
        id: makeId('notif'),
        userId: newUser.id,
        title: 'Üdvözlünk a PályaPontban!',
        message: 'A fiókod aktív, 100 megbízhatósági ponttal indulsz.',
        type: 'success',
        read: false,
        createdAt: nowIso,
      };

      updateLocalState((prev) => ({
        ...prev,
        users: [...prev.users, newUser],
        notifications: [...prev.notifications, welcomeNotification],
        currentUserId: newUser.id,
      }));

      return {
        ok: true,
        data: { email, needsEmailConfirmation: false },
      };
    },
    [backendMode, loadSupabaseForUser, state.users, updateLocalState]
  );

  const verifyEmail = useCallback(
    async (email: string, code: string): Promise<ActionResult> => {
      if (backendMode === 'supabase') {
        try {
          const user = await verifyEmailOtpWithSupabase(email, code);
          if (user) await loadSupabaseForUser(user.id);
          return { ok: true };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Hibás megerősítő kód.' };
        }
      }

      const normEmail = normalizeEmail(email);
      const user = state.users.find((u) => normalizeEmail(u.email) === normEmail);
      if (!user) return { ok: false, error: 'Nem található felhasználó ezzel az e-mail-címmel.' };
      if (user.verificationCode && user.verificationCode !== code.trim()) {
        return { ok: false, error: 'Hibás megerősítő kód.' };
      }

      const nowIso = new Date().toISOString();
      const updatedUser: User = { ...user, emailVerified: true, verificationCode: undefined };
      const welcomeNotification: AppNotification = {
        id: makeId('notif'),
        userId: user.id,
        title: 'Fiók aktiválva',
        message: 'Sikeres e-mail megerősítés! 100 megbízhatósági ponttal indulsz.',
        type: 'success',
        read: false,
        createdAt: nowIso,
      };

      updateLocalState((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === user.id ? updatedUser : u)),
        notifications: [...prev.notifications, welcomeNotification],
        currentUserId: user.id,
      }));
      return { ok: true };
    },
    [backendMode, loadSupabaseForUser, state.users, updateLocalState]
  );

  const logout = useCallback(async () => {
    await AsyncStorage.removeItem(LOCAL_DEMO_MODE_KEY).catch(() => {});
    if (localDemoOverrideRef.current) {
      if (state.users.length > 0) {
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ ...state, currentUserId: null })
        ).catch(() => {});
      }
      localDemoOverrideRef.current = false;
      setLocalDemoOverride(false);
      setState((prev) => ({ ...emptySupabaseShellState(), center: prev.center }));
      return;
    }
    if (backendMode === 'supabase' && supabase) {
      await supabase.auth.signOut();
      setState((prev) => ({ ...emptySupabaseShellState(), center: prev.center }));
      return;
    }
    updateLocalState((prev) => ({ ...prev, currentUserId: null }));
  }, [backendMode, state, updateLocalState]);

  const createBooking = useCallback(
    async (
      courtId: string,
      dateKey: string,
      hour: number,
      participantsCount: number
    ): Promise<ActionResult> => {
      if (!currentUser) return { ok: false, error: 'A foglaláshoz be kell jelentkezned.' };

      if (backendMode === 'supabase' && supabase) {
        const { error } = await supabase.rpc('create_palyapont_booking', {
          p_court_id: courtId,
          p_date: dateKey,
          p_hour: hour,
          p_participants: participantsCount,
        });
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        return { ok: true };
      }

      const court = state.courts.find((c) => c.id === courtId);
      if (!court) return { ok: false, error: 'A kiválasztott pálya nem található.' };
      if (hour < court.openHour || hour >= court.closeHour) {
        return { ok: false, error: 'A kiválasztott időpont nyitvatartási időn kívül esik.' };
      }

      const limit = checkUserBookingLimit(currentUser, state.bookings);
      if (!limit.allowed) return { ok: false, error: limit.reason };

      const slot = getSlotState(
        court,
        dateKey,
        hour,
        state.courts,
        state.bookings,
        state.closures,
        currentUser.id
      );

      if (slot.isPast) return { ok: false, error: 'Múltbeli időpontra nem lehet foglalni.' };
      if (slot.kind !== 'free') {
        return {
          ok: false,
          error: 'Ez az időpont már nem szabad (foglalt, ütköző terem vagy lezárt).',
        };
      }

      const safeCount = Math.max(1, Math.min(40, Math.round(participantsCount)));
      const nowIso = new Date().toISOString();
      const newBooking: Booking = {
        id: makeId('book'),
        courtId: court.id,
        userId: currentUser.id,
        userName: currentUser.name,
        date: dateKey,
        hour,
        participantsCount: safeCount,
        totalPrice: court.hourlyRate,
        status: 'active',
        createdAt: nowIso,
      };

      const notif: AppNotification = {
        id: makeId('notif'),
        userId: currentUser.id,
        title: 'Sikeres pályafoglalás',
        message: `${court.name} • ${dateKey} ${formatHourRange(hour)} • Fizetés a helyszínen (${court.hourlyRate} din).`,
        type: 'success',
        read: false,
        createdAt: nowIso,
      };

      updateLocalState((prev) => ({
        ...prev,
        bookings: [...prev.bookings, newBooking],
        notifications: [...prev.notifications, notif],
      }));
      return { ok: true };
    },
    [
      backendMode,
      currentUser,
      loadSupabaseForUser,
      state.courts,
      state.bookings,
      state.closures,
      updateLocalState,
    ]
  );

  const cancelBooking = useCallback(
    async (bookingId: string): Promise<ActionResult<{ penalized: boolean }>> => {
      if (!currentUser) return { ok: false, error: 'Nincs bejelentkezett felhasználó.' };

      if (backendMode === 'supabase' && supabase) {
        const { data, error } = await supabase.rpc('cancel_palyapont_booking', {
          p_booking_id: bookingId,
        });
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        const penalized = Boolean((data as { penalized?: boolean } | null)?.penalized);
        return { ok: true, data: { penalized } };
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking || booking.status !== 'active') {
        return { ok: false, error: 'A foglalás nem található vagy már nem aktív.' };
      }
      if (booking.userId !== currentUser.id && currentUser.role !== 'manager') {
        return { ok: false, error: 'Nincs jogosultságod a foglalás lemondásához.' };
      }

      const freeCancel = isFreeCancellation(booking);
      const shouldPenalize =
        !freeCancel && booking.userId === currentUser.id && currentUser.role === 'player';
      const nowIso = new Date().toISOString();
      const courtName = state.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';

      updateLocalState((prev) => {
        const nextBookings = prev.bookings.map((b) =>
          b.id === bookingId ? { ...b, status: 'cancelled' as const, cancelledAt: nowIso } : b
        );
        const nextUsers = prev.users.map((u) => {
          if (u.id !== booking.userId || !shouldPenalize) return u;
          const nextPoints = Math.max(0, u.reliabilityPoints - 10);
          return {
            ...u,
            reliabilityPoints: nextPoints,
            pointHistory: [
              {
                id: makeId('pt'),
                delta: -10,
                reason: `Késői lemondás (24 órán belül) – ${courtName} (${booking.date})`,
                bookingId: booking.id,
                createdAt: nowIso,
              },
              ...u.pointHistory,
            ],
          };
        });
        const notif: AppNotification = {
          id: makeId('notif'),
          userId: booking.userId,
          title: shouldPenalize ? 'Késői lemondás (−10 pont)' : 'Foglalás lemondva',
          message: shouldPenalize
            ? `${courtName} (${booking.date} ${formatHourRange(booking.hour)}) lemondva 24 órán belül.`
            : `${courtName} (${booking.date} ${formatHourRange(booking.hour)}) díjmentesen lemondva.`,
          type: shouldPenalize ? 'warning' : 'info',
          read: false,
          createdAt: nowIso,
        };
        return {
          ...prev,
          bookings: nextBookings,
          users: nextUsers,
          notifications: [...prev.notifications, notif],
        };
      });

      return { ok: true, data: { penalized: shouldPenalize } };
    },
    [backendMode, currentUser, loadSupabaseForUser, state.bookings, state.courts, updateLocalState]
  );

  const updateCenterSettings = useCallback(
    async (settings: SportCenterSettings): Promise<ActionResult> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak sportközpont vezető módosíthatja a beállításokat.' };
      }
      if (!settings.name.trim() || !settings.address.trim()) {
        return { ok: false, error: 'A sportközpont neve és címe kötelező.' };
      }

      if (backendMode === 'supabase' && supabase) {
        const { error } = await supabase
          .from('sport_center_settings')
          .update({
            name: settings.name.trim(),
            address: settings.address.trim(),
            latitude: Number(settings.latitude) || state.center.latitude,
            longitude: Number(settings.longitude) || state.center.longitude,
            updated_at: new Date().toISOString(),
          })
          .eq('id', 1);
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        return { ok: true };
      }

      updateLocalState((prev) => ({
        ...prev,
        center: {
          name: settings.name.trim(),
          address: settings.address.trim(),
          latitude: Number(settings.latitude) || prev.center.latitude,
          longitude: Number(settings.longitude) || prev.center.longitude,
        },
      }));
      return { ok: true };
    },
    [backendMode, currentUser, loadSupabaseForUser, state.center, updateLocalState]
  );

  const validateCourtInput = (input: CourtInput): string | null => {
    if (input.name.trim().length < 2) return 'Add meg a pálya nevét.';
    if (!Number.isFinite(input.hourlyRate) || input.hourlyRate <= 0) {
      return 'Az óradíjnak pozitív számnak kell lennie.';
    }
    if (input.openHour < 0 || input.closeHour > 24 || input.openHour >= input.closeHour) {
      return 'A nyitás órájának kisebbnek kell lennie a zárásnál (0–24).';
    }
    if (!Number.isFinite(input.recommendedCapacity) || input.recommendedCapacity < 1) {
      return 'Az ajánlott létszám legalább 1 fő legyen.';
    }
    return null;
  };

  const createCourt = useCallback(
    async (input: CourtInput): Promise<ActionResult> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak vezető vehet fel új pályát.' };
      }
      const err = validateCourtInput(input);
      if (err) return { ok: false, error: err };

      if (backendMode === 'supabase' && supabase) {
        const { error } = await supabase.from('courts').insert({
          name: input.name.trim(),
          sport: input.sport,
          hourly_rate: Math.round(input.hourlyRate),
          open_hour: Math.round(input.openHour),
          close_hour: Math.round(input.closeHour),
          recommended_capacity: Math.round(input.recommendedCapacity),
          parent_court_id: input.parentCourtId || null,
          is_divisible_parent: Boolean(input.isDivisibleParent && !input.parentCourtId),
        });
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        return { ok: true };
      }

      const newCourt: Court = {
        id: makeId('court'),
        name: input.name.trim(),
        sport: input.sport,
        hourlyRate: Math.round(input.hourlyRate),
        openHour: Math.round(input.openHour),
        closeHour: Math.round(input.closeHour),
        recommendedCapacity: Math.round(input.recommendedCapacity),
        parentCourtId: input.parentCourtId || null,
        isDivisibleParent: Boolean(input.isDivisibleParent && !input.parentCourtId),
      };

      updateLocalState((prev) => ({ ...prev, courts: [...prev.courts, newCourt] }));
      return { ok: true };
    },
    [backendMode, currentUser, loadSupabaseForUser, updateLocalState]
  );

  const updateCourt = useCallback(
    async (courtId: string, input: CourtInput): Promise<ActionResult> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak vezető módosíthat pályát.' };
      }
      const err = validateCourtInput(input);
      if (err) return { ok: false, error: err };
      if (input.parentCourtId === courtId) {
        return { ok: false, error: 'Egy pálya nem lehet önmaga szülőterme.' };
      }

      if (backendMode === 'supabase' && supabase) {
        const { error } = await supabase
          .from('courts')
          .update({
            name: input.name.trim(),
            sport: input.sport,
            hourly_rate: Math.round(input.hourlyRate),
            open_hour: Math.round(input.openHour),
            close_hour: Math.round(input.closeHour),
            recommended_capacity: Math.round(input.recommendedCapacity),
            parent_court_id: input.parentCourtId || null,
            is_divisible_parent: Boolean(input.isDivisibleParent && !input.parentCourtId),
          })
          .eq('id', courtId);
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        return { ok: true };
      }

      updateLocalState((prev) => ({
        ...prev,
        courts: prev.courts.map((c) =>
          c.id === courtId
            ? {
                ...c,
                name: input.name.trim(),
                sport: input.sport,
                hourlyRate: Math.round(input.hourlyRate),
                openHour: Math.round(input.openHour),
                closeHour: Math.round(input.closeHour),
                recommendedCapacity: Math.round(input.recommendedCapacity),
                parentCourtId: input.parentCourtId || null,
                isDivisibleParent: Boolean(input.isDivisibleParent && !input.parentCourtId),
              }
            : c
        ),
      }));
      return { ok: true };
    },
    [backendMode, currentUser, loadSupabaseForUser, updateLocalState]
  );

  const getAffectedBookingsForCourtDeletion = useCallback(
    (courtId: string): Booking[] => {
      const childIds = state.courts.filter((c) => c.parentCourtId === courtId).map((c) => c.id);
      const ids = new Set([courtId, ...childIds]);
      return state.bookings.filter((b) => b.status === 'active' && ids.has(b.courtId));
    },
    [state.courts, state.bookings]
  );

  const deleteCourt = useCallback(
    async (courtId: string): Promise<ActionResult<{ cancelledCount: number }>> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak vezető törölhet pályát.' };
      }

      if (backendMode === 'supabase' && supabase) {
        const { data, error } = await supabase.rpc('delete_palyapont_court', {
          p_court_id: courtId,
        });
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        const cancelledCount = Number(
          (data as { cancelled_count?: number } | null)?.cancelled_count ?? 0
        );
        return { ok: true, data: { cancelledCount } };
      }

      const affected = getAffectedBookingsForCourtDeletion(courtId);
      const nowIso = new Date().toISOString();
      updateLocalState((prev) => {
        const affectedIds = new Set(affected.map((b) => b.id));
        const nextNotifications: AppNotification[] = affected.map((b) => {
          const cName = prev.courts.find((c) => c.id === b.courtId)?.name ?? 'Pálya';
          return {
            id: makeId('notif'),
            userId: b.userId,
            title: 'Foglalás törölve (pálya megszűnt)',
            message: `A(z) ${cName} (${b.date} ${formatHourRange(b.hour)}) foglalásod törölve lett. Pontlevonás nem történt.`,
            type: 'warning',
            read: false,
            createdAt: nowIso,
          };
        });
        return {
          ...prev,
          courts: prev.courts
            .filter((c) => c.id !== courtId)
            .map((c) => (c.parentCourtId === courtId ? { ...c, parentCourtId: null } : c)),
          closures: prev.closures.filter((cl) => cl.courtId !== courtId),
          bookings: prev.bookings.map((b) =>
            affectedIds.has(b.id)
              ? { ...b, status: 'cancelled_by_closure' as const, cancelledAt: nowIso }
              : b
          ),
          notifications: [...prev.notifications, ...nextNotifications],
        };
      });
      return { ok: true, data: { cancelledCount: affected.length } };
    },
    [
      backendMode,
      currentUser,
      getAffectedBookingsForCourtDeletion,
      loadSupabaseForUser,
      updateLocalState,
    ]
  );

  const getAffectedBookingsForClosure = useCallback(
    (courtId: string, startDate: string, endDate: string): Booking[] => {
      return findAffectedBookingsForClosure(courtId, startDate, endDate, state.courts, state.bookings);
    },
    [state.courts, state.bookings]
  );

  const createClosure = useCallback(
    async (
      courtId: string,
      startDate: string,
      endDate: string,
      reason: string
    ): Promise<ActionResult<{ cancelledCount: number }>> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak vezető zárhat le pályát.' };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return { ok: false, error: 'A dátum formátuma ÉÉÉÉ-HH-NN legyen.' };
      }
      if (startDate > endDate) {
        return { ok: false, error: 'A záródátum nem lehet korábbi a kezdődátumnál.' };
      }
      if (reason.trim().length < 3) {
        return { ok: false, error: 'Add meg a lezárás indokát.' };
      }

      if (backendMode === 'supabase' && supabase) {
        const { data, error } = await supabase.rpc('create_palyapont_closure', {
          p_court_id: courtId,
          p_start_date: startDate,
          p_end_date: endDate,
          p_reason: reason.trim(),
        });
        if (error) return { ok: false, error: error.message };
        await loadSupabaseForUser(currentUser.id);
        const cancelledCount = Number(
          (data as { cancelled_count?: number } | null)?.cancelled_count ?? 0
        );
        return { ok: true, data: { cancelledCount } };
      }

      const affected = getAffectedBookingsForClosure(courtId, startDate, endDate);
      const nowIso = new Date().toISOString();
      const targetCourt = state.courts.find((c) => c.id === courtId);

      const newClosure: CourtClosure = {
        id: makeId('closure'),
        courtId,
        startDate,
        endDate,
        reason: reason.trim(),
        createdAt: nowIso,
      };

      updateLocalState((prev) => {
        const affectedIds = new Set(affected.map((b) => b.id));
        const nextNotifications: AppNotification[] = affected.map((b) => {
          const bookedCourtName = prev.courts.find((c) => c.id === b.courtId)?.name ?? 'Pálya';
          return {
            id: makeId('notif'),
            userId: b.userId,
            title: 'Foglalás törölve pályalezárás miatt',
            message: `${bookedCourtName} (${b.date} ${formatHourRange(b.hour)}) foglalásod törölve lett (${targetCourt?.name ?? 'terem'} lezárva: ${reason.trim()}). Pontlevonás nem történt.`,
            type: 'warning',
            read: false,
            createdAt: nowIso,
          };
        });
        return {
          ...prev,
          closures: [newClosure, ...prev.closures],
          bookings: prev.bookings.map((b) =>
            affectedIds.has(b.id)
              ? { ...b, status: 'cancelled_by_closure' as const, cancelledAt: nowIso }
              : b
          ),
          notifications: [...prev.notifications, ...nextNotifications],
        };
      });
      return { ok: true, data: { cancelledCount: affected.length } };
    },
    [
      backendMode,
      currentUser,
      getAffectedBookingsForClosure,
      loadSupabaseForUser,
      state.courts,
      updateLocalState,
    ]
  );

  const removeClosure = useCallback(
    async (closureId: string) => {
      if (currentUser?.role !== 'manager') return;
      if (backendMode === 'supabase' && supabase) {
        await supabase.from('court_closures').delete().eq('id', closureId);
        await loadSupabaseForUser(currentUser.id);
        return;
      }
      updateLocalState((prev) => ({
        ...prev,
        closures: prev.closures.filter((cl) => cl.id !== closureId),
      }));
    },
    [backendMode, currentUser, loadSupabaseForUser, updateLocalState]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (backendMode === 'supabase' && supabase && currentUser) {
        await supabase
          .from('notifications')
          .update({ read: true })
          .eq('id', notificationId)
          .eq('user_id', currentUser.id);
        setState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === notificationId ? { ...n, read: true } : n
          ),
        }));
        return;
      }
      updateLocalState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
      }));
    },
    [backendMode, currentUser, updateLocalState]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    if (backendMode === 'supabase' && supabase) {
      await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', currentUser.id)
        .eq('read', false);
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.userId === currentUser.id ? { ...n, read: true } : n
        ),
      }));
      return;
    }
    updateLocalState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === currentUser.id ? { ...n, read: true } : n
      ),
    }));
  }, [backendMode, currentUser, updateLocalState]);

  const resetDemoData = useCallback(async () => {
    if (backendMode === 'supabase') return;
    const fresh = createInitialSeedState();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    setState(fresh);
  }, [backendMode]);

  return (
    <AppStoreContext.Provider
      value={{
        isHydrated,
        backendMode,
        syncError,
        state,
        currentUser,
        unreadNotificationsCount,
        userNotifications,
        login,
        quickLoginDemo,
        register,
        verifyEmail,
        refreshSupabaseData,
        logout,
        createBooking,
        cancelBooking,
        updateCenterSettings,
        createCourt,
        updateCourt,
        getAffectedBookingsForCourtDeletion,
        deleteCourt,
        getAffectedBookingsForClosure,
        createClosure,
        removeClosure,
        markNotificationRead,
        markAllNotificationsRead,
        resetDemoData,
        themePreference,
        setThemePreference,
      }}>
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreContextValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore must be used inside AppStoreProvider');
  }
  return ctx;
}

export function useAppPalette(): { palette: AppPalette; isDark: boolean } {
  const scheme = useColorScheme();
  const ctx = useContext(AppStoreContext);
  const pref = ctx?.themePreference ?? 'system';
  const isDark = pref === 'system' ? scheme === 'dark' : pref === 'dark';
  return {
    palette: isDark ? Palette.dark : Palette.light,
    isDark,
  };
}
