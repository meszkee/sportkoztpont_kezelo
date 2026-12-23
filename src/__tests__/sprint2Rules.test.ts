import assert from 'node:assert/strict';
import test from 'node:test';

import { createInitialSeedState } from '../data/seedData';
import type { PalyapontPersistedState } from '../types/domain';
import { runLocalAttendanceLifecycle } from '../utils/attendanceLifecycle';
import {
  calculateHaversineDistanceMeters,
  canRevertNoShow,
  getCheckInWindowState,
  isBookingLiveNow,
  MAX_CHECKIN_DISTANCE_METERS,
  summarizeBookingParticipants,
  validateScoringRules,
} from '../utils/attendanceRules';
import {
  checkUserBookingLimit,
  getSlotState,
  toDateKey,
} from '../utils/bookingRules';
import { normalizePhone } from '../utils/crypto';

test('US-05 Haversine distance checks 150 m perimeter accurately', () => {
  const centerLat = 47.4735;
  const centerLng = 19.0558;

  const samePoint = calculateHaversineDistanceMeters(centerLat, centerLng, centerLat, centerLng);
  assert.equal(Math.round(samePoint), 0);

  const nearPoint = calculateHaversineDistanceMeters(centerLat, centerLng, centerLat + 0.0008, centerLng);
  assert.ok(nearPoint > 70 && nearPoint < MAX_CHECKIN_DISTANCE_METERS);

  const farPoint = calculateHaversineDistanceMeters(centerLat, centerLng, centerLat + 0.004, centerLng);
  assert.ok(farPoint > MAX_CHECKIN_DISTANCE_METERS);
});

test('US-05 Check-in window opens 15 min before start and closes at slot end', () => {
  const booking = { date: '2026-12-02', hour: 18, status: 'active' as const };

  const tooEarly = new Date(2026, 11, 2, 17, 40, 0);
  assert.equal(getCheckInWindowState(booking, tooEarly).kind, 'too_early');
  assert.equal(isBookingLiveNow(booking, tooEarly), false);

  const justOpen = new Date(2026, 11, 2, 17, 45, 0);
  assert.equal(getCheckInWindowState(booking, justOpen).kind, 'open');
  assert.equal(isBookingLiveNow(booking, justOpen), true);

  const duringMatch = new Date(2026, 11, 2, 18, 30, 0);
  assert.equal(getCheckInWindowState(booking, duringMatch).kind, 'open');

  const expired = new Date(2026, 11, 2, 19, 1, 0);
  assert.equal(getCheckInWindowState(booking, expired).kind, 'expired');
  assert.equal(isBookingLiveNow(booking, expired), false);
});

test('US-06 / US-03 Participant summary categorizes arrived, going, and declined', () => {
  const summary = summarizeBookingParticipants(
    'b-1',
    [
      {
        id: 'p1',
        bookingId: 'b-1',
        displayName: 'Org',
        isOrganizer: true,
        rsvpStatus: 'going',
        rsvpAt: '2026-12-02T10:00:00Z',
        checkedInAt: '2026-12-02T17:55:00Z',
        checkInMethod: 'gps',
      },
      {
        id: 'p2',
        bookingId: 'b-1',
        displayName: 'Vendég 1',
        isOrganizer: false,
        rsvpStatus: 'going',
        rsvpAt: '2026-12-02T11:00:00Z',
      },
      {
        id: 'p3',
        bookingId: 'b-1',
        displayName: 'Vendég 2',
        isOrganizer: false,
        rsvpStatus: 'not_going',
        rsvpAt: '2026-12-02T12:00:00Z',
      },
    ],
    6
  );

  assert.equal(summary.checkedInCount, 1);
  assert.equal(summary.goingCount, 2);
  assert.equal(summary.notGoingCount, 1);
  assert.equal(summary.remainingPendingSlots, 4);
  assert.equal(summary.confirmedNotArrived[0].displayName, 'Vendég 1');
});

test('US-14 Scoring rules validation & dynamic threshold limit', () => {
  assert.equal(
    validateScoringRules({
      noShowPenalty: 25,
      lateCancelPenalty: 15,
      attendanceBonus: 10,
      restrictionThreshold: 60,
      maxPoints: 100,
    }),
    null
  );

  assert.ok(
    validateScoringRules({
      noShowPenalty: 20,
      lateCancelPenalty: 10,
      attendanceBonus: 5,
      restrictionThreshold: 120,
      maxPoints: 100,
    }) !== null
  );

  const seed = createInitialSeedState(new Date(2026, 11, 2, 12, 0, 0));
  const player = { ...seed.users[0], reliabilityPoints: 55 };
  const oneFutureBooking = [
    {
      ...seed.bookings[0],
      userId: player.id,
      date: '2026-12-05',
      hour: 18,
      status: 'active' as const,
    },
  ];

  // With default threshold 50 -> allowed; with custom threshold 60 -> restricted
  assert.equal(
    checkUserBookingLimit(player, oneFutureBooking, new Date(2026, 11, 2, 12, 0, 0), 50).allowed,
    true
  );
  assert.equal(
    checkUserBookingLimit(player, oneFutureBooking, new Date(2026, 11, 2, 12, 0, 0), 60).allowed,
    false
  );

  // Receptionist & manager cannot book courts
  const receptionist = seed.users.find((u) => u.role === 'receptionist')!;
  const manager = seed.users.find((u) => u.role === 'manager')!;
  assert.equal(checkUserBookingLimit(receptionist, []).allowed, false);
  assert.equal(checkUserBookingLimit(manager, []).allowed, false);
});

