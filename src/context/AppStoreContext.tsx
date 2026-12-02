import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';

import { AppPalette, Palette } from '@/constants/designSystem';
import { createInitialSeedState, DEMO_ACCOUNTS } from '@/data/seedData';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  checkInWithGpsSupabase,
  fetchAuthenticatedBundle,
  fetchBookingInviteDetailsSupabase,
  fetchPublicCenterSettings,
  receptionistManualCheckInSupabase,
  registerWithSupabase,
  respondToBookingInviteSupabase,
  revertNoShowSupabase,
  runAttendanceJobsSupabase,
  signInWithSupabase,
  updateScoringRulesWithSupabase,
  verifyEmailOtpWithSupabase,
} from '@/services/supabaseService';
import {
  AppNotification,
  Booking,
  BookingInviteDetails,
  BookingParticipant,
  BookingStatus,
  CheckinAuditLog,
  Court,
  CourtClosure,
  PalyapontPersistedState,
  ScoringRules,
  SportCenterSettings,
  SportType,
  User,
} from '@/types/domain';
import { runLocalAttendanceLifecycle } from '@/utils/attendanceLifecycle';
import {
  calculateHaversineDistanceMeters,
  canRevertNoShow,
  DEFAULT_SCORING_RULES,
  generateInviteToken,
  getCheckInWindowState,
  MAX_CHECKIN_DISTANCE_METERS,
  summarizeBookingParticipants,
  validateScoringRules,
} from '@/utils/attendanceRules';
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
import { getOrCreateGuestKey } from '@/utils/locationService';

const STORAGE_KEY = '@palyapont_mvp_state_v3';
const LOCAL_DEMO_MODE_KEY = '@palyapont_demo_mode_v1';
const THEME_PREF_KEY = '@palyapont_theme_pref_v1';

