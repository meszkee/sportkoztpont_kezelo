import { advanceWaitlists, hasWaitlistHold, joinLocalWaitlist } from '@/utils/waitlist';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';

import { AppPalette, Palette } from '@/constants/designSystem';
import { createInitialSeedState, DEMO_ACCOUNTS } from '@/data/seedData';
import { isSupabaseConfigured, probeSupabaseReachability, supabase } from '@/lib/supabase';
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
import { addPhoneReservation, type PhoneReservation } from '@/utils/phoneBooking';
import { type AccountChange, applyLocalAccountChange, INACTIVE_MESSAGE } from '@/utils/accounts';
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
  getBookingStartDate,
  getSlotState,
  isFreeCancellation,
  toDateKey,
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
import {
  clearOfflineCache,
  clearOfflineQueue,
  enqueueOfflineAction,
  flushOfflineQueue,
  isOfflineOrNetworkError,
  loadOfflineCache,
  loadOfflineQueue,
  OfflineMutationPayload,
  OfflineQueuedAction,
  ReplayExecutionResult,
  saveOfflineCache,
} from '@/utils/offlineStore';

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
    if (b.userId !== '__other_player__' && !participants.some((p) => p.bookingId === b.id && p.isOrganizer)) {
      participants.push({
        id: `part-org-${b.id}`,
        bookingId: b.id,
        userId: b.userId || null,
        guestKey: b.guestPhone ? 'phone-' + b.id : null,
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
          return advanceWaitlists(runLocalAttendanceLifecycle(candidate).nextState, Date.now());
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

function makeOfflineTempId(prefix: string): string {
  return `offline-${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
  queuedOffline?: boolean;
}

export interface SyncNotice {
  tone: 'success' | 'warning' | 'info';
  message: string;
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
  isOnline: boolean;
  isUsingOfflineCache: boolean;
  isOfflineCacheExpired: boolean;
  offlineCacheExpiresAt: string | null;
  pendingSyncCount: number;
  isSyncing: boolean;
  syncNotice: SyncNotice | null;
  dismissSyncNotice: () => void;
  syncNow: () => Promise<void>;
  state: PalyapontPersistedState;
  currentUser: User | null;
  unreadNotificationsCount: number;
  userNotifications: AppNotification[];

  // Auth (US-01)
  manageLocalAccount: (change: AccountChange) => ActionResult<{ password?: string }>;
  login: (email: string, password: string) => Promise<ActionResult<User>>;
  quickLoginDemo: (userId: string) => Promise<ActionResult<User>>;
  register: (
    payload: RegisterPayload
  ) => Promise<ActionResult<{ email: string; verificationCode?: string; needsEmailConfirmation: boolean }>>;
  verifyEmail: (email: string, code: string) => Promise<ActionResult>;
  refreshSupabaseData: () => Promise<void>;
  createPhoneBooking: (input: PhoneReservation) => Promise<ActionResult>;
  requestPasswordReset: (email: string) => Promise<ActionResult<string>>;
  deleteMyAccount: () => Promise<ActionResult>;
  logout: () => Promise<void>;

  // Bookings (US-02)
  enqueueLocalPlayer: (bookingId: string) => void;
  leaveLocalWaitlist: (bookingId: string) => void;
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
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const [isHydrated, setIsHydrated] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('dark');

  const initialOnline =
    Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true;
  const [isOnline, setIsOnline] = useState(initialOnline);
  const isOnlineRef = useRef(initialOnline);
  const [isUsingOfflineCache, setIsUsingOfflineCache] = useState(false);
  const [isOfflineCacheExpired, setIsOfflineCacheExpired] = useState(false);
  const isOfflineCacheExpiredRef = useRef(false);
  const [offlineCacheExpiresAt, setOfflineCacheExpiresAt] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const pendingSyncCountRef = useRef(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const syncInFlightRef = useRef(false);
  const [syncNotice, setSyncNotice] = useState<SyncNotice | null>(null);

  const dismissSyncNotice = useCallback(() => {
    setSyncNotice(null);
  }, []);

  const markOnline = useCallback(() => {
    isOnlineRef.current = true;
    setIsOnline(true);
  }, []);

  const markOffline = useCallback(() => {
    isOnlineRef.current = false;
    setIsOnline(false);
  }, []);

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

  const hydrateFromOfflineCache = useCallback(async (userId: string): Promise<boolean> => {
    const cached = await loadOfflineCache(AsyncStorage, userId);
    if (!cached) {
      isOfflineCacheExpiredRef.current = false;
      setIsOfflineCacheExpired(false);
      setIsUsingOfflineCache(false);
      setOfflineCacheExpiresAt(null);
      return false;
    }

    isOfflineCacheExpiredRef.current = cached.isExpired;
    setIsOfflineCacheExpired(cached.isExpired);
    setIsUsingOfflineCache(true);
    setOfflineCacheExpiresAt(cached.snapshot.expiresAt);

    if (cached.isExpired) {
      setSyncError(
        'Az offline gyorsítótár 24 órás érvényességi ideje lejárt. Csatlakozz az internethez a frissítéshez.'
      );
    } else {
      setSyncError(null);
    }

    // Keep fresher in-memory state if already hydrated for this user (e.g. pending offline edits)
    if (stateRef.current.currentUserId !== userId || stateRef.current.courts.length === 0) {
      setState(cached.snapshot.state);
    }
    return true;
  }, []);

  const executeQueuedMutation = useCallback(
    async (action: OfflineQueuedAction, idMap: Record<string, string>): Promise<ReplayExecutionResult> => {
      if (!supabase) return { status: 'network_error', error: 'Supabase nincs konfigurálva.' };
      const resolveId = (id: string) => idMap[id] ?? id;
      const p = action.payload;

      const wrapError = (err: { message: string } | null): ReplayExecutionResult => {
        if (!err) return { status: 'ok' };
        return isOfflineOrNetworkError(err)
          ? { status: 'network_error', error: err.message }
          : { status: 'fatal_error', error: err.message };
      };

      switch (p.type) {
        case 'create_booking': {
          const { data, error } = await supabase.rpc('create_palyapont_booking', {
            p_court_id: resolveId(p.courtId),
            p_date: p.dateKey,
            p_hour: p.hour,
            p_participants: p.participantsCount,
          });
          if (error) return wrapError(error);
          const createdId = (data as { id?: string } | null)?.id;
          return {
            status: 'ok',
            mappedId: createdId ? { tempId: p.tempBookingId, serverId: String(createdId) } : undefined,
          };
        }
        case 'cancel_booking': {
          const { error } = await supabase.rpc('cancel_palyapont_booking', {
            p_booking_id: resolveId(p.bookingId),
          });
          return wrapError(error);
        }
        case 'accept_gdpr': {
          const { error } = await supabase
            .from('profiles')
            .update({ gdpr_location_accepted_at: p.acceptedAt })
            .eq('id', action.userId);
          return wrapError(error);
        }
        case 'gps_checkin': {
          await checkInWithGpsSupabase({
            bookingId: resolveId(p.bookingId),
            latitude: p.latitude,
            longitude: p.longitude,
            acceptGdpr: p.acceptGdpr,
          });
          return { status: 'ok' };
        }
        case 'manual_checkin': {
          await receptionistManualCheckInSupabase({
            bookingId: resolveId(p.bookingId),
            participantId: p.participantId,
            guestName: p.guestName,
          });
          return { status: 'ok' };
        }
        case 'revert_no_show': {
          await revertNoShowSupabase(resolveId(p.bookingId), p.reason);
          return { status: 'ok' };
        }
        case 'update_scoring_rules': {
          await updateScoringRulesWithSupabase(p.rules);
          return { status: 'ok' };
        }
        case 'update_center_settings': {
          const { data, error } = await supabase
            .from('sport_center_settings')
            .upsert(
              {
                id: 1,
                name: p.settings.name.trim(),
                address: p.settings.address.trim(),
                latitude: p.settings.latitude,
                longitude: p.settings.longitude,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'id' }
            )
            .select('id')
            .maybeSingle();
          if (error) return wrapError(error);
          if (!data) {
            return {
              status: 'fatal_error',
              error: 'A központ adatai nem módosíthatók (ellenőrizd a vezetői jogosultságot / RLS-t).',
            };
          }
          return { status: 'ok' };
        }
        case 'create_court': {
          const { data, error } = await supabase
            .from('courts')
            .insert({
              name: p.input.name.trim(),
              sport: p.input.sport,
              hourly_rate: Math.round(p.input.hourlyRate),
              open_hour: Math.round(p.input.openHour),
              close_hour: Math.round(p.input.closeHour),
              recommended_capacity: Math.round(p.input.recommendedCapacity),
              parent_court_id: p.input.parentCourtId ? resolveId(p.input.parentCourtId) : null,
              is_divisible_parent: Boolean(p.input.isDivisibleParent && !p.input.parentCourtId),
            })
            .select('id')
            .single();
          if (error) return wrapError(error);
          const createdId = (data as { id?: string } | null)?.id;
          return {
            status: 'ok',
            mappedId: createdId ? { tempId: p.tempCourtId, serverId: String(createdId) } : undefined,
          };
        }
        case 'update_court': {
          const { error } = await supabase
            .from('courts')
            .update({
              name: p.input.name.trim(),
              sport: p.input.sport,
              hourly_rate: Math.round(p.input.hourlyRate),
              open_hour: Math.round(p.input.openHour),
              close_hour: Math.round(p.input.closeHour),
              recommended_capacity: Math.round(p.input.recommendedCapacity),
              parent_court_id: p.input.parentCourtId ? resolveId(p.input.parentCourtId) : null,
              is_divisible_parent: Boolean(p.input.isDivisibleParent && !p.input.parentCourtId),
            })
            .eq('id', resolveId(p.courtId));
          return wrapError(error);
        }
        case 'delete_court': {
          const { error } = await supabase.rpc('delete_palyapont_court', {
            p_court_id: resolveId(p.courtId),
          });
          return wrapError(error);
        }
        case 'create_closure': {
          const { error } = await supabase.rpc('create_palyapont_closure', {
            p_court_id: resolveId(p.courtId),
            p_start_date: p.startDate,
            p_end_date: p.endDate,
            p_reason: p.reason,
          });
          return wrapError(error);
        }
        case 'remove_closure': {
          const { error } = await supabase
            .from('court_closures')
            .delete()
            .eq('id', resolveId(p.closureId));
          return wrapError(error);
        }
        case 'mark_notification_read': {
          const { error } = await supabase
            .from('notifications')
            .update({ read: true })
            .eq('id', p.notificationId)
            .eq('user_id', action.userId);
          return wrapError(error);
        }
        case 'mark_all_notifications_read': {
          const { error } = await supabase
            .from('notifications')
            .update({ read: true })
            .eq('user_id', action.userId)
            .eq('read', false);
          return wrapError(error);
        }
      }
    },
    []
  );

  const loadSupabaseForUser = useCallback(
    async (userId: string | null, options?: { forceRefresh?: boolean }) => {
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

      const pending = await loadOfflineQueue(AsyncStorage, userId);
      pendingSyncCountRef.current = pending.length;
      setPendingSyncCount(pending.length);

      // Avoid clobbering uncommitted local edits while offline or before queue flush
      if (!options?.forceRefresh && (!isOnlineRef.current || pending.length > 0)) {
        const hasCache = await hydrateFromOfflineCache(userId);
        if (!isOnlineRef.current && hasCache) {
          return;
        }
        if (pending.length > 0) {
          return;
        }
      }

      try {
        const bundle = await fetchAuthenticatedBundle(userId);
        if (localDemoOverrideRef.current) return;
        markOnline();
        isOfflineCacheExpiredRef.current = false;
        setIsOfflineCacheExpired(false);
        setIsUsingOfflineCache(false);

        const nextState: PalyapontPersistedState = {
          center: bundle.center,
          scoringRules: bundle.scoringRules,
          users: [bundle.currentUser],
          courts: bundle.courts,
          closures: bundle.closures,
          bookings: bundle.bookings,
          waitlistOffers: bundle.waitlistOffers,
          participants: bundle.participants,
          auditLogs: bundle.auditLogs,
          notifications: bundle.notifications,
          currentUserId: bundle.currentUser.id,
        };
        const snapshot = await saveOfflineCache(AsyncStorage, userId, nextState).catch(() => null);
        if (snapshot) {
          setOfflineCacheExpiresAt(snapshot.expiresAt);
        }
        setState(nextState);
      } catch (err) {
        if (localDemoOverrideRef.current) return;
        if (isOfflineOrNetworkError(err)) {
          markOffline();
          const hasCache = await hydrateFromOfflineCache(userId);
          if (hasCache) return;
          setSyncError('Nincs internetkapcsolat és nincs mentett offline adat.');
          return;
        }
        const msg = err instanceof Error ? err.message : 'Supabase szinkronizálási hiba.';
        if (msg === INACTIVE_MESSAGE) {
          await clearOfflineCache(AsyncStorage).catch(() => {});
          await supabase?.auth.signOut({ scope: 'local' }).catch(() => {});
        }
        setSyncError(msg);
        setState(emptySupabaseShellState());
      }
    },
    [hydrateFromOfflineCache, markOffline, markOnline]
  );

  const syncPendingQueue = useCallback(
    async (explicitUserId?: string | null) => {
      if (backendMode !== 'supabase' || !supabase || localDemoOverrideRef.current) return;
      if (syncInFlightRef.current) return;

      const uid = explicitUserId ?? stateRef.current.currentUserId;
      if (!uid) return;

      const pending = await loadOfflineQueue(AsyncStorage, uid);
      pendingSyncCountRef.current = pending.length;
      setPendingSyncCount(pending.length);
      if (pending.length === 0) return;

      syncInFlightRef.current = true;
      setIsSyncing(true);
      try {
        const summary = await flushOfflineQueue(AsyncStorage, uid, executeQueuedMutation);
        pendingSyncCountRef.current = summary.remainingCount;
        setPendingSyncCount(summary.remainingCount);

        if (summary.stoppedByNetwork) {
          markOffline();
          return;
        }

        markOnline();
        await loadSupabaseForUser(uid, { forceRefresh: true });

        if (summary.droppedErrors.length > 0) {
          setSyncNotice({
            tone: 'warning',
            message:
              summary.syncedCount > 0
                ? `${summary.syncedCount} művelet szinkronizálva, ${summary.droppedErrors.length} nem teljesült: ${summary.droppedErrors[0]}`
                : `Egy függő művelet nem szinkronizálható: ${summary.droppedErrors[0]}`,
          });
        } else if (summary.syncedCount > 0) {
          setSyncNotice({
            tone: 'success',
            message: `Kapcsolat helyreállt – ${summary.syncedCount} függő művelet szinkronizálva.`,
          });
        }
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [backendMode, executeQueuedMutation, loadSupabaseForUser, markOffline, markOnline]
  );

  const enqueueOfflineMutation = useCallback(
    async (userId: string, payload: OfflineMutationPayload) => {
      const remaining = await enqueueOfflineAction(AsyncStorage, userId, payload);
      pendingSyncCountRef.current = remaining.length;
      setPendingSyncCount(remaining.length);
      setIsUsingOfflineCache(true);
    },
    []
  );

  const syncNow = useCallback(async () => {
    if (backendMode !== 'supabase' || !supabase || localDemoOverrideRef.current) return;
    const reachable = await probeSupabaseReachability();
    if (!reachable) {
      markOffline();
      return;
    }
    markOnline();
    const uid = stateRef.current.currentUserId;
    if (!uid) {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      await loadSupabaseForUser(data.session?.user?.id ?? null, { forceRefresh: true });
      return;
    }
    if (pendingSyncCountRef.current > 0) {
      await syncPendingQueue(uid);
    } else {
      await loadSupabaseForUser(uid, { forceRefresh: true });
    }
  }, [backendMode, loadSupabaseForUser, markOffline, markOnline, syncPendingQueue]);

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

          let targetUid: string | null = null;
          try {
            const { data } = await client.auth.getSession();
            targetUid = data.session?.user?.id ?? null;
          } catch {
            targetUid = null;
          }
          if (!targetUid) {
            const cachedFallback = await loadOfflineCache(AsyncStorage, null);
            if (cachedFallback && !cachedFallback.isExpired) {
              targetUid = cachedFallback.snapshot.userId;
            }
          }
          if (!active || localDemoOverrideRef.current) return;
          await loadSupabaseForUser(targetUid);
          if (active && targetUid && isOnlineRef.current) {
            await syncPendingQueue(targetUid);
          }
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
  }, [backendMode, localDemoOverride, loadSupabaseForUser, syncPendingQueue]);

  // Network connectivity listeners (Web online/offline + Native AppState + periodic probe when offline)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleOnline = () => {
        markOnline();
        if (backendMode === 'supabase') {
          syncNow();
        }
      };
      const handleOffline = () => {
        markOffline();
      };
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && backendMode === 'supabase') {
        syncNow();
      }
    });
    return () => sub.remove();
  }, [backendMode, markOffline, markOnline, syncNow]);

  useEffect(() => {
    if (backendMode !== 'supabase' || !isHydrated) return;
    if (isOnline && pendingSyncCount === 0) return;

    const timer = setInterval(async () => {
      const reachable = await probeSupabaseReachability();
      if (reachable) {
        markOnline();
        if (pendingSyncCountRef.current > 0) {
          await syncPendingQueue();
        } else if (stateRef.current.currentUserId) {
          await loadSupabaseForUser(stateRef.current.currentUserId, { forceRefresh: true });
        }
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [
    backendMode,
    isHydrated,
    isOnline,
    pendingSyncCount,
    loadSupabaseForUser,
    markOnline,
    syncPendingQueue,
  ]);

  // Auto-dismiss transient sync success banner after 5s
  useEffect(() => {
    if (!syncNotice || syncNotice.tone !== 'success') return;
    const t = setTimeout(() => setSyncNotice(null), 5000);
    return () => clearTimeout(t);
  }, [syncNotice]);

  // Realtime sync in Supabase mode when logged in (includes Sprint 2 booking_participants & scoring_rules)
  useEffect(() => {
    if (backendMode !== 'supabase' || !supabase || !state.currentUserId || !isOnline) return;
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
  }, [backendMode, isOnline, state.currentUserId, loadSupabaseForUser]);

  const updateLocalState = useCallback(
    (updater: (prev: PalyapontPersistedState) => PalyapontPersistedState) => {
      setState((prev) => {
        const updated = updater(prev);
        const next = backendMode === 'local' ? advanceWaitlists(updated, Date.now()) : updated;
        if (backendMode === 'supabase' && !localDemoOverrideRef.current) {
          if (next.currentUserId) {
            saveOfflineCache(AsyncStorage, next.currentUserId, next)
              .then((snap) => setOfflineCacheExpiresAt(snap.expiresAt))
              .catch(() => {});
          }
        } else {
          AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
        }
        return next;
      });
    },
    [backendMode]
  );

  // 30-second live refresh & attendance lifecycle polling (US-06 / US-05)
  useEffect(() => {
    if (!isHydrated || !state.currentUserId) return;
    const interval = setInterval(() => {
      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        if (pendingSyncCountRef.current > 0) {
          syncPendingQueue(state.currentUserId);
        } else {
          loadSupabaseForUser(state.currentUserId);
        }
      } else {
        updateLocalState((prev) => runLocalAttendanceLifecycle(prev, new Date()).nextState);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [backendMode, isHydrated, state.currentUserId, loadSupabaseForUser, syncPendingQueue, updateLocalState]);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId && u.isActive !== false) ?? null,
    [state.users, state.currentUserId]
  );

  const refreshSupabaseData = useCallback(async () => {
    if (backendMode !== 'supabase' || !supabase) return;
    await syncNow();
  }, [backendMode, syncNow]);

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
      if (user?.isActive === false) return { ok: false, error: INACTIVE_MESSAGE };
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
      if (user.isActive === false) return { ok: false, error: INACTIVE_MESSAGE };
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

  function manageLocalAccount(change: AccountChange): ActionResult<{ password?: string }> {
    if (backendMode !== 'local') return { ok: false, error: 'Ez a művelet csak demó módban érhető el.' };
    const id = makeId('staff');
    const password = change.kind === 'create' ? makeId('Demo') : '';
    const createdAt = new Date().toISOString();
    const apply = (snapshot: PalyapontPersistedState) =>
      applyLocalAccountChange(snapshot.users, snapshot.currentUserId, change, id, password, createdAt);
    const result = apply(state);
    if ('error' in result) return { ok: false, error: result.error };
    updateLocalState(prev => {
      const latest = prev === state ? result : apply(prev);
      return 'error' in latest ? prev : { ...prev, users: latest.users };
    });
    return { ok: true, data: { password: password || undefined } };
  }

  const ensureOfflineWritable = useCallback((): string | null => {
    if (backendMode === 'supabase' && !isOnlineRef.current && isOfflineCacheExpiredRef.current) {
      return 'Az offline gyorsítótár 24 órás érvényességi ideje lejárt. Csatlakozz az internethez a művelethez.';
    }
    return null;
  }, [backendMode]);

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
      await supabase.auth.signOut().catch(() => {});
      await clearOfflineCache(AsyncStorage).catch(() => {});
      await clearOfflineQueue(AsyncStorage).catch(() => {});
      pendingSyncCountRef.current = 0;
      setPendingSyncCount(0);
      setIsUsingOfflineCache(false);
      isOfflineCacheExpiredRef.current = false;
      setIsOfflineCacheExpired(false);
      setOfflineCacheExpiresAt(null);
      setSyncNotice(null);
      setState((prev) => ({ ...emptySupabaseShellState(), center: prev.center }));
      return;
    }
    updateLocalState((prev) => ({ ...prev, currentUserId: null }));
  }, [backendMode, state, updateLocalState]);

  async function createPhoneBooking(input: PhoneReservation): Promise<ActionResult> {
    if (!currentUser || !['receptionist', 'manager'].includes(currentUser.role) || currentUser.isActive === false) {
      return { ok: false, error: 'Nincs jogosultságod telefonos foglalást rögzíteni.' };
    }
    try {
      if (backendMode === 'local') {
        const now = new Date();
        const token = generateInviteToken();
        const next = addPhoneReservation(state, input, now, token);
        updateLocalState(prev => {
          if (prev === state) return next;
          if (prev.currentUserId !== currentUser.id) return prev;
          try {
            return addPhoneReservation(prev, input, now, token);
          } catch {
            return prev;
          }
        });
      } else {
        if (!supabase || !isOnlineRef.current) throw new Error('A telefonos foglaláshoz internetkapcsolat kell.');
        const { error } = await supabase.rpc('create_phone_booking', {
          p_phone: input.phone,
          p_player_id: input.playerId,
          p_guest_name: input.guestName,
          p_court: input.courtId,
          p_date: input.date,
          p_hour: input.hour,
          p_count: input.participants,
        });
        if (error) throw new Error(error.message);
        await loadSupabaseForUser(currentUser.id);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Sikertelen telefonos foglalás.' };
    }
  }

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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const { error } = await supabase.rpc('create_palyapont_booking', {
            p_court_id: courtId,
            p_date: dateKey,
            p_hour: hour,
            p_participants: participantsCount,
          });
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else {
            await loadSupabaseForUser(currentUser.id);
            return { ok: true };
          }
        } catch (err) {
          if (!isOfflineOrNetworkError(err)) {
            return { ok: false, error: err instanceof Error ? err.message : 'Foglalási hiba.' };
          }
          markOffline();
        }
      }

      const court = state.courts.find((c) => c.id === courtId);
      if (!court || court.isArchived) {
        return { ok: false, error: 'Ez a pálya már nem aktív.' };
      }
      const nowDate = new Date();
      const todayKey = toDateKey(nowDate);
      const maxDate = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate() + 13);
      const maxDateKey = toDateKey(maxDate);
      if (dateKey < todayKey || dateKey > maxDateKey) {
        return { ok: false, error: 'Csak a következő 14 napra lehet időpontot foglalni.' };
      }
      if (hour < court.openHour || hour >= court.closeHour) {
        return { ok: false, error: 'A kiválasztott időpont nyitvatartási időn kívül esik.' };
      }

      const dayBookingCount = state.bookings.filter(
        (b) => b.userId === currentUser.id && b.status === 'active' && b.date === dateKey
      ).length;
      if (dayBookingCount >= 3) {
        return { ok: false, error: 'Egy napra legfeljebb 3 aktív foglalásod lehet.' };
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

      if (hasWaitlistHold(state, courtId, dateKey, hour, currentUser.id)) {
        return { ok: false, error: 'Ez az időpont jelenleg egy várólistás játékosnak van fenntartva.' };
      }
      const safeCount = Math.max(1, Math.min(40, Math.round(participantsCount)));
      const nowIso = new Date().toISOString();
      const newBookingId =
        backendMode === 'supabase' ? makeOfflineTempId('book') : makeId('book');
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'create_booking',
          courtId,
          dateKey,
          hour,
          participantsCount: safeCount,
          tempBookingId: newBookingId,
        });
        return { ok: true, queuedOffline: true };
      }

      return { ok: true };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      state,
      updateLocalState,
    ]
  );

  const cancelBooking = useCallback(
    async (bookingId: string): Promise<ActionResult<{ penalized: boolean }>> => {
      if (!currentUser) return { ok: false, error: 'Nincs bejelentkezett felhasználó.' };

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const { data, error } = await supabase.rpc('cancel_palyapont_booking', {
            p_booking_id: bookingId,
          });
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else {
            await loadSupabaseForUser(currentUser.id);
            const penalized = Boolean((data as { penalized?: boolean } | null)?.penalized);
            return { ok: true, data: { penalized } };
          }
        } catch (err) {
          if (!isOfflineOrNetworkError(err)) {
            return { ok: false, error: err instanceof Error ? err.message : 'Lemondási hiba.' };
          }
          markOffline();
        }
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking || booking.status !== 'active') {
        return { ok: false, error: 'A foglalás nem található vagy már nem aktív.' };
      }
      if (
        booking.userId !== currentUser.id &&
        currentUser.role !== 'manager' &&
        currentUser.role !== 'receptionist'
      ) {
        return { ok: false, error: 'Nincs jogosultságod a foglalás lemondásához.' };
      }
      if (
        (booking.checkedInCount ?? 0) > 0 ||
        getBookingStartDate(booking).getTime() <= Date.now()
      ) {
        return {
          ok: false,
          error: 'Megkezdett vagy már bejelentkezett foglalást nem lehet lemondani.',
        };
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
          notifications: booking.userId ? [...prev.notifications, notif] : prev.notifications,
        };
      });

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'cancel_booking',
          bookingId,
        });
        return { ok: true, data: { penalized: shouldPenalize }, queuedOffline: true };
      }

      return { ok: true, data: { penalized: shouldPenalize } };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      state.bookings,
      state.courts,
      state.scoringRules,
      updateLocalState,
    ]
  );

  // US-05: GDPR Location Acceptance
  const acceptGdprLocation = useCallback(async () => {
    if (!currentUser) return;
    if (ensureOfflineWritable()) return;
    const nowIso = new Date().toISOString();
    if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
      try {
        const { error } = await supabase
          .from('profiles')
          .update({ gdpr_location_accepted_at: nowIso })
          .eq('id', currentUser.id);
        if (!error) {
          updateLocalState((prev) => ({
            ...prev,
            users: prev.users.map((u) =>
              u.id === currentUser.id ? { ...u, gdprLocationAcceptedAt: nowIso } : u
            ),
          }));
          return;
        }
        if (!isOfflineOrNetworkError(error)) return;
        markOffline();
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) return;
        markOffline();
      }
    }

    updateLocalState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, gdprLocationAcceptedAt: nowIso } : u
      ),
    }));

    if (backendMode === 'supabase') {
      await enqueueOfflineMutation(currentUser.id, {
        type: 'accept_gdpr',
        acceptedAt: nowIso,
      });
    }
  }, [
    backendMode,
    currentUser,
    enqueueOfflineMutation,
    ensureOfflineWritable,
    markOffline,
    updateLocalState,
  ]);

  // US-05: GPS Check-in ("Megérkeztem")
  const checkInWithGps = useCallback(
    async (
      bookingId: string,
      coords: { latitude: number; longitude: number },
      acceptGdpr: boolean
    ): Promise<ActionResult<{ distanceMeters: number; bonusAwarded: number }>> => {
      if (!currentUser) return { ok: false, error: 'Bejelentkezés szükséges.' };

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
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
          if (!isOfflineOrNetworkError(err)) {
            return { ok: false, error: err instanceof Error ? err.message : 'GPS check-in hiba.' };
          }
          markOffline();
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
      const shouldAwardBonus = !booking.guestPhone && !booking.attendanceBonusAwarded && rules.attendanceBonus > 0;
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'gps_checkin',
          bookingId,
          latitude: coords.latitude,
          longitude: coords.longitude,
          acceptGdpr,
        });
        return { ok: true, data: { distanceMeters: dist, bonusAwarded }, queuedOffline: true };
      }

      return { ok: true, data: { distanceMeters: dist, bonusAwarded } };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      state.bookings,
      state.center,
      state.participants,
      state.scoringRules,
      updateLocalState,
    ]
  );

  // US-05: Manual trigger for attendance lifecycle jobs (demo/refresh)
  const runAttendanceJobs = useCallback(async (): Promise<
    ActionResult<{ noShowCount: number; completedCount: number }>
  > => {
    if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
      try {
        const res = await runAttendanceJobsSupabase();
        if (currentUser) await loadSupabaseForUser(currentUser.id);
        return { ok: true, data: res };
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) {
          return { ok: false, error: err instanceof Error ? err.message : 'Job hiba.' };
        }
        markOffline();
      }
    }

    let counts = { noShowCount: 0, completedCount: 0 };
    updateLocalState((prev) => {
      const res = runLocalAttendanceLifecycle(prev, new Date());
      counts = { noShowCount: res.noShowCount, completedCount: res.completedCount };
      return res.nextState;
    });
    return { ok: true, data: counts };
  }, [backendMode, currentUser, loadSupabaseForUser, markOffline, updateLocalState]);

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
      const shouldAwardBonus = !booking.guestPhone && !booking.attendanceBonusAwarded && rules.attendanceBonus > 0;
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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const res = await receptionistManualCheckInSupabase({
            bookingId,
            participantId,
            guestName,
          });
          await loadSupabaseForUser(currentUser.id);
          return { ok: true, data: res };
        } catch (err) {
          if (!isOfflineOrNetworkError(err)) {
            return { ok: false, error: err instanceof Error ? err.message : 'Kézi check-in hiba.' };
          }
          markOffline();
        }
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking || booking.status !== 'active') {
        return { ok: false, error: 'Csak aktív foglalásnál használható a kézi bejelentkeztetés.' };
      }

      const nowIso = new Date().toISOString();
      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const shouldAwardBonus = !booking.guestPhone && !booking.attendanceBonusAwarded && rules.attendanceBonus > 0;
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
          (p) => p.bookingId === booking.id && p.isOrganizer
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'manual_checkin',
          bookingId,
          participantId,
          guestName,
        });
        return { ok: true, data: { checkedInCount: finalCount, bonusAwarded }, queuedOffline: true };
      }

      return { ok: true, data: { checkedInCount: finalCount, bonusAwarded } };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      state.bookings,
      state.participants,
      state.scoringRules,
      updateLocalState,
    ]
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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const res = await revertNoShowSupabase(bookingId, cleanReason);
          await loadSupabaseForUser(currentUser.id);
          return { ok: true, data: res };
        } catch (err) {
          if (!isOfflineOrNetworkError(err)) {
            return { ok: false, error: err instanceof Error ? err.message : 'Visszavonási hiba.' };
          }
          markOffline();
        }
      }

      const booking = state.bookings.find((b) => b.id === bookingId);
      if (!booking) return { ok: false, error: 'A foglalás nem található.' };
      if (!canRevertNoShow(booking)) {
        return { ok: false, error: 'Csak az aznapi no-show foglalások vonhatók vissza.' };
      }

      const rules = state.scoringRules ?? DEFAULT_SCORING_RULES;
      const restorePoints = booking.guestPhone ? 0 : booking.noShowPenaltyApplied ?? rules.noShowPenalty;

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
        notifications: booking.guestPhone ? prev.notifications : [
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'revert_no_show',
          bookingId,
          reason: cleanReason,
        });
        return {
          ok: true,
          data: { restoredPoints: restorePoints, newStatus },
          queuedOffline: true,
        };
      }

      return { ok: true, data: { restoredPoints: restorePoints, newStatus } };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      state.bookings,
      state.courts,
      state.scoringRules,
      updateLocalState,
    ]
  );

  // US-14: Manager Scoring Rules configuration
  const updateScoringRules = useCallback(
    async (rules: ScoringRules): Promise<ActionResult> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak sportközpont vezető módosíthatja a pontrendszer szabályait.' };
      }
      const err = validateScoringRules(rules);
      if (err) return { ok: false, error: err };

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      const normalized: ScoringRules = {
        noShowPenalty: Math.round(rules.noShowPenalty),
        lateCancelPenalty: Math.round(rules.lateCancelPenalty),
        attendanceBonus: Math.round(rules.attendanceBonus),
        restrictionThreshold: Math.round(rules.restrictionThreshold),
        maxPoints: Math.round(rules.maxPoints),
        updatedAt: new Date().toISOString(),
      };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          await updateScoringRulesWithSupabase(normalized);
          await loadSupabaseForUser(currentUser.id);
          return { ok: true };
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) {
            return { ok: false, error: e instanceof Error ? e.message : 'Mentési hiba.' };
          }
          markOffline();
        }
      }

      updateLocalState((prev) => ({
        ...prev,
        scoringRules: normalized,
      }));

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'update_scoring_rules',
          rules: normalized,
        });
        return { ok: true, queuedOffline: true };
      }

      return { ok: true };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      updateLocalState,
    ]
  );

  const updateCenterSettings = useCallback(
    async (settings: SportCenterSettings): Promise<ActionResult> => {
      if (currentUser?.role !== 'manager') {
        return { ok: false, error: 'Csak sportközpont vezető módosíthatja a beállításokat.' };
      }
      if (!settings.name.trim() || !settings.address.trim()) {
        return { ok: false, error: 'A sportközpont neve és címe kötelező.' };
      }
      const lat = Number(settings.latitude);
      const lng = Number(settings.longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        return { ok: false, error: 'Érvénytelen szélességi koordináta (−90 és 90 között adj meg számot).' };
      }
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        return { ok: false, error: 'Érvénytelen hosszúsági koordináta (−180 és 180 között adj meg számot).' };
      }

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      const normalizedSettings: SportCenterSettings = {
        name: settings.name.trim(),
        address: settings.address.trim(),
        latitude: lat,
        longitude: lng,
      };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const { data, error } = await supabase
            .from('sport_center_settings')
            .upsert(
              {
                id: 1,
                name: normalizedSettings.name,
                address: normalizedSettings.address,
                latitude: normalizedSettings.latitude,
                longitude: normalizedSettings.longitude,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'id' }
            )
            .select('id')
            .maybeSingle();
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else if (!data) {
            return {
              ok: false,
              error: 'A központ adatai nem módosíthatók (ellenőrizd a vezetői jogosultságot / RLS-t).',
            };
          } else {
            await loadSupabaseForUser(currentUser.id);
            return { ok: true };
          }
        } catch (err) {
          if (!isOfflineOrNetworkError(err)) {
            return { ok: false, error: err instanceof Error ? err.message : 'Mentési hiba.' };
          }
          markOffline();
        }
      }

      updateLocalState((prev) => ({
        ...prev,
        center: normalizedSettings,
      }));

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'update_center_settings',
          settings: normalizedSettings,
        });
        return { ok: true, queuedOffline: true };
      }

      return { ok: true };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      updateLocalState,
    ]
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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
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
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else {
            await loadSupabaseForUser(currentUser.id);
            return { ok: true };
          }
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) {
            return { ok: false, error: e instanceof Error ? e.message : 'Létrehozási hiba.' };
          }
          markOffline();
        }
      }

      const tempCourtId = backendMode === 'supabase' ? makeOfflineTempId('court') : makeId('court');
      const newCourt: Court = {
        id: tempCourtId,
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'create_court',
          input,
          tempCourtId,
        });
        return { ok: true, queuedOffline: true };
      }

      return { ok: true };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      updateLocalState,
    ]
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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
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
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else {
            await loadSupabaseForUser(currentUser.id);
            return { ok: true };
          }
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) {
            return { ok: false, error: e instanceof Error ? e.message : 'Módosítási hiba.' };
          }
          markOffline();
        }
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'update_court',
          courtId,
          input,
        });
        return { ok: true, queuedOffline: true };
      }

      return { ok: true };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      updateLocalState,
    ]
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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const { data, error } = await supabase.rpc('delete_palyapont_court', {
            p_court_id: courtId,
          });
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else {
            await loadSupabaseForUser(currentUser.id);
            const cancelledCount = Number(
              (data as { cancelled_count?: number } | null)?.cancelled_count ?? 0
            );
            return { ok: true, data: { cancelledCount } };
          }
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) {
            return { ok: false, error: e instanceof Error ? e.message : 'Törlési hiba.' };
          }
          markOffline();
        }
      }

      const affected = getAffectedBookingsForCourtDeletion(courtId);
      const nowIso = new Date().toISOString();
      updateLocalState((prev) => {
        const affectedIds = new Set(affected.map((b) => b.id));
        const nextNotifications: AppNotification[] = affected.filter(b => b.userId).map((b) => {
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
          courts: prev.courts.map((c) => {
            if (c.id === courtId) {
              return { ...c, isArchived: true, parentCourtId: null, isDivisibleParent: false };
            }
            if (c.parentCourtId === courtId) {
              return { ...c, parentCourtId: null };
            }
            return c;
          }),
          closures: prev.closures.filter((cl) => cl.courtId !== courtId),
          bookings: prev.bookings.map((b) =>
            affectedIds.has(b.id)
              ? { ...b, status: 'cancelled_by_closure' as const, cancelledAt: nowIso }
              : b
          ),
          notifications: [...prev.notifications, ...nextNotifications],
        };
      });

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'delete_court',
          courtId,
        });
        return { ok: true, data: { cancelledCount: affected.length }, queuedOffline: true };
      }

      return { ok: true, data: { cancelledCount: affected.length } };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      getAffectedBookingsForCourtDeletion,
      loadSupabaseForUser,
      markOffline,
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

      const offlineBlocked = ensureOfflineWritable();
      if (offlineBlocked) return { ok: false, error: offlineBlocked };

      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const { data, error } = await supabase.rpc('create_palyapont_closure', {
            p_court_id: courtId,
            p_start_date: startDate,
            p_end_date: endDate,
            p_reason: reason.trim(),
          });
          if (error) {
            if (!isOfflineOrNetworkError(error)) {
              return { ok: false, error: error.message };
            }
            markOffline();
          } else {
            await loadSupabaseForUser(currentUser.id);
            const cancelledCount = Number(
              (data as { cancelled_count?: number } | null)?.cancelled_count ?? 0
            );
            return { ok: true, data: { cancelledCount } };
          }
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) {
            return { ok: false, error: e instanceof Error ? e.message : 'Lezárási hiba.' };
          }
          markOffline();
        }
      }

      const affected = getAffectedBookingsForClosure(courtId, startDate, endDate);
      const nowIso = new Date().toISOString();
      const targetCourt = state.courts.find((c) => c.id === courtId);

      const tempClosureId =
        backendMode === 'supabase' ? makeOfflineTempId('closure') : makeId('closure');
      const newClosure: CourtClosure = {
        id: tempClosureId,
        courtId,
        startDate,
        endDate,
        reason: reason.trim(),
        createdAt: nowIso,
      };

      updateLocalState((prev) => {
        const affectedIds = new Set(affected.map((b) => b.id));
        const nextNotifications: AppNotification[] = affected.filter(b => b.userId).map((b) => {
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

      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'create_closure',
          courtId,
          startDate,
          endDate,
          reason: reason.trim(),
          tempClosureId,
        });
        return { ok: true, data: { cancelledCount: affected.length }, queuedOffline: true };
      }

      return { ok: true, data: { cancelledCount: affected.length } };
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      getAffectedBookingsForClosure,
      loadSupabaseForUser,
      markOffline,
      state.courts,
      updateLocalState,
    ]
  );

  const removeClosure = useCallback(
    async (closureId: string) => {
      if (currentUser?.role !== 'manager') return;
      if (ensureOfflineWritable()) return;
      if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
        try {
          const { error } = await supabase.from('court_closures').delete().eq('id', closureId);
          if (!error) {
            await loadSupabaseForUser(currentUser.id);
            return;
          }
          if (!isOfflineOrNetworkError(error)) return;
          markOffline();
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) return;
          markOffline();
        }
      }
      updateLocalState((prev) => ({
        ...prev,
        closures: prev.closures.filter((cl) => cl.id !== closureId),
      }));
      if (backendMode === 'supabase') {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'remove_closure',
          closureId,
        });
      }
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      loadSupabaseForUser,
      markOffline,
      updateLocalState,
    ]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (backendMode === 'supabase' && supabase && currentUser && isOnlineRef.current) {
        try {
          const { error } = await supabase
            .from('notifications')
            .update({ read: true })
            .eq('id', notificationId)
            .eq('user_id', currentUser.id);
          if (!error) {
            updateLocalState((prev) => ({
              ...prev,
              notifications: prev.notifications.map((n) =>
                n.id === notificationId ? { ...n, read: true } : n
              ),
            }));
            return;
          }
          if (!isOfflineOrNetworkError(error)) return;
          markOffline();
        } catch (e) {
          if (!isOfflineOrNetworkError(e)) return;
          markOffline();
        }
      }
      updateLocalState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) =>
          n.id === notificationId ? { ...n, read: true } : n
        ),
      }));
      if (backendMode === 'supabase' && currentUser && !ensureOfflineWritable()) {
        await enqueueOfflineMutation(currentUser.id, {
          type: 'mark_notification_read',
          notificationId,
        });
      }
    },
    [
      backendMode,
      currentUser,
      enqueueOfflineMutation,
      ensureOfflineWritable,
      markOffline,
      updateLocalState,
    ]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!currentUser) return;
    if (backendMode === 'supabase' && supabase && isOnlineRef.current) {
      try {
        const { error } = await supabase
          .from('notifications')
          .update({ read: true })
          .eq('user_id', currentUser.id)
          .eq('read', false);
        if (!error) {
          updateLocalState((prev) => ({
            ...prev,
            notifications: prev.notifications.map((n) =>
              n.userId === currentUser.id ? { ...n, read: true } : n
            ),
          }));
          return;
        }
        if (!isOfflineOrNetworkError(error)) return;
        markOffline();
      } catch (e) {
        if (!isOfflineOrNetworkError(e)) return;
        markOffline();
      }
    }
    updateLocalState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === currentUser.id ? { ...n, read: true } : n
      ),
    }));
    if (backendMode === 'supabase' && !ensureOfflineWritable()) {
      await enqueueOfflineMutation(currentUser.id, {
        type: 'mark_all_notifications_read',
      });
    }
  }, [
    backendMode,
    currentUser,
    enqueueOfflineMutation,
    ensureOfflineWritable,
    markOffline,
    updateLocalState,
  ]);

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
        isOnline,
        isUsingOfflineCache,
        isOfflineCacheExpired,
        offlineCacheExpiresAt,
        pendingSyncCount,
        isSyncing,
        syncNotice,
        dismissSyncNotice,
        syncNow,
        state,
        currentUser,
        unreadNotificationsCount,
        userNotifications,
        login,
        manageLocalAccount,
        quickLoginDemo,
        register,
        verifyEmail,
        refreshSupabaseData,
        createPhoneBooking,
        requestPasswordReset: async (rawEmail: string): Promise<ActionResult<string>> => {
          const cleanEmail = normalizeEmail(rawEmail);
          if (!isValidEmail(cleanEmail)) {
            return { ok: false, error: 'Add meg az érvényes e-mail-címedet a fenti mezőben.' };
          }
          if (backendMode === 'supabase' && supabase) {
            if (!isOnlineRef.current) {
              return { ok: false, error: 'A jelszó-visszaállításhoz internetkapcsolat szükséges.' };
            }
            try {
              const redirectTo =
                Platform.OS === 'web' && typeof window !== 'undefined'
                  ? `${window.location.origin}/login`
                  : undefined;
              const { error } = await supabase.auth.resetPasswordForEmail(
                cleanEmail,
                redirectTo ? { redirectTo } : undefined
              );
              if (error) {
                return { ok: false, error: error.message };
              }
              return {
                ok: true,
                data: 'Elküldtük a jelszó-visszaállító linket az e-mail-címedre (ellenőrizd a spam mappát is).',
              };
            } catch (err) {
              return {
                ok: false,
                error: err instanceof Error ? err.message : 'Nem sikerült elküldeni a visszaállító linket.',
              };
            }
          }
          return {
            ok: true,
            data: 'Helyi demó módban nincs e-mail küldés — használd a beépített demó fiókokat.',
          };
        },
        deleteMyAccount: async (): Promise<ActionResult> => {
          if (!currentUser) {
            return { ok: false, error: 'Nincs bejelentkezett felhasználó.' };
          }
          if (currentUser.role !== 'player') {
            return { ok: false, error: 'Dolgozói fiókot a vezető tud inaktiválni.' };
          }
          if (backendMode === 'supabase' && supabase) {
            if (!isOnlineRef.current) {
              return { ok: false, error: 'A fiók törléséhez internetkapcsolat szükséges.' };
            }
            try {
              const { error } = await supabase.rpc('delete_my_account');
              if (error) return { ok: false, error: error.message };
              await logout();
              return { ok: true };
            } catch (err) {
              return {
                ok: false,
                error: err instanceof Error ? err.message : 'A fiók törlése sikertelen.',
              };
            }
          }
          const nowMs = Date.now();
          const nowIso = new Date(nowMs).toISOString();
          updateLocalState((prev) => {
            const nextWaitlists = { ...(prev.waitlists ?? {}) };
            for (const key of Object.keys(nextWaitlists)) {
              const filtered = (nextWaitlists[key] ?? []).filter((id) => id !== currentUser.id);
              if (filtered.length > 0) nextWaitlists[key] = filtered;
              else delete nextWaitlists[key];
            }
            return {
              ...prev,
              bookings: prev.bookings.map((b) =>
                b.userId === currentUser.id &&
                b.status === 'active' &&
                getBookingStartDate(b).getTime() > nowMs
                  ? { ...b, status: 'cancelled' as const, cancelledAt: nowIso }
                  : b
              ),
              waitlists: nextWaitlists,
              users: prev.users.map((u) =>
                u.id === currentUser.id
                  ? {
                      ...u,
                      name: 'Törölt felhasználó',
                      email: `deleted-${u.id}@deleted.local`,
                      phone: '',
                      isActive: false,
                      blockReason: 'Felhasználó által törölt fiók',
                    }
                  : u
              ),
            };
          });
          await logout();
          return { ok: true };
        },
        logout,
        enqueueLocalPlayer: (bookingId) => {
          if (backendMode !== 'local' || !currentUser) return;
          const now = Date.now();
          updateLocalState(prev => joinLocalWaitlist(prev, bookingId, currentUser.id, now));
        },
        leaveLocalWaitlist: (bookingId) => {
          if (backendMode !== 'local' || !currentUser) return;
          updateLocalState((prev) => {
            const existing = prev.waitlists?.[bookingId];
            if (!existing) return prev;
            const filtered = existing.filter((id) => id !== currentUser.id);
            const nextWaitlists = { ...(prev.waitlists ?? {}) };
            if (filtered.length > 0) nextWaitlists[bookingId] = filtered;
            else delete nextWaitlists[bookingId];
            return { ...prev, waitlists: nextWaitlists };
          });
        },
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