test('US-10 Same-day no-show revert eligibility', () => {
  const now = new Date(2026, 11, 2, 14, 0, 0);
  const todayKey = toDateKey(now);

  assert.equal(canRevertNoShow({ status: 'no_show', date: todayKey }, now), true);
  assert.equal(canRevertNoShow({ status: 'no_show', date: '2026-12-01' }, now), false);
  assert.equal(canRevertNoShow({ status: 'active', date: todayKey }, now), false);
});

test('US-05 Automated 15-min no-show and end-of-slot auto-checkout lifecycle', () => {
  const base = createInitialSeedState(new Date(2026, 11, 2, 12, 0, 0));
  const testState: PalyapontPersistedState = {
    ...base,
    scoringRules: {
      noShowPenalty: 25,
      lateCancelPenalty: 10,
      attendanceBonus: 5,
      restrictionThreshold: 50,
      maxPoints: 100,
    },
    users: [
      { ...base.users[0], id: 'u1', reliabilityPoints: 80, pointHistory: [] },
      { ...base.users[1], id: 'u2', reliabilityPoints: 98, pointHistory: [] },
    ],
    bookings: [
      {
        id: 'b-noshow',
        courtId: 'court-foci-1',
        userId: 'u1',
        userName: 'Player 1',
        date: '2026-12-02',
        hour: 10,
        participantsCount: 10,
        totalPrice: 3500,
        status: 'active',
        checkedInCount: 0,
        createdAt: '2026-12-02T08:00:00Z',
      },
      {
        id: 'b-complete',
        courtId: 'court-kosar-a',
        userId: 'u2',
        userName: 'Player 2',
        date: '2026-12-02',
        hour: 10,
        participantsCount: 10,
        totalPrice: 3000,
        status: 'active',
        checkedInCount: 1,
        attendanceBonusAwarded: false,
        createdAt: '2026-12-02T08:00:00Z',
      },
    ],
    participants: [
      {
        id: 'p-c1',
        bookingId: 'b-complete',
        userId: 'u2',
        displayName: 'Player 2',
        isOrganizer: true,
        rsvpStatus: 'going',
        rsvpAt: '2026-12-02T08:00:00Z',
        checkedInAt: '2026-12-02T09:55:00Z',
        checkInMethod: 'gps',
      },
    ],
    auditLogs: [],
    notifications: [],
  };

  // Evaluate at 11:05 (both past 10:15 no-show deadline AND past 11:00 slot end)
  const res = runLocalAttendanceLifecycle(testState, new Date(2026, 11, 2, 11, 5, 0));

  assert.equal(res.noShowCount, 1);
  assert.equal(res.completedCount, 1);

  const noShowBooking = res.nextState.bookings.find((b) => b.id === 'b-noshow');
  assert.equal(noShowBooking?.status, 'no_show');
  assert.equal(noShowBooking?.noShowPenaltyApplied, 25);

  const completedBooking = res.nextState.bookings.find((b) => b.id === 'b-complete');
  assert.equal(completedBooking?.status, 'completed');
  assert.equal(completedBooking?.attendanceBonusAwarded, true);

  const pC1 = res.nextState.participants.find((p) => p.id === 'p-c1');
  assert.ok(Boolean(pC1?.checkedOutAt));

  const u1 = res.nextState.users.find((u) => u.id === 'u1');
  assert.equal(u1?.reliabilityPoints, 55); // 80 - 25

  const u2 = res.nextState.users.find((u) => u.id === 'u2');
  assert.equal(u2?.reliabilityPoints, 100); // min(100, 98 + 5)
});

test('US-12 Divisible hall mutual exclusion stays intact', () => {
  const base = createInitialSeedState(new Date(2026, 11, 2, 10, 0, 0));
  const nagyterem = base.courts.find((c) => c.id === 'court-nagyterem')!;
  const kosarA = base.courts.find((c) => c.id === 'court-kosar-a')!;
  const futureDate = '2026-12-10';

  const withChildBooked = [
    {
      id: 'b-child',
      courtId: 'court-kosar-a',
      userId: 'user-player-1',
      userName: 'Kovács Bence',
      date: futureDate,
      hour: 18,
      participantsCount: 10,
      totalPrice: 3000,
      status: 'active' as const,
      createdAt: '2026-12-02T10:00:00Z',
    },
  ];

  const parentSlot = getSlotState(
    nagyterem,
    futureDate,
    18,
    base.courts,
    withChildBooked,
    [],
    'user-player-low',
    new Date(2026, 11, 2, 10, 0, 0)
  );
  assert.equal(parentSlot.kind, 'conflict_child');

  const childSlot = getSlotState(
    kosarA,
    futureDate,
    18,
    base.courts,
    withChildBooked,
    [],
    'user-player-low',
    new Date(2026, 11, 2, 10, 0, 0)
  );
  assert.equal(childSlot.kind, 'booked');
});

test('Phone normalization handles Serbian and Hungarian mobile formats cleanly', () => {
  // Serbian mobile numbers (9–10 digits starting with 06)
  assert.equal(normalizePhone('063 123 4567'), '381631234567');
  assert.equal(normalizePhone('+381 63 123 4567'), '381631234567');
  assert.equal(normalizePhone('00381631234567'), '381631234567');
  assert.equal(normalizePhone('064 123 456'), '38164123456');

  // Hungarian mobile numbers (11 digits: 06 + 20/30/31/50/70 + 7 digits)
  assert.equal(normalizePhone('06301112233'), '36301112233');
  assert.equal(normalizePhone('+36 30 111 2233'), '36301112233');
  assert.equal(normalizePhone('0036301112233'), '36301112233');
  assert.equal(normalizePhone('06 70 444 5566'), '36704445566');

  // Serbian 063... and Hungarian +36 3... must never collide
  assert.ok(normalizePhone('063 123 4567') !== normalizePhone('+36 31 234 567'));
});