function hydrateLocalSprint2Fields(candidate: PalyapontPersistedState): PalyapontPersistedState {
  const seed = createInitialSeedState();
  const bookings = (candidate.bookings ?? []).map((b) => ({
    ...b,
    inviteToken: b.inviteToken || `local-${b.id}`,
    checkedInCount: b.checkedInCount ?? 0,
  }));

  const participants = Array.isArray(candidate.participants) ? [...candidate.participants] : [];
  for (const b of bookings) {
    if (b.userId !== '__other_player__' && !participants.some((p) => p.bookingId === b.id && p.userId === b.userId)) {
      participants.push({
        id: `part-org-${b.id}`,
        bookingId: b.id,
        userId: b.userId,
        displayName: b.userName,
        isOrganizer: true,
        rsvpStatus: 'going',
        rsvpAt: b.createdAt,
      });
    }
  }

  return {
    ...candidate,
    scoringRules: candidate.scoringRules ?? seed.scoringRules ?? DEFAULT_SCORING_RULES,
    bookings,
    participants,
    auditLogs: Array.isArray(candidate.auditLogs) ? candidate.auditLogs : [],
  };
}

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
        const candidate = hydrateLocalSprint2Fields({
          ...parsed,
          users: mergedUsers,
        });
        if (!requiredUserId || candidate.users.some((u) => u.id === requiredUserId)) {
          return runLocalAttendanceLifecycle(candidate).nextState;
        }
      }
    }
  } catch {
    // Fall back to fresh seed state
  }
  return runLocalAttendanceLifecycle(seed).nextState;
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

  // GPS Check-in & Attendance Lifecycle (US-05)
  acceptGdprLocation: () => Promise<void>;
  checkInWithGps: (
    bookingId: string,
    coords: { latitude: number; longitude: number },
    acceptGdpr: boolean
  ) => Promise<ActionResult<{ distanceMeters: number; bonusAwarded: number }>>;
  runAttendanceJobs: () => Promise<ActionResult<{ noShowCount: number; completedCount: number }>>;

  // Invite Links & Guest RSVP (US-03, US-06)
  getBookingInviteDetails: (token: string) => Promise<ActionResult<BookingInviteDetails>>;
  respondToInvite: (
    token: string,
    rsvpStatus: 'going' | 'not_going',
    guestName?: string
  ) => Promise<ActionResult<BookingInviteDetails>>;
  checkInInviteGuestWithGps: (
    token: string,
    coords: { latitude: number; longitude: number },
    guestName?: string,
    acceptGdpr?: boolean
  ) => Promise<ActionResult<{ distanceMeters: number; bonusAwarded: number }>>;

  // Receptionist Actions (US-07, US-09, US-10)
  receptionistManualCheckIn: (
    bookingId: string,
    participantId?: string | null,
    guestName?: string
  ) => Promise<ActionResult<{ checkedInCount: number; bonusAwarded: number }>>;
  revertNoShow: (
    bookingId: string,
    reason: string
  ) => Promise<ActionResult<{ restoredPoints: number; newStatus: BookingStatus }>>;

  // Manager: Courts, Closures, Divisible Halls, Scoring Rules (US-11, US-12, US-14)
  updateCenterSettings: (settings: SportCenterSettings) => Promise<ActionResult>;
  updateScoringRules: (rules: ScoringRules) => Promise<ActionResult>;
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
    scoringRules: { ...DEFAULT_SCORING_RULES },
    users: [],
    courts: [],
    closures: [],
    bookings: [],
    participants: [],
    auditLogs: [],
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
        scoringRules: bundle.scoringRules,
        users: [bundle.currentUser],
        courts: bundle.courts,
        closures: bundle.closures,
        bookings: bundle.bookings,
        participants: bundle.participants,
        auditLogs: bundle.auditLogs,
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

  // Realtime sync in Supabase mode when logged in (includes Sprint 2 booking_participants & scoring_rules)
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'booking_participants' }, () => {
        loadSupabaseForUser(uid);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'scoring_rules' }, () => {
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

  // 30-second live refresh & attendance lifecycle polling (US-06 / US-05)
  useEffect(() => {
    if (!isHydrated || !state.currentUserId) return;
    const interval = setInterval(() => {
      if (backendMode === 'supabase' && supabase) {
        loadSupabaseForUser(state.currentUserId);
      } else {
        updateLocalState((prev) => runLocalAttendanceLifecycle(prev, new Date()).nextState);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [backendMode, isHydrated, state.currentUserId, loadSupabaseForUser, updateLocalState]);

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
          ? hydrateLocalSprint2Fields(state)
          : await loadPersistedLocalState(userId);

      const user = baseState.users.find((u) => u.id === userId);
      if (!user) {
        return { ok: false, error: 'A demó fiók nem található.' };
      }

      const lifecycleResult = runLocalAttendanceLifecycle({
        ...baseState,
        currentUserId: user.id,
      });

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(lifecycleResult.nextState)).catch(() => {});
      setState(lifecycleResult.nextState);
      return {
        ok: true,
        data: lifecycleResult.nextState.users.find((u) => u.id === user.id) ?? user,
      };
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
      updateLocalState((prev) =>
        runLocalAttendanceLifecycle({ ...prev, currentUserId: user.id }).nextState
      );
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
      if (currentUser.role !== 'player') {
        return {
          ok: false,
          error:
            'Pályát csak játékos fiókkal lehet foglalni; recepciós és vezető számára ez a funkció nem elérhető.',
        };
      }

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

      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const limit = checkUserBookingLimit(
        currentUser,
        state.bookings,
        new Date(),
        rules.restrictionThreshold
      );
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
      const newBookingId = makeId('book');
      const newBooking: Booking = {
        id: newBookingId,
        courtId: court.id,
        userId: currentUser.id,
        userName: currentUser.name,
        date: dateKey,
        hour,
        participantsCount: safeCount,
        totalPrice: court.hourlyRate,
        status: 'active',
        inviteToken: generateInviteToken(),
        checkedInCount: 0,
        attendanceBonusAwarded: false,
        createdAt: nowIso,
      };

      const organizerParticipant: BookingParticipant = {
        id: makeId('part'),
        bookingId: newBookingId,
        userId: currentUser.id,
        displayName: currentUser.name,
        isOrganizer: true,
        rsvpStatus: 'going',
        rsvpAt: nowIso,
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
        participants: [...prev.participants, organizerParticipant],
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
      state.scoringRules,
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

      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const penalty = rules.lateCancelPenalty;
      const freeCancel = isFreeCancellation(booking);
      const shouldPenalize =
        !freeCancel &&
        booking.userId === currentUser.id &&
        currentUser.role === 'player' &&
        penalty > 0;
      const nowIso = new Date().toISOString();
      const courtName = state.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';

      updateLocalState((prev) => {
        const nextBookings = prev.bookings.map((b) =>
          b.id === bookingId ? { ...b, status: 'cancelled' as const, cancelledAt: nowIso } : b
        );
        const nextUsers = prev.users.map((u) => {
          if (u.id !== booking.userId || !shouldPenalize) return u;
          const nextPoints = Math.max(0, u.reliabilityPoints - penalty);
          return {
            ...u,
            reliabilityPoints: nextPoints,
            pointHistory: [
              {
                id: makeId('pt'),
                delta: -penalty,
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
          title: shouldPenalize ? `Késői lemondás (−${penalty} pont)` : 'Foglalás lemondva',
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
    [
      backendMode,
      currentUser,
      loadSupabaseForUser,
      state.bookings,
      state.courts,
      state.scoringRules,
      updateLocalState,
    ]
  );

  // US-05: GDPR Location Acceptance
  const acceptGdprLocation = useCallback(async () => {
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    if (backendMode === 'supabase' && supabase) {
      await supabase
        .from('profiles')
        .update({ gdpr_location_accepted_at: nowIso })
        .eq('id', currentUser.id);
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id ? { ...u, gdprLocationAcceptedAt: nowIso } : u
        ),
      }));
      return;
    }
    updateLocalState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, gdprLocationAcceptedAt: nowIso } : u
      ),
    }));
  }, [backendMode, currentUser, updateLocalState]);

  // US-05: GPS Check-in ("Megérkeztem")
  const checkInWithGps = useCallback(
    async (
      bookingId: string,
      coords: { latitude: number; longitude: number },
      acceptGdpr: boolean
    ): Promise<ActionResult<{ distanceMeters: number; bonusAwarded: number }>> => {
      if (!currentUser) return { ok: false, error: 'Bejelentkezés szükséges.' };

      if (backendMode === 'supabase' && supabase) {
        try {
          const res = await checkInWithGpsSupabase({
            bookingId,
            latitude: coords.latitude,
            longitude: coords.longitude,
            acceptGdpr,
          });
          await loadSupabaseForUser(currentUser.id);
          return {
            ok: true,
            data: { distanceMeters: res.distanceMeters, bonusAwarded: res.bonusAwarded },
          };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'GPS check-in hiba.' };
        }
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking) return { ok: false, error: 'A foglalás nem található.' };
      if (booking.status !== 'active') {
        return { ok: false, error: 'Csak aktív foglalásra lehet bejelentkezni.' };
      }

      const win = getCheckInWindowState(booking);
      if (win.kind === 'too_early') {
        return {
          ok: false,
          error: `A „Megérkeztem” gomb legkorábban a kezdés előtt 15 perccel aktiválódik (${win.minutesUntilOpen} perc múlva).`,
        };
      }
      if (win.kind === 'expired') {
        return { ok: false, error: 'A foglalás időtartama már lejárt.' };
      }

      const dist = Math.round(
        calculateHaversineDistanceMeters(
          coords.latitude,
          coords.longitude,
          state.center.latitude,
          state.center.longitude
        )
      );
      if (dist > MAX_CHECKIN_DISTANCE_METERS) {
        return {
          ok: false,
          error: `Túl messze vagy a sportközponttól (${dist} m, limit: ${MAX_CHECKIN_DISTANCE_METERS} m). Lépj közelebb és próbáld újra, vagy kérd a recepciós kézi bejelentkeztetését.`,
        };
      }

      const existing = state.participants.find(
        (p) => p.bookingId === booking.id && p.userId === currentUser.id
      );
      if (existing?.checkedInAt) {
        return { ok: false, error: 'Már sikeresen bejelentkeztél erre a foglalásra.' };
      }

      const nowIso = new Date().toISOString();
      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const shouldAwardBonus = !booking.attendanceBonusAwarded && rules.attendanceBonus > 0;
      const bonusAwarded = shouldAwardBonus ? rules.attendanceBonus : 0;

      updateLocalState((prev) => {
        const partId = existing?.id ?? makeId('part');
        const nextParticipants: BookingParticipant[] = existing
          ? prev.participants.map((p) =>
              p.id === existing.id
                ? {
                    ...p,
                    rsvpStatus: 'going',
                    checkedInAt: nowIso,
                    checkInMethod: 'gps',
                    checkInDistanceMeters: dist,
                  }
                : p
            )
          : [
              ...prev.participants,
              {
                id: partId,
                bookingId: booking.id,
                userId: currentUser.id,
                displayName: currentUser.name,
                isOrganizer: booking.userId === currentUser.id,
                rsvpStatus: 'going',
                rsvpAt: nowIso,
                checkedInAt: nowIso,
                checkInMethod: 'gps',
                checkInDistanceMeters: dist,
              },
            ];

        const nextCount = nextParticipants.filter(
          (p) => p.bookingId === booking.id && Boolean(p.checkedInAt)
        ).length;

        const nextBookings = prev.bookings.map((b) =>
          b.id === booking.id
            ? {
                ...b,
                checkedInCount: nextCount,
                attendanceBonusAwarded: b.attendanceBonusAwarded || shouldAwardBonus,
              }
            : b
        );

        const nextUsers = prev.users.map((u) => {
          let updated = u;
          if (u.id === currentUser.id && acceptGdpr && !u.gdprLocationAcceptedAt) {
            updated = { ...updated, gdprLocationAcceptedAt: nowIso };
          }
          if (u.id === booking.userId && shouldAwardBonus) {
            updated = {
              ...updated,
              reliabilityPoints: Math.min(rules.maxPoints, updated.reliabilityPoints + bonusAwarded),
              pointHistory: [
                {
                  id: makeId('pt'),
                  delta: bonusAwarded,
                  reason: `Megjelenés igazolva (GPS check-in) – ${booking.date}`,
                  bookingId: booking.id,
                  createdAt: nowIso,
                },
                ...updated.pointHistory,
              ],
            };
          }
          return updated;
        });

        const auditEntry: CheckinAuditLog = {
          id: makeId('audit'),
          bookingId: booking.id,
          participantId: partId,
          actorUserId: currentUser.id,
          action: 'gps_checkin',
          details: { distance_meters: dist, guest: false },
          createdAt: nowIso,
        };

        return {
          ...prev,
          participants: nextParticipants,
          bookings: nextBookings,
          users: nextUsers,
          auditLogs: [auditEntry, ...prev.auditLogs],
        };
      });

      return { ok: true, data: { distanceMeters: dist, bonusAwarded } };
    },
    [backendMode, currentUser, loadSupabaseForUser, state.bookings, state.center, state.participants, state.scoringRules, updateLocalState]
  );

  // US-05: Manual trigger for attendance lifecycle jobs (demo/refresh)
  const runAttendanceJobs = useCallback(async (): Promise<
    ActionResult<{ noShowCount: number; completedCount: number }>
  > => {
    if (backendMode === 'supabase' && supabase) {
      try {
        const res = await runAttendanceJobsSupabase();
        if (currentUser) await loadSupabaseForUser(currentUser.id);
        return { ok: true, data: res };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Job hiba.' };
      }
    }

    let counts = { noShowCount: 0, completedCount: 0 };
    updateLocalState((prev) => {
      const res = runLocalAttendanceLifecycle(prev, new Date());
      counts = { noShowCount: res.noShowCount, completedCount: res.completedCount };
      return res.nextState;
    });
    return { ok: true, data: counts };
  }, [backendMode, currentUser, loadSupabaseForUser, updateLocalState]);

  // US-03: Build local invite view from state
  const buildLocalInviteDetails = useCallback(
    (token: string, sourceState: PalyapontPersistedState): BookingInviteDetails | null => {
      const booking = sourceState.bookings.find((b) => b.inviteToken === token.trim());
      if (!booking) return null;
      const court = sourceState.courts.find((c) => c.id === booking.courtId);
      const summary = summarizeBookingParticipants(
        booking.id,
        sourceState.participants,
        booking.participantsCount
      );
      const win = getCheckInWindowState(booking);
      const isExpired =
        win.kind === 'expired' ||
        booking.status === 'cancelled' ||
        booking.status === 'cancelled_by_closure' ||
        booking.status === 'completed' ||
        booking.status === 'no_show';

      return {
        bookingId: booking.id,
        inviteToken: booking.inviteToken ?? token,
        courtId: booking.courtId,
        courtName: court?.name ?? 'Pálya',
        sport: court?.sport ?? 'egyeb',
        centerName: sourceState.center.name,
        centerAddress: sourceState.center.address,
        centerLatitude: sourceState.center.latitude,
        centerLongitude: sourceState.center.longitude,
        date: booking.date,
        hour: booking.hour,
        organizerName: booking.userName,
        participantsCount: booking.participantsCount,
        totalPrice: booking.totalPrice,
        status: booking.status,
        isExpired,
        canCheckInWindow: win.kind === 'open' && booking.status === 'active',
        goingCount: summary.goingCount,
        notGoingCount: summary.notGoingCount,
        checkedInCount: summary.checkedInCount,
        participants: sourceState.participants
          .filter((p) => p.bookingId === booking.id)
          .map((p) => ({
            id: p.id,
            displayName: p.displayName,
            isOrganizer: p.isOrganizer,
            isRegisteredUser: Boolean(p.userId),
            rsvpStatus: p.rsvpStatus,
            rsvpAt: p.rsvpAt,
            checkedInAt: p.checkedInAt,
            checkedOutAt: p.checkedOutAt,
            checkInMethod: p.checkInMethod,
            checkInDistanceMeters: p.checkInDistanceMeters,
          })),
      };
    },
    []
  );

  const getBookingInviteDetails = useCallback(
    async (token: string): Promise<ActionResult<BookingInviteDetails>> => {
      const cleanToken = token.trim();
      const isLocalDemoToken =
        cleanToken.startsWith('demo-') || cleanToken.startsWith('local-');

      if (backendMode === 'supabase' && supabase && !isLocalDemoToken) {
        try {
          const data = await fetchBookingInviteDetailsSupabase(cleanToken);
          return { ok: true, data };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Érvénytelen meghívó.' };
        }
      }

      const localSource = state.bookings.length > 0 ? state : await loadPersistedLocalState();
      const details = buildLocalInviteDetails(cleanToken, localSource);
      if (!details) {
        return { ok: false, error: 'Érvénytelen vagy nem létező meghívó link.' };
      }
      return { ok: true, data: details };
    },
    [backendMode, buildLocalInviteDetails, state]
  );

  const respondToInvite = useCallback(
    async (
      token: string,
      rsvpStatus: 'going' | 'not_going',
      guestName?: string
    ): Promise<ActionResult<BookingInviteDetails>> => {
      const cleanToken = token.trim();
      const isLocalDemoToken =
        cleanToken.startsWith('demo-') || cleanToken.startsWith('local-');
      const guestKey = currentUser ? undefined : await getOrCreateGuestKey();

      if (backendMode === 'supabase' && supabase && !isLocalDemoToken) {
        try {
          const data = await respondToBookingInviteSupabase({
            token: cleanToken,
            rsvpStatus,
            displayName: guestName,
            guestKey,
          });
          if (currentUser) await loadSupabaseForUser(currentUser.id);
          return { ok: true, data };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Hiba a válasz mentésekor.' };
        }
      }

      const baseState = state.bookings.length > 0 ? state : await loadPersistedLocalState();
      const booking = baseState.bookings.find((b) => b.inviteToken === cleanToken);
      if (!booking) return { ok: false, error: 'Érvénytelen vagy nem létező meghívó link.' };
      if (booking.status !== 'active' || getCheckInWindowState(booking).kind === 'expired') {
        return { ok: false, error: 'Ez a meghívó már lejárt vagy a foglalás nem aktív.' };
      }

      const displayName = currentUser ? currentUser.name : (guestName ?? '').trim();
      if (!currentUser && displayName.length < 2) {
        return { ok: false, error: 'Add meg a neved (legalább 2 karakter) a visszajelzéshez.' };
      }

      const nowIso = new Date().toISOString();
      const existingIdx = baseState.participants.findIndex((p) =>
        currentUser
          ? p.bookingId === booking.id && p.userId === currentUser.id
          : p.bookingId === booking.id && p.guestKey === guestKey
      );

      const nextParticipants: BookingParticipant[] =
        existingIdx >= 0
          ? baseState.participants.map((p, idx) =>
              idx === existingIdx ? { ...p, displayName, rsvpStatus, rsvpAt: nowIso } : p
            )
          : [
              ...baseState.participants,
              {
                id: makeId('part'),
                bookingId: booking.id,
                userId: currentUser?.id ?? null,
                guestKey: currentUser ? null : guestKey,
                displayName,
                isOrganizer: currentUser ? booking.userId === currentUser.id : false,
                rsvpStatus,
                rsvpAt: nowIso,
              },
            ];

      const nextState: PalyapontPersistedState = {
        ...baseState,
        participants: nextParticipants,
      };

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextState)).catch(() => {});
      if (state.bookings.length > 0) {
        setState(nextState);
      }

      const details = buildLocalInviteDetails(cleanToken, nextState);
      if (!details) return { ok: false, error: 'Hiba a meghívó frissítésekor.' };
      return { ok: true, data: details };
    },
    [backendMode, buildLocalInviteDetails, currentUser, loadSupabaseForUser, state, setState]
  );

  const checkInInviteGuestWithGps = useCallback(
    async (
      token: string,
      coords: { latitude: number; longitude: number },
      guestName?: string,
      acceptGdpr = true
    ): Promise<ActionResult<{ distanceMeters: number; bonusAwarded: number }>> => {
      const cleanToken = token.trim();
      const isLocalDemoToken =
        cleanToken.startsWith('demo-') || cleanToken.startsWith('local-');
      const guestKey = currentUser ? undefined : await getOrCreateGuestKey();

      if (backendMode === 'supabase' && supabase && !isLocalDemoToken) {
        try {
          const res = await checkInWithGpsSupabase({
            inviteToken: cleanToken,
            latitude: coords.latitude,
            longitude: coords.longitude,
            guestKey,
            guestName,
            acceptGdpr,
          });
          if (currentUser) await loadSupabaseForUser(currentUser.id);
          return {
            ok: true,
            data: { distanceMeters: res.distanceMeters, bonusAwarded: res.bonusAwarded },
          };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Vendég GPS check-in hiba.' };
        }
      }

      const baseState = state.bookings.length > 0 ? state : await loadPersistedLocalState();
      const booking = baseState.bookings.find((b) => b.inviteToken === cleanToken);
      if (!booking) return { ok: false, error: 'Érvénytelen meghívó link.' };
      if (currentUser) {
        return checkInWithGps(booking.id, coords, acceptGdpr);
      }

      if (booking.status !== 'active') {
        return { ok: false, error: 'Csak aktív foglalásra lehet bejelentkezni.' };
      }

      const win = getCheckInWindowState(booking);
      if (win.kind !== 'open') {
        return {
          ok: false,
          error:
            win.kind === 'too_early'
              ? `A check-in kezdés előtt 15 perccel nyílik meg (${win.minutesUntilOpen} perc múlva).`
              : 'A foglalás időtartama már lejárt.',
        };
      }

      const dist = Math.round(
        calculateHaversineDistanceMeters(
          coords.latitude,
          coords.longitude,
          baseState.center.latitude,
          baseState.center.longitude
        )
      );
      if (dist > MAX_CHECKIN_DISTANCE_METERS) {
        return {
          ok: false,
          error: `Túl messze vagy a sportközponttól (${dist} m, limit: ${MAX_CHECKIN_DISTANCE_METERS} m). Kérd a recepciós kézi bejelentkeztetését.`,
        };
      }

      const existing = baseState.participants.find(
        (p) => p.bookingId === booking.id && p.guestKey === guestKey
      );
      if (existing?.checkedInAt) {
        return { ok: false, error: 'Már sikeresen bejelentkeztél erre a foglalásra.' };
      }

      const cleanName = (guestName ?? existing?.displayName ?? '').trim();
      if (cleanName.length < 2) {
        return { ok: false, error: 'Add meg a neved a vendég check-in előtt.' };
      }

      const nowIso = new Date().toISOString();
      const rules = baseState.scoringRules ?? DEFAULT_SCORING_RULES;
      const shouldAwardBonus = !booking.attendanceBonusAwarded && rules.attendanceBonus > 0;
      const bonusAwarded = shouldAwardBonus ? rules.attendanceBonus : 0;

      const partId = existing?.id ?? makeId('part');
      const nextParticipants: BookingParticipant[] = existing
        ? baseState.participants.map((p) =>
            p.id === existing.id
              ? {
                  ...p,
                  displayName: cleanName,
                  rsvpStatus: 'going',
                  checkedInAt: nowIso,
                  checkInMethod: 'gps',
                  checkInDistanceMeters: dist,
                }
              : p
          )
        : [
            ...baseState.participants,
            {
              id: partId,
              bookingId: booking.id,
              guestKey,
              displayName: cleanName,
              isOrganizer: false,
              rsvpStatus: 'going',
              rsvpAt: nowIso,
              checkedInAt: nowIso,
              checkInMethod: 'gps',
              checkInDistanceMeters: dist,
            },
          ];

      const nextCount = nextParticipants.filter(
        (p) => p.bookingId === booking.id && Boolean(p.checkedInAt)
      ).length;

      const nextState: PalyapontPersistedState = {
        ...baseState,
        participants: nextParticipants,
        bookings: baseState.bookings.map((b) =>
          b.id === booking.id
            ? {
                ...b,
                checkedInCount: nextCount,
                attendanceBonusAwarded: b.attendanceBonusAwarded || shouldAwardBonus,
              }
            : b
        ),
        users: baseState.users.map((u) => {
          if (u.id !== booking.userId || !shouldAwardBonus) return u;
          return {
            ...u,
            reliabilityPoints: Math.min(rules.maxPoints, u.reliabilityPoints + bonusAwarded),
            pointHistory: [
              {
                id: makeId('pt'),
                delta: bonusAwarded,
                reason: `Megjelenés igazolva (vendég GPS check-in) – ${booking.date}`,
                bookingId: booking.id,
                createdAt: nowIso,
              },
              ...u.pointHistory,
            ],
          };
        }),
        auditLogs: [
          {
            id: makeId('audit'),
            bookingId: booking.id,
            participantId: partId,
            action: 'gps_checkin',
            details: { distance_meters: dist, guest: true },
            createdAt: nowIso,
          },
          ...baseState.auditLogs,
        ],
      };

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextState)).catch(() => {});
      if (state.bookings.length > 0) {
        setState(nextState);
      }

      return { ok: true, data: { distanceMeters: dist, bonusAwarded } };
    },
    [backendMode, checkInWithGps, currentUser, loadSupabaseForUser, state]
  );

  // US-09: Receptionist manual check-in without GPS
  const receptionistManualCheckIn = useCallback(
    async (
      bookingId: string,
      participantId?: string | null,
      guestName?: string
    ): Promise<ActionResult<{ checkedInCount: number; bonusAwarded: number }>> => {
      if (!currentUser || !['receptionist', 'manager'].includes(currentUser.role)) {
        return { ok: false, error: 'Csak recepciós vagy vezető végezhet kézi bejelentkeztetést.' };
      }

      if (backendMode === 'supabase' && supabase) {
        try {
          const res = await receptionistManualCheckInSupabase({
            bookingId,
            participantId,
            guestName,
          });
          await loadSupabaseForUser(currentUser.id);
          return { ok: true, data: res };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Kézi check-in hiba.' };
        }
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking || booking.status !== 'active') {
        return { ok: false, error: 'Csak aktív foglalásnál használható a kézi bejelentkeztetés.' };
      }

      const nowIso = new Date().toISOString();
      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const shouldAwardBonus = !booking.attendanceBonusAwarded && rules.attendanceBonus > 0;
      const bonusAwarded = shouldAwardBonus ? rules.attendanceBonus : 0;

      let targetId = participantId ?? null;
      let targetName = (guestName ?? '').trim();

      if (targetId) {
        const existing = state.participants.find(
          (p) => p.id === targetId && p.bookingId === booking.id
        );
        if (!existing) return { ok: false, error: 'A kiválasztott résztvevő nem található.' };
        if (existing.checkedInAt) return { ok: false, error: 'Ez a résztvevő már be van jelentkezve.' };
        targetName = existing.displayName;
      } else if (!targetName) {
        const org = state.participants.find(
          (p) => p.bookingId === booking.id && p.userId === booking.userId
        );
        if (org?.checkedInAt) {
          return { ok: false, error: 'A foglaló már be van jelentkezve.' };
        }
        targetId = org?.id ?? null;
        targetName = org?.displayName ?? booking.userName;
      }

      let finalCount = 1;
      updateLocalState((prev) => {
        const newPartId = targetId ?? makeId('part');
        const exists = prev.participants.some((p) => p.id === newPartId);

        const nextParticipants: BookingParticipant[] = exists
          ? prev.participants.map((p) =>
              p.id === newPartId
                ? {
                    ...p,
                    rsvpStatus: 'going',
                    checkedInAt: nowIso,
                    checkInMethod: 'manual',
                    checkedInBy: currentUser.id,
                  }
                : p
            )
          : [
              ...prev.participants,
              {
                id: newPartId,
                bookingId: booking.id,
                userId: targetName === booking.userName && !guestName ? booking.userId : null,
                guestKey: guestName ? `manual-${Date.now()}` : null,
                displayName: targetName,
                isOrganizer: !guestName,
                rsvpStatus: 'going',
                rsvpAt: nowIso,
                checkedInAt: nowIso,
                checkInMethod: 'manual',
                checkedInBy: currentUser.id,
              },
            ];

        finalCount = nextParticipants.filter(
          (p) => p.bookingId === booking.id && Boolean(p.checkedInAt)
        ).length;

        const nextBookings = prev.bookings.map((b) =>
          b.id === booking.id
            ? {
                ...b,
                checkedInCount: finalCount,
                attendanceBonusAwarded: b.attendanceBonusAwarded || shouldAwardBonus,
              }
            : b
        );

        const nextUsers = prev.users.map((u) => {
          if (u.id !== booking.userId || !shouldAwardBonus) return u;
          return {
            ...u,
            reliabilityPoints: Math.min(rules.maxPoints, u.reliabilityPoints + bonusAwarded),
            pointHistory: [
              {
                id: makeId('pt'),
                delta: bonusAwarded,
                reason: `Megjelenés igazolva (recepciós kézi check-in) – ${booking.date}`,
                bookingId: booking.id,
                createdAt: nowIso,
              },
              ...u.pointHistory,
            ],
          };
        });

        return {
          ...prev,
          participants: nextParticipants,
          bookings: nextBookings,
          users: nextUsers,
          auditLogs: [
            {
              id: makeId('audit'),
              bookingId: booking.id,
              participantId: newPartId,
              actorUserId: currentUser.id,
              action: 'manual_checkin',
              details: { participant_name: targetName },
              createdAt: nowIso,
            },
            ...prev.auditLogs,
          ],
        };
      });

      return { ok: true, data: { checkedInCount: finalCount, bonusAwarded } };
    },
    [backendMode, currentUser, loadSupabaseForUser, state.bookings, state.participants, state.scoringRules, updateLocalState]
  );

  // US-10: Receptionist same-day no-show revert with mandatory reason
  const revertNoShow = useCallback(
    async (
      bookingId: string,
      reason: string
    ): Promise<ActionResult<{ restoredPoints: number; newStatus: BookingStatus }>> => {
      if (!currentUser || !['receptionist', 'manager'].includes(currentUser.role)) {
        return { ok: false, error: 'Csak recepciós vagy vezető vonhatja vissza a no-show státuszt.' };
      }
      const cleanReason = reason.trim();
      if (cleanReason.length < 5) {
        return { ok: false, error: 'Kötelező legalább 5 karakteres indoklást megadni.' };
      }

      if (backendMode === 'supabase' && supabase) {
        try {
          const res = await revertNoShowSupabase(bookingId, cleanReason);
          await loadSupabaseForUser(currentUser.id);
          return { ok: true, data: res };
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : 'Visszavonási hiba.' };
        }
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking) return { ok: false, error: 'A foglalás nem található.' };
      if (!canRevertNoShow(booking)) {
        return { ok: false, error: 'Csak az aznapi no-show foglalások vonhatók vissza.' };
      }

      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const restorePoints =
        booking.noShowPenaltyApplied && booking.noShowPenaltyApplied > 0
          ? booking.noShowPenaltyApplied
          : rules.noShowPenalty;

      const win = getCheckInWindowState(booking);
      const newStatus: BookingStatus = win.kind === 'expired' ? 'completed' : 'active';
      const nowIso = new Date().toISOString();
      const courtName = state.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';

      updateLocalState((prev) => ({
        ...prev,
        bookings: prev.bookings.map((b) =>
          b.id === booking.id
            ? {
                ...b,
                status: newStatus,
                noShowRevertedAt: nowIso,
                noShowRevertReason: cleanReason,
                noShowRevertedBy: currentUser.id,
                completedAt: newStatus === 'completed' ? nowIso : b.completedAt,
              }
            : b
        ),
        users: prev.users.map((u) => {
          if (u.id !== booking.userId || restorePoints <= 0) return u;
          return {
            ...u,
            reliabilityPoints: Math.min(rules.maxPoints, u.reliabilityPoints + restorePoints),
            pointHistory: [
              {
                id: makeId('pt'),
                delta: restorePoints,
                reason: `No-show visszavonva (recepció): ${cleanReason}`,
                bookingId: booking.id,
                createdAt: nowIso,
              },
              ...u.pointHistory,
            ],
          };
        }),
        notifications: [
          ...prev.notifications,
          {
            id: makeId('notif'),
            userId: booking.userId,
            title: `No-show visszavonva (+${restorePoints} pont)`,
            message: `${courtName} (${booking.date} ${formatHourRange(booking.hour)}) no-show státuszát a recepció visszavonta. Indoklás: ${cleanReason}`,
            type: 'success',
            read: false,
            createdAt: nowIso,
          },
        ],
        auditLogs: [
          {
            id: makeId('audit'),
            bookingId: booking.id,
            actorUserId: currentUser.id,
            action: 'no_show_reverted',
            details: { reason: cleanReason, restored_points: restorePoints, new_status: newStatus },
            createdAt: nowIso,
          },
          ...prev.auditLogs,
        ],
      }));

      return { ok: true, data: { restoredPoints: restorePoints, newStatus } };
    },
    [backendMode, currentUser, loadSupabaseForUser, state.bookings, state.courts, state.scoringRules, updateLocalState]
  );

  // US-14: Manager Scoring Rules configuration
  const updateScoringRules = useCallback(
    async (rules: ScoringRules): Promise<ActionResult> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak sportközpont vezető módosíthatja a pontrendszer szabályait.' };
      }
      const err = validateScoringRules(rules);
      if (err) return { ok: false, error: err };

      const normalized: ScoringRules = {
        noShowPenalty: Math.round(rules.noShowPenalty),
        lateCancelPenalty: Math.round(rules.lateCancelPenalty),
        attendanceBonus: Math.round(rules.attendanceBonus),
        restrictionThreshold: Math.round(rules.restrictionThreshold),
        maxPoints: Math.round(rules.maxPoints),
        updatedAt: new Date().toISOString(),
      };

      if (backendMode === 'supabase' && supabase) {
        try {
          await updateScoringRulesWithSupabase(normalized);
          await loadSupabaseForUser(currentUser.id);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e instanceof Error ? e.message : 'Mentési hiba.' };
        }
      }

      updateLocalState((prev) => ({
        ...prev,
        scoringRules: normalized,
      }));
      return { ok: true };
    },
    [backendMode, currentUser, loadSupabaseForUser, updateLocalState]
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
    const fresh = runLocalAttendanceLifecycle(createInitialSeedState()).nextState;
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
        acceptGdprLocation,
        checkInWithGps,
        runAttendanceJobs,
        getBookingInviteDetails,
        respondToInvite,
        checkInInviteGuestWithGps,
        receptionistManualCheckIn,
        revertNoShow,
        updateCenterSettings,
        updateScoringRules,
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
