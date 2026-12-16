import type {
  AppNotification,
  Booking,
  CheckinAuditLog,
  PalyapontPersistedState,
} from '../types/domain';
import { DEFAULT_SCORING_RULES } from './attendanceRules';
import { getBookingStartDate } from './bookingRules';

function makeLifecycleId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Pure local implementation of AGI-39 (15-min no-show & end-of-slot auto-checkout).
 * Used both in local demo mode and unit tests.
 */
export function runLocalAttendanceLifecycle(
  prev: PalyapontPersistedState,
  now = new Date()
): {
  nextState: PalyapontPersistedState;
  noShowCount: number;
  completedCount: number;
} {
  const rules = prev.scoringRules ?? DEFAULT_SCORING_RULES;
  const nowMs = now.getTime();
  const nowIso = now.toISOString();

  let changed = false;
  let noShowCount = 0;
  let completedCount = 0;

  const pointDeltasByUser = new Map<
    string,
    { delta: number; reason: string; bookingId: string }[]
  >();
  const newNotifications: AppNotification[] = [];
  const newAuditLogs: CheckinAuditLog[] = [];
  const checkedOutBookingEnds = new Map<string, string>();

  const nextBookings: Booking[] = prev.bookings.map((booking) => {
    if (booking.status !== 'active') return booking;

    const startMs = getBookingStartDate(booking).getTime();
    const noShowDeadlineMs = startMs + 15 * 60 * 1000;
    const endDate = new Date(startMs + 60 * 60 * 1000);
    const endMs = endDate.getTime();

    const checkedInParticipants = prev.participants.filter(
      (p) => p.bookingId === booking.id && Boolean(p.checkedInAt)
    );
    const checkedInCount = Math.max(
      booking.checkedInCount ?? 0,
      checkedInParticipants.length
    );

    const courtName =
      prev.courts.find((c) => c.id === booking.courtId)?.name ?? 'Pálya';

    // A) 15-minute no-show check (skip if already reverted by reception)
    if (
      checkedInCount === 0 &&
      !booking.noShowRevertedAt &&
      nowMs >= noShowDeadlineMs
    ) {
      changed = true;
      noShowCount += 1;
      const penalty = booking.guestPhone ? 0 : rules.noShowPenalty;

      if (penalty > 0) {
        const list = pointDeltasByUser.get(booking.userId) ?? [];
        list.push({
          delta: -penalty,
          reason: `Automatikus no-show (15 perc check-in nélkül) – ${courtName} (${booking.date})`,
          bookingId: booking.id,
        });
        pointDeltasByUser.set(booking.userId, list);
      }

      if (!booking.guestPhone) newNotifications.push({
        id: makeLifecycleId('notif'),
        userId: booking.userId,
        title: `Automatikus no-show (−${penalty} pont)`,
        message: `${courtName} (${booking.date} ${String(booking.hour).padStart(2, '0')}:00) foglaláson 15 percig nem történt bejelentkezés.`,
        type: 'warning',
        read: false,
        createdAt: nowIso,
      });

      newAuditLogs.push({
        id: makeLifecycleId('audit'),
        bookingId: booking.id,
        action: 'no_show_marked',
        details: { penalty },
        createdAt: nowIso,
      });

      return {
        ...booking,
        status: 'no_show',
        noShowPenaltyApplied: penalty,
      };
    }

    // B) End-of-slot auto-checkout & completion when >=1 check-in occurred
    if (checkedInCount > 0 && nowMs >= endMs) {
      changed = true;
      completedCount += 1;
      const endIso = endDate.toISOString();
      checkedOutBookingEnds.set(booking.id, endIso);

      if (!booking.guestPhone && !booking.attendanceBonusAwarded && rules.attendanceBonus > 0) {
        const list = pointDeltasByUser.get(booking.userId) ?? [];
        list.push({
          delta: rules.attendanceBonus,
          reason: `Megjelenés jutalma – ${courtName} (${booking.date})`,
          bookingId: booking.id,
        });
        pointDeltasByUser.set(booking.userId, list);
      }

      newAuditLogs.push({
        id: makeLifecycleId('audit'),
        bookingId: booking.id,
        action: 'auto_checkout',
        details: { slot_end: endIso },
        createdAt: nowIso,
      });

      return {
        ...booking,
        status: 'completed',
        checkedInCount,
        attendanceBonusAwarded: true,
        completedAt: nowIso,
      };
    }

    return booking;
  });

  if (!changed) {
    return { nextState: prev, noShowCount: 0, completedCount: 0 };
  }

  const nextParticipants = prev.participants.map((p) => {
    const endIso = checkedOutBookingEnds.get(p.bookingId);
    if (endIso && p.checkedInAt && !p.checkedOutAt) {
      return { ...p, checkedOutAt: endIso };
    }
    return p;
  });

  const nextUsers = prev.users.map((u) => {
    const changes = pointDeltasByUser.get(u.id);
    if (!changes || changes.length === 0) return u;
    let pts = u.reliabilityPoints;
    const newEvents = [...u.pointHistory];
    for (const c of changes) {
      pts = Math.max(0, Math.min(rules.maxPoints, pts + c.delta));
      newEvents.unshift({
        id: makeLifecycleId('pt'),
        delta: c.delta,
        reason: c.reason,
        bookingId: c.bookingId,
        createdAt: nowIso,
      });
    }
    return {
      ...u,
      reliabilityPoints: pts,
      pointHistory: newEvents,
    };
  });

  return {
    nextState: {
      ...prev,
      bookings: nextBookings,
      participants: nextParticipants,
      users: nextUsers,
      notifications: [...prev.notifications, ...newNotifications],
      auditLogs: [...newAuditLogs, ...prev.auditLogs],
    },
    noShowCount,
    completedCount,
  };
}
