import {
  PalyapontPersistedState,
  ScoringRules,
  SportCenterSettings,
  SportType,
} from '@/types/domain';

export const OFFLINE_CACHE_KEY = '@palyapont_supabase_cache_v1';
export const OFFLINE_QUEUE_KEY = '@palyapont_offline_queue_v1';
/** Offline gyorsítótár élettartama: 24 óra */
export const OFFLINE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface KeyValueStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

export interface OfflineCourtInput {
  name: string;
  sport: SportType;
  hourlyRate: number;
  openHour: number;
  closeHour: number;
  recommendedCapacity: number;
  parentCourtId?: string | null;
  isDivisibleParent?: boolean;
}

export type OfflineMutationPayload =
  | {
      type: 'create_booking';
      courtId: string;
      dateKey: string;
      hour: number;
      participantsCount: number;
      tempBookingId: string;
    }
  | { type: 'cancel_booking'; bookingId: string }
  | { type: 'accept_gdpr'; acceptedAt: string }
  | {
      type: 'gps_checkin';
      bookingId: string;
      latitude: number;
      longitude: number;
      acceptGdpr: boolean;
    }
  | {
      type: 'manual_checkin';
      bookingId: string;
      participantId?: string | null;
      guestName?: string;
    }
  | { type: 'revert_no_show'; bookingId: string; reason: string }
  | { type: 'update_scoring_rules'; rules: ScoringRules }
  | { type: 'update_center_settings'; settings: SportCenterSettings }
  | { type: 'create_court'; input: OfflineCourtInput; tempCourtId: string }
  | { type: 'update_court'; courtId: string; input: OfflineCourtInput }
  | { type: 'delete_court'; courtId: string }
  | {
      type: 'create_closure';
      courtId: string;
      startDate: string;
      endDate: string;
      reason: string;
      tempClosureId: string;
    }
  | { type: 'remove_closure'; closureId: string }
  | { type: 'mark_notification_read'; notificationId: string }
  | { type: 'mark_all_notifications_read' };

export interface OfflineQueuedAction {
  id: string;
  userId: string;
  createdAt: string;
  attempts: number;
  lastError?: string | null;
  payload: OfflineMutationPayload;
}

export interface CachedSupabaseSnapshot {
  userId: string;
  cachedAt: string;
  expiresAt: string;
  state: PalyapontPersistedState;
}

export interface OfflineCacheReadResult {
  snapshot: CachedSupabaseSnapshot;
  isExpired: boolean;
  remainingMs: number;
}

export function isOfflineOrNetworkError(errorLike: unknown): boolean {
  if (!errorLike) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }

  let message = '';
  if (errorLike instanceof Error) {
    message = `${errorLike.name} ${errorLike.message}`;
  } else if (typeof errorLike === 'string') {
    message = errorLike;
  } else if (typeof errorLike === 'object') {
    const obj = errorLike as { message?: unknown; details?: unknown; code?: unknown };
    message = `${String(obj.message ?? '')} ${String(obj.details ?? '')} ${String(obj.code ?? '')}`;
  }

  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch') ||
    lower.includes('network request failed') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('network error') ||
    lower.includes('aborterror') ||
    lower.includes('the internet connection appears to be offline')
  );
}

export async function saveOfflineCache(
  storage: KeyValueStorage,
  userId: string,
  state: PalyapontPersistedState,
  now = new Date(),
  ttlMs = OFFLINE_CACHE_TTL_MS
): Promise<CachedSupabaseSnapshot> {
  const snapshot: CachedSupabaseSnapshot = {
    userId,
    cachedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlMs).toISOString(),
    state,
  };
  await storage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(snapshot));
  return snapshot;
}

