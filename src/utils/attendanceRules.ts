import type {
  Booking,
  BookingParticipant,
  ScoringRules,
} from '../types/domain';
import { getBookingStartDate, toDateKey } from './bookingRules';

export const MAX_CHECKIN_DISTANCE_METERS = 150;
export const CHECKIN_EARLY_MINUTES = 15;
export const NOSHOW_GRACE_MINUTES = 15;

export const DEFAULT_SCORING_RULES: ScoringRules = {
  noShowPenalty: 20,
  lateCancelPenalty: 10,
  attendanceBonus: 5,
  restrictionThreshold: 50,
  maxPoints: 100,
};

/**
 * Computes great-circle distance in meters using the Haversine formula (US-05 / AGI-37).
 */
export function calculateHaversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusMeters = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.asin(Math.sqrt(Math.min(1, a)));
  return earthRadiusMeters * c;
}

export type CheckInWindowKind = 'too_early' | 'open' | 'expired';

export interface CheckInWindowInfo {
  kind: CheckInWindowKind;
  opensAt: Date;
  endsAt: Date;
  noShowDeadline: Date;
  minutesUntilOpen: number;
}

/**
 * Evaluates the US-05 check-in time window:
 * Opens 15 minutes before booking start and remains open until slot end (+60 min).
 */
export function getCheckInWindowState(
  booking: Pick<Booking, 'date' | 'hour'>,
  now = new Date()
): CheckInWindowInfo {
  const start = getBookingStartDate(booking);
  const opensAt = new Date(start.getTime() - CHECKIN_EARLY_MINUTES * 60 * 1000);
  const endsAt = new Date(start.getTime() + 60 * 60 * 1000);
  const noShowDeadline = new Date(start.getTime() + NOSHOW_GRACE_MINUTES * 60 * 1000);
  const nowMs = now.getTime();

  if (nowMs < opensAt.getTime()) {
    return {
      kind: 'too_early',
      opensAt,
      endsAt,
      noShowDeadline,
      minutesUntilOpen: Math.max(1, Math.ceil((opensAt.getTime() - nowMs) / 60000)),
    };
  }
  if (nowMs > endsAt.getTime()) {
    return {
      kind: 'expired',
      opensAt,
      endsAt,
      noShowDeadline,
      minutesUntilOpen: 0,
    };
  }
  return {
    kind: 'open',
    opensAt,
    endsAt,
    noShowDeadline,
    minutesUntilOpen: 0,
  };
}

/**
 * True when an active booking is currently inside its live check-in / play window (US-07).
 */
export function isBookingLiveNow(
  booking: Pick<Booking, 'date' | 'hour' | 'status'>,
  now = new Date()
): boolean {
  if (booking.status !== 'active') return false;
  return getCheckInWindowState(booking, now).kind === 'open';
}

/**
 * US-10: Only same-day no-show bookings can be reverted by reception/manager.
 */
export function canRevertNoShow(
  booking: Pick<Booking, 'status' | 'date'>,
  now = new Date()
): boolean {
  return booking.status === 'no_show' && booking.date === toDateKey(now);
}

export interface ParticipantSummary {
  checkedIn: BookingParticipant[];
  confirmedNotArrived: BookingParticipant[];
  declined: BookingParticipant[];
  goingCount: number;
  notGoingCount: number;
  checkedInCount: number;
  remainingPendingSlots: number;
}

/**
 * Categorizes participants for US-06 live attendance & US-03 confirmed headcount.
 */
export function summarizeBookingParticipants(
  bookingId: string,
  allParticipants: BookingParticipant[],
  plannedCount: number
): ParticipantSummary {
  const list = allParticipants
    .filter((p) => p.bookingId === bookingId)
    .sort((a, b) => {
      if (a.isOrganizer !== b.isOrganizer) return a.isOrganizer ? -1 : 1;
      if (Boolean(a.checkedInAt) !== Boolean(b.checkedInAt)) {
        return a.checkedInAt ? -1 : 1;
      }
      return a.rsvpAt.localeCompare(b.rsvpAt);
    });

  const checkedIn = list.filter((p) => Boolean(p.checkedInAt));
  const confirmedNotArrived = list.filter(
    (p) => !p.checkedInAt && p.rsvpStatus === 'going'
  );
  const declined = list.filter((p) => !p.checkedInAt && p.rsvpStatus === 'not_going');
  const goingCount = list.filter((p) => p.rsvpStatus === 'going').length;
  const notGoingCount = declined.length;
  const remainingPendingSlots = Math.max(0, plannedCount - goingCount);

  return {
    checkedIn,
    confirmedNotArrived,
    declined,
    goingCount,
    notGoingCount,
    checkedInCount: checkedIn.length,
    remainingPendingSlots,
  };
}

/**
 * Validates manager scoring rules configuration (US-14 / AGI-40).
 */
export function validateScoringRules(rules: ScoringRules): string | null {
  const checks: [number, string, number, number][] = [
    [rules.noShowPenalty, 'No-show pontlevonás', 0, 100],
    [rules.lateCancelPenalty, 'Késői lemondás büntetés', 0, 100],
    [rules.attendanceBonus, 'Megjelenési bónusz', 0, 50],
    [rules.restrictionThreshold, 'Korlátozási küszöb', 0, 100],
    [rules.maxPoints, 'Maximális pontszám', 50, 200],
  ];

  for (const [val, label, min, max] of checks) {
    if (!Number.isFinite(val) || val < min || val > max) {
      return `${label} értéke ${min} és ${max} között legyen.`;
    }
  }
  if (rules.restrictionThreshold > rules.maxPoints) {
    return 'A korlátozási küszöb nem lehet nagyobb a maximális pontszámnál.';
  }
  return null;
}

export function generateInviteToken(): string {
  const bytes = new Array<string>(12);
  for (let i = 0; i < 12; i++) {
    bytes[i] = Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, '0');
  }
  return bytes.join('');
}
