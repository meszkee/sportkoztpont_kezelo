import type { Booking, Court, CourtClosure, SlotState, User } from '@/types/domain';

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatHourRange(hour: number): string {
  const start = `${String(hour).padStart(2, '0')}:00`;
  const end = `${String(hour + 1).padStart(2, '0')}:00`;
  return `${start} – ${end}`;
}

export function formatCurrency(amount: number): string {
  return `${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} din`;
}

/** Compatibility alias for hot-reloaded Metro chunks */
export const formatHUF = formatCurrency;

export function getBookingStartDate(booking: Pick<Booking, 'date' | 'hour'>): Date {
  const [y, m, d] = booking.date.split('-').map(Number);
  return new Date(y, m - 1, d, booking.hour, 0, 0, 0);
}

export function getUpcomingDates(days = 14, baseDate = new Date()): Array<{
  dateKey: string;
  dayShort: string;
  dayNum: string;
  monthShort: string;
  isToday: boolean;
}> {
  const weekdayNames = ['Vas', 'Hét', 'Ked', 'Sze', 'Csü', 'Pén', 'Szo'];
  const monthNames = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'sze', 'okt', 'nov', 'dec'];

  const result = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i);
    result.push({
      dateKey: toDateKey(d),
      dayShort: i === 0 ? 'Ma' : i === 1 ? 'Holnap' : weekdayNames[d.getDay()],
      dayNum: String(d.getDate()),
      monthShort: monthNames[d.getMonth()],
      isToday: i === 0,
    });
  }
  return result;
}

export function isDateWithinRange(dateKey: string, startDate: string, endDate: string): boolean {
  return dateKey >= startDate && dateKey <= endDate;
}

/**
 * Computes US-12 divisible hall relationships for any court.
 */
export function getRelatedCourtIds(court: Court, allCourts: Court[]): {
  parentCourt?: Court;
  childCourts: Court[];
} {
  const parentCourt = court.parentCourtId
    ? allCourts.find((c) => c.id === court.parentCourtId)
    : undefined;
  const childCourts = allCourts.filter((c) => c.parentCourtId === court.id);
  return { parentCourt, childCourts };
}

/**
 * Evaluates a single 1-hour slot on a court for a given date, enforcing:
 * - US-11 closures (direct, parent hall closure, or child sub-court closure)
 * - US-02 active bookings
 * - US-12 divisible hall mutual exclusion (whole hall <-> sub-courts)
 */
export function getSlotState(
  court: Court,
  dateKey: string,
  hour: number,
  allCourts: Court[],
  bookings: Booking[],
  closures: CourtClosure[],
  currentUserId: string | null,
  now = new Date()
): SlotState {
  const slotStart = getBookingStartDate({ date: dateKey, hour });
  const isPast = slotStart.getTime() < now.getTime() - 15 * 60 * 1000;

  const { parentCourt, childCourts } = getRelatedCourtIds(court, allCourts);

  // 1. Direct closure on this court
  const directClosure = closures.find(
    (cl) => cl.courtId === court.id && isDateWithinRange(dateKey, cl.startDate, cl.endDate)
  );
  if (directClosure) {
    return { hour, kind: 'closed', closure: directClosure, isPast };
  }

  // 2. Parent hall closure blocks sub-court
  if (parentCourt) {
    const parentClosure = closures.find(
      (cl) => cl.courtId === parentCourt.id && isDateWithinRange(dateKey, cl.startDate, cl.endDate)
    );
    if (parentClosure) {
      return {
        hour,
        kind: 'closed',
        closure: parentClosure,
        conflictCourtName: parentCourt.name,
        isPast,
      };
    }
  }

  // 3. Sub-court closure blocks booking the whole parent hall
  if (childCourts.length > 0) {
    for (const child of childCourts) {
      const childClosure = closures.find(
        (cl) => cl.courtId === child.id && isDateWithinRange(dateKey, cl.startDate, cl.endDate)
      );
      if (childClosure) {
        return {
          hour,
          kind: 'closed',
          closure: childClosure,
          conflictCourtName: child.name,
          isPast,
        };
      }
    }
  }

  const activeBookingsAtSlot = bookings.filter(
    (b) => b.status === 'active' && b.date === dateKey && b.hour === hour
  );

  // 4. Direct booking on this court
  const directBooking = activeBookingsAtSlot.find((b) => b.courtId === court.id);
  if (directBooking) {
    return {
      hour,
      kind: directBooking.userId === currentUserId ? 'own_booking' : 'booked',
      booking: directBooking,
      isPast,
    };
  }

  // 5. US-12: Parent hall is booked -> sub-court cannot be booked
  if (parentCourt) {
    const parentBooking = activeBookingsAtSlot.find((b) => b.courtId === parentCourt.id);
    if (parentBooking) {
      return {
        hour,
        kind: 'conflict_parent',
        booking: parentBooking,
        conflictCourtName: parentCourt.name,
        isPast,
      };
    }
  }

  // 6. US-12: At least one sub-court is booked -> whole hall cannot be booked
  if (childCourts.length > 0) {
    for (const child of childCourts) {
      const childBooking = activeBookingsAtSlot.find((b) => b.courtId === child.id);
      if (childBooking) {
        return {
          hour,
          kind: 'conflict_child',
          booking: childBooking,
          conflictCourtName: child.name,
          isPast,
        };
      }
    }
  }

  return { hour, kind: 'free', isPast };
}