export async function loadOfflineCache(
  storage: KeyValueStorage,
  expectedUserId?: string | null,
  now = new Date()
): Promise<OfflineCacheReadResult | null> {
  try {
    const raw = await storage.getItem(OFFLINE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSupabaseSnapshot;
    if (!parsed || typeof parsed.userId !== 'string' || !parsed.state) {
      return null;
    }
    if (expectedUserId && parsed.userId !== expectedUserId) {
      return null;
    }
    const expiresMs = Date.parse(parsed.expiresAt);
    const remainingMs = Number.isFinite(expiresMs) ? expiresMs - now.getTime() : 0;
    return {
      snapshot: parsed,
      isExpired: remainingMs <= 0,
      remainingMs: Math.max(0, remainingMs),
    };
  } catch {
    return null;
  }
}

export async function clearOfflineCache(storage: KeyValueStorage): Promise<void> {
  await storage.removeItem(OFFLINE_CACHE_KEY);
}

export async function loadOfflineQueue(
  storage: KeyValueStorage,
  userId?: string | null
): Promise<OfflineQueuedAction[]> {
  try {
    const raw = await storage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineQueuedAction[];
    if (!Array.isArray(parsed)) return [];
    if (!userId) return parsed;
    return parsed.filter((item) => item.userId === userId);
  } catch {
    return [];
  }
}

export async function saveOfflineQueue(
  storage: KeyValueStorage,
  queue: OfflineQueuedAction[]
): Promise<void> {
  if (queue.length === 0) {
    await storage.removeItem(OFFLINE_QUEUE_KEY);
    return;
  }
  await storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
}

export async function clearOfflineQueue(storage: KeyValueStorage): Promise<void> {
  await storage.removeItem(OFFLINE_QUEUE_KEY);
}

export function isTempOfflineId(id: string): boolean {
  return id.startsWith('offline-');
}

/**
 * Sorba állít egy offline műveletet, és optimalizálja a még nem szinkronizált
 * ideiglenes azonosítókra hivatkozó műveleteket (pl. offline létrehozott
 * foglalás azonnali offline lemondása).
 */
export async function enqueueOfflineAction(
  storage: KeyValueStorage,
  userId: string,
  payload: OfflineMutationPayload,
  now = new Date()
): Promise<OfflineQueuedAction[]> {
  const all = await loadOfflineQueue(storage);

  // If cancelling an unsynced temp booking, drop the pending creation instead of sending both
  if (payload.type === 'cancel_booking' && isTempOfflineId(payload.bookingId)) {
    const filtered = all.filter(
      (item) =>
        !(
          item.userId === userId &&
          item.payload.type === 'create_booking' &&
          item.payload.tempBookingId === payload.bookingId
        )
    );
    await saveOfflineQueue(storage, filtered);
    return filtered.filter((item) => item.userId === userId);
  }

  // If deleting an unsynced temp court, drop its pending creation/updates/closures
  if (payload.type === 'delete_court' && isTempOfflineId(payload.courtId)) {
    const filtered = all.filter((item) => {
      if (item.userId !== userId) return true;
      if (item.payload.type === 'create_court' && item.payload.tempCourtId === payload.courtId) {
        return false;
      }
      if (item.payload.type === 'update_court' && item.payload.courtId === payload.courtId) {
        return false;
      }
      if (item.payload.type === 'create_closure' && item.payload.courtId === payload.courtId) {
        return false;
      }
      return true;
    });
    await saveOfflineQueue(storage, filtered);
    return filtered.filter((item) => item.userId === userId);
  }

  // If removing an unsynced temp closure, drop its pending creation
  if (payload.type === 'remove_closure' && isTempOfflineId(payload.closureId)) {
    const filtered = all.filter(
      (item) =>
        !(
          item.userId === userId &&
          item.payload.type === 'create_closure' &&
          item.payload.tempClosureId === payload.closureId
        )
    );
    await saveOfflineQueue(storage, filtered);
    return filtered.filter((item) => item.userId === userId);
  }

  // Coalesce repeated singleton settings/GDPR/mark_all updates per user
  let base = all;
  if (
    payload.type === 'update_scoring_rules' ||
    payload.type === 'update_center_settings' ||
    payload.type === 'mark_all_notifications_read' ||
    payload.type === 'accept_gdpr'
  ) {
    base = all.filter(
      (item) => !(item.userId === userId && item.payload.type === payload.type)
    );
  } else if (payload.type === 'mark_notification_read') {
    base = all.filter(
      (item) =>
        !(
          item.userId === userId &&
          item.payload.type === 'mark_notification_read' &&
          item.payload.notificationId === payload.notificationId
        )
    );
  }

  const nextAction: OfflineQueuedAction = {
    id: `q-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    createdAt: now.toISOString(),
    attempts: 0,
    lastError: null,
    payload,
  };

  const updated = [...base, nextAction];
  await saveOfflineQueue(storage, updated);
  return updated.filter((item) => item.userId === userId);
}

export interface ReplayExecutionResult {
  /** Ha újabb hálózati hiba történt, a szinkronizálás megáll és később újra próbálkozik. */
  status: 'ok' | 'network_error' | 'fatal_error';
  error?: string;
  /** Ideiglenes -> szerveroldali azonosító leképezése (pl. tempBookingId -> real UUID). */
  mappedId?: { tempId: string; serverId: string };
}

export interface FlushQueueSummary {
  syncedCount: number;
  remainingCount: number;
  droppedErrors: string[];
  stoppedByNetwork: boolean;
}

/**
 * Sorban végrehajtja az adott felhasználóhoz tartozó függő műveleteket.
 * Hálózati hiba esetén megáll és megőrzi a hátralévő sort; üzleti/szerverhiba
 * esetén a hibás tételt eltávolítja a sorból, hogy ne akadályozza a többit.
 */
export async function flushOfflineQueue(
  storage: KeyValueStorage,
  userId: string,
  executor: (
    action: OfflineQueuedAction,
    idMap: Record<string, string>
  ) => Promise<ReplayExecutionResult>
): Promise<FlushQueueSummary> {
  const all = await loadOfflineQueue(storage);
  const userQueue = all.filter((item) => item.userId === userId);
  const otherQueue = all.filter((item) => item.userId !== userId);

  if (userQueue.length === 0) {
    return { syncedCount: 0, remainingCount: 0, droppedErrors: [], stoppedByNetwork: false };
  }

  const idMap: Record<string, string> = {};
  const remainingUserQueue: OfflineQueuedAction[] = [];
  const droppedErrors: string[] = [];
  let syncedCount = 0;
  let stoppedByNetwork = false;

  for (let i = 0; i < userQueue.length; i++) {
    const action = userQueue[i];
    if (stoppedByNetwork) {
      remainingUserQueue.push(action);
      continue;
    }

    let result: ReplayExecutionResult;
    try {
      result = await executor(action, idMap);
    } catch (err) {
      if (isOfflineOrNetworkError(err)) {
        result = {
          status: 'network_error',
          error: err instanceof Error ? err.message : 'Hálózati hiba.',
        };
      } else {
        result = {
          status: 'fatal_error',
          error: err instanceof Error ? err.message : 'Szinkronizálási hiba.',
        };
      }
    }

    if (result.status === 'ok') {
      syncedCount += 1;
      if (result.mappedId) {
        idMap[result.mappedId.tempId] = result.mappedId.serverId;
      }
    } else if (result.status === 'network_error') {
      stoppedByNetwork = true;
      remainingUserQueue.push({
        ...action,
        attempts: action.attempts + 1,
        lastError: result.error ?? 'Hálózati hiba.',
      });
    } else {
      droppedErrors.push(result.error ?? 'Egy függő műveletet a szerver elutasított.');
    }
  }

  await saveOfflineQueue(storage, [...otherQueue, ...remainingUserQueue]);

  return {
    syncedCount,
    remainingCount: remainingUserQueue.length,
    droppedErrors,
    stoppedByNetwork,
  };
}
