import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSeedState } from '../data/seedData';
import { advanceWaitlists, hasWaitlistHold, joinLocalWaitlist } from '../utils/waitlist';

const now = new Date(2026, 11, 20, 14).getTime();

function fixture() {
  const state = createInitialSeedState();
  const booking = { ...state.bookings[0], userId: 'owner', date: '2026-12-20', hour: 17 };
  const players = state.users.filter(user => user.role === 'player');
  state.bookings = [booking];
  state.currentUserId = players[0].id;
  return { state, booking, first: players[0].id, second: players[1].id };
}

test('US-04: preserves FIFO order across users and ignores duplicate taps', () => {
  const { state, booking, first, second } = fixture();
  const start = joinLocalWaitlist(state, booking.id, first, now);
  const next = joinLocalWaitlist({ ...start, currentUserId: second }, booking.id, second, now);
  assert.equal(next.waitlists?.[booking.id].join(','), [first, second].join(','));
  assert.equal(joinLocalWaitlist(next, booking.id, second, now), next);
});

test('US-04: closes at exactly two hours and rejects stale, own and cancelled bookings', () => {
  const { state, booking, first, second } = fixture();
  assert.equal(joinLocalWaitlist(state, booking.id, first, now + 3600000), state);
  assert.equal(joinLocalWaitlist(state, booking.id, second, now), state);
  booking.userId = first;
  assert.equal(joinLocalWaitlist(state, booking.id, first, now), state);
  booking.userId = second;
  booking.status = 'cancelled';
  assert.equal(joinLocalWaitlist(state, booking.id, first, now), state);
});

test('US-04: exclusive hold, expiry, two-hour cutoff and broadcast', () => {
  const { state, booking, first, second } = fixture();
  booking.courtId = state.courts[0].id;
  booking.status = 'cancelled';
  state.waitlists = { [booking.id]: [first, second] };
  const held = advanceWaitlists(state, now);
  assert.equal(held.waitlistOffers?.[0].userId, first);
  assert.equal(hasWaitlistHold(held, booking.courtId, booking.date, booking.hour, second, now), true);
  assert.equal(hasWaitlistHold(held, booking.courtId, booking.date, booking.hour, first, now), false);
  const next = advanceWaitlists(held, now + 31 * 60000);
  assert.equal(next.waitlistOffers?.[0].userId, second);
  assert.equal(next.waitlistOffers?.[0].expiresAt, now + 3600000);
  const released = advanceWaitlists(state, now + 3600000);
  assert.equal(released.waitlistOffers?.length, 0);
  assert.equal(released.notifications.length, state.notifications.length + 2);
  assert.equal(advanceWaitlists(released, now + 3600001).notifications.length, released.notifications.length);
});
