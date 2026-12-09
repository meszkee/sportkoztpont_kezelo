import assert from 'node:assert/strict';
import test from 'node:test';

import { createInitialSeedState } from '../data/seedData';
import {
  clearOfflineCache,
  enqueueOfflineAction,
  flushOfflineQueue,
  isOfflineOrNetworkError,
  KeyValueStorage,
  loadOfflineCache,
  loadOfflineQueue,
  OFFLINE_CACHE_TTL_MS,
  saveOfflineCache,
} from '../utils/offlineStore';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
    removeItem: async (key) => {
      map.delete(key);
    },
  };
}

test('Offline cache stores snapshot with 24h TTL and detects expiration', async () => {
  const storage = createMemoryStorage();
  const seed = createInitialSeedState(new Date('2026-12-09T10:00:00Z'));
  const t0 = new Date('2026-12-09T10:00:00Z');

  await saveOfflineCache(storage, 'user-1', seed, t0);

  const valid = await loadOfflineCache(storage, 'user-1', new Date(t0.getTime() + 2 * 60 * 60 * 1000));
  if (!valid) throw new Error('Expected valid cached snapshot');
  assert.equal(valid.isExpired, false);
  assert.equal(valid.remainingMs, OFFLINE_CACHE_TTL_MS - 2 * 60 * 60 * 1000);
  assert.equal(valid.snapshot.state.courts.length, seed.courts.length);

  // Scoped to userId
  const wrongUser = await loadOfflineCache(storage, 'user-2', t0);
  assert.equal(wrongUser, null);

  // Expired after 24h + 1ms
  const expired = await loadOfflineCache(
    storage,
    'user-1',
    new Date(t0.getTime() + OFFLINE_CACHE_TTL_MS + 1)
  );
  if (!expired) throw new Error('Expected expired cached snapshot');
  assert.equal(expired.isExpired, true);
  assert.equal(expired.remainingMs, 0);

  await clearOfflineCache(storage);
  assert.equal(await loadOfflineCache(storage, 'user-1', t0), null);
});

test('Offline queue persists actions, drops cancelled temp items, and coalesces settings', async () => {
  const storage = createMemoryStorage();
  const uid = 'user-1';

  await enqueueOfflineAction(storage, uid, {
    type: 'create_booking',
    courtId: 'c1',
    dateKey: '2026-12-10',
    hour: 18,
    participantsCount: 4,
    tempBookingId: 'offline-book-1',
  });
  await enqueueOfflineAction(storage, uid, {
    type: 'mark_all_notifications_read',
  });
  await enqueueOfflineAction(storage, uid, {
    type: 'mark_all_notifications_read',
  });

  let queue = await loadOfflineQueue(storage, uid);
  assert.equal(queue.length, 2);

  // Cancelling the unsynced temp booking removes it cleanly from queue
  await enqueueOfflineAction(storage, uid, {
    type: 'cancel_booking',
    bookingId: 'offline-book-1',
  });

  queue = await loadOfflineQueue(storage, uid);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].payload.type, 'mark_all_notifications_read');
});

test('Offline queue flushes FIFO, maps temp IDs, pauses on network error, and drops fatal errors', async () => {
  const storage = createMemoryStorage();
  const uid = 'manager-1';

  await enqueueOfflineAction(storage, uid, {
    type: 'create_court',
    tempCourtId: 'offline-court-1',
    input: {
      name: 'Új Pálya',
      sport: 'foci',
      hourlyRate: 12000,
      openHour: 8,
      closeHour: 22,
      recommendedCapacity: 10,
    },
  });
  await enqueueOfflineAction(storage, uid, {
    type: 'create_closure',
    courtId: 'offline-court-1',
    startDate: '2026-12-12',
    endDate: '2026-12-12',
    reason: 'Karbantartás',
    tempClosureId: 'offline-closure-1',
  });
  await enqueueOfflineAction(storage, uid, {
    type: 'create_booking',
    courtId: 'c2',
    dateKey: '2026-12-12',
    hour: 18,
    participantsCount: 2,
    tempBookingId: 'offline-book-2',
  });

  // First flush: 1st succeeds & maps ID, 2nd hits network error -> stops & preserves remaining 2 items
  const executedFirst: string[] = [];
  const firstRun = await flushOfflineQueue(storage, uid, async (action, idMap) => {
    executedFirst.push(action.payload.type);
    if (action.payload.type === 'create_court') {
      return {
        status: 'ok',
        mappedId: { tempId: action.payload.tempCourtId, serverId: 'server-court-99' },
      };
    }
    if (action.payload.type === 'create_closure') {
      assert.equal(idMap['offline-court-1'], 'server-court-99');
      return { status: 'network_error', error: 'Failed to fetch' };
    }
    return { status: 'ok' };
  });

  assert.deepEqual(executedFirst, ['create_court', 'create_closure']);
  assert.equal(firstRun.syncedCount, 1);
  assert.equal(firstRun.remainingCount, 2);
  assert.equal(firstRun.stoppedByNetwork, true);

  // Second flush: 2nd hits fatal validation error (dropped), 3rd succeeds
  const secondRun = await flushOfflineQueue(storage, uid, async (action) => {
    if (action.payload.type === 'create_closure') {
      return { status: 'fatal_error', error: 'Ütköző lezárás' };
    }
    return { status: 'ok' };
  });

  assert.equal(secondRun.syncedCount, 1);
  assert.equal(secondRun.remainingCount, 0);
  assert.equal(secondRun.stoppedByNetwork, false);
  assert.deepEqual(secondRun.droppedErrors, ['Ütköző lezárás']);
  assert.equal((await loadOfflineQueue(storage, uid)).length, 0);
});

test('isOfflineOrNetworkError classifies network errors vs validation errors', () => {
  assert.equal(isOfflineOrNetworkError(new TypeError('Failed to fetch')), true);
  assert.equal(isOfflineOrNetworkError({ message: 'TypeError: Network request failed' }), true);
  assert.equal(isOfflineOrNetworkError({ message: 'Ez az időpont már foglalt.' }), false);
});