/**
 * US-02 / US-14: Player below restriction threshold (default 50 points) may only hold 1 active upcoming booking at a time.
 */
export function getActiveUpcomingBookingsCount(
  userId: string,
  bookings: Booking[],
  now = new Date()
): number {
  return bookings.filter(
    (b) =>
      b.userId === userId &&
      b.status === 'active' &&
      getBookingStartDate(b).getTime() >= now.getTime() - 60 * 60 * 1000
  ).length;
}

export function checkUserBookingLimit(
  user: User,
  bookings: Booking[],
  now = new Date(),
  restrictionThreshold = 50
): { allowed: boolean; reason?: string; activeCount: number } {
  const activeCount = getActiveUpcomingBookingsCount(user.id, bookings, now);
  if (user.isActive === false) {
    return { allowed: false, activeCount, reason: 'Letiltott fiókkal nem lehet foglalni.' };
  }
  if (user.role !== 'player') {
    return {
      allowed: false,
      activeCount,
      reason:
        'Pályát csak játékos fiókkal lehet foglalni; recepciós és vezető számára ez a funkció nem elérhető.',
    };
  }
  if (user.reliabilityPoints < restrictionThreshold && activeCount >= 1) {
    return {
      allowed: false,
      activeCount,
      reason: `${restrictionThreshold} pont alatti megbízhatósággal (${user.reliabilityPoints} pont) egyszerre legfeljebb 1 aktív foglalásod lehet.`,
    };
  }
  return { allowed: true, activeCount };
}

/**
 * US-02: Free cancellation up to 24 hours before start; inside 24h carries -10 point penalty.
 */
export function isFreeCancellation(booking: Booking, now = new Date()): boolean {
  const startMs = getBookingStartDate(booking).getTime();
  const diffHours = (startMs - now.getTime()) / (1000 * 60 * 60);
  return diffHours >= 24;
}

/**
 * Finds active bookings that would be impacted by closing a court (or deleting it),
 * including divisible hall parent/child dependencies.
 */
export function findAffectedBookingsForClosure(
  courtId: string,
  startDate: string,
  endDate: string,
  allCourts: Court[],
  bookings: Booking[]
): Booking[] {
  const targetCourt = allCourts.find((c) => c.id === courtId);
  if (!targetCourt) return [];

  const { parentCourt, childCourts } = getRelatedCourtIds(targetCourt, allCourts);
  const impactedCourtIds = new Set<string>([courtId]);
  if (parentCourt) impactedCourtIds.add(parentCourt.id);
  for (const child of childCourts) {
    impactedCourtIds.add(child.id);
  }

  return bookings.filter(
    (b) =>
      b.status === 'active' &&
      impactedCourtIds.has(b.courtId) &&
      isDateWithinRange(b.date, startDate, endDate)
  );
}
