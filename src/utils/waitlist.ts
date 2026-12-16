import type { Booking, PalyapontPersistedState, WaitlistOffer } from '@/types/domain';
import { formatHourRange, getBookingStartDate, getSlotState } from './bookingRules';

export function isWaitlistOpen(booking: Booking, userId: string, now = Date.now()) {
  return booking.status === 'active' && booking.userId !== userId &&
    getBookingStartDate(booking).getTime() - now > 2 * 60 * 60 * 1000;
}

export function joinLocalWaitlist(state: PalyapontPersistedState, bookingId: string, userId: string, now: number) {
  const booking = state.bookings.find(b => b.id === bookingId);
  const queue = state.waitlists?.[bookingId] ?? [];
  if (state.currentUserId !== userId || !state.users.some(u => u.id === userId && u.role === 'player' && u.isActive !== false) ||
      !booking || !isWaitlistOpen(booking, userId, now) || queue.includes(userId)) {
    return state;
  }
  return {
    ...state,
    waitlists: { ...state.waitlists, [bookingId]: [...queue, userId] },
  };
}

const minute = 60_000;

// Keep the queue on an active booking, even after cutoff, for a late cancellation notice.
export function advanceWaitlists(state: PalyapontPersistedState, now: number): PalyapontPersistedState {
  if (!state.waitlists) return state;
  const queues = { ...state.waitlists };
  const offers: WaitlistOffer[] = [];
  const notifications = [...state.notifications];
  for (const [id, original] of Object.entries(state.waitlists)) {
    const booking = state.bookings.find(b => b.id === id);
    const court = state.courts.find(c => c.id === booking?.courtId);
    delete queues[id];
    if (!booking || !court) continue;
    const { courtId, date, hour } = booking;
    const start = getBookingStartDate(booking).getTime();
    if (start <= now) continue;
    const queue = original.filter(uid => state.users.some(u => u.id === uid && u.isActive !== false));
    if (!queue.length) continue;
    if (booking.status === 'active') {
      queues[id] = queue;
      continue;
    }
    if (booking.status !== 'cancelled') continue;
    const slot = getSlotState(court, date, hour, state.courts, state.bookings, state.closures, null);
    const previous = state.waitlistOffers?.find(o => o.bookingId === id);
    if (slot.kind === 'booked' && slot.booking?.userId === previous?.userId && slot.booking) {
      const remaining = queue.filter(uid => uid !== slot.booking?.userId);
      if (remaining.length) queues[slot.booking.id] = remaining;
      continue;
    }
    if (slot.kind !== 'free') continue;
    const cutoff = start - 120 * minute;
    const details = court.name + ' • ' + date + ' ' + formatHourRange(hour);
    const notify = (userId: string, title: string, message: string) => {
      notifications.push({
        id: ['wait', id, userId, title].join('-'), userId, title, message,
        read: false, type: 'info', createdAt: new Date(now).toISOString(),
      });
    };
    if (now >= cutoff) {
      for (const uid of queue) notify(uid, 'Szabad időpont', details + ' • A pálya most bárki számára foglalható.');
      continue;
    }
    if (previous && previous.userId === queue[0]) {
      if (previous.expiresAt > now) {
        queues[id] = queue;
        offers.push(previous);
        continue;
      }
      queue.shift();
    }
    if (!queue.length) continue;
    const expiresAt = Math.min(now + 30 * minute, cutoff);
    queues[id] = queue;
    offers.push({ bookingId: id, userId: queue[0], courtId, date, hour, expiresAt });
    const time = new Date(expiresAt).toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
    notify(queue[0], 'Te következel a várólistán', details + ' • Foglald le a naptárban ' + time + '-ig.');
  }
  return { ...state, waitlists: queues, waitlistOffers: offers, notifications };
}

export function hasWaitlistHold(
  state: PalyapontPersistedState, courtId: string, date: string, hour: number, playerId: string,
  now = Date.now()
) {
  const parent = state.courts.find(c => c.id === courtId)?.parentCourtId;
  const offers = state.waitlists ? advanceWaitlists(state, now).waitlistOffers : state.waitlistOffers;
  return offers?.some(o => {
    if (o.date !== date || o.hour !== hour || o.expiresAt <= now) return false;
    if (o.courtId === courtId) return o.userId !== playerId;
    return o.courtId === parent || state.courts.some(c => c.id === o.courtId && c.parentCourtId === courtId);
  }) ?? false;
}

// Calendar-only placeholders keep reservations out of reports and attendance.
export function calendarBookings(state: PalyapontPersistedState, now: number): Booking[] {
  const holds = (state.waitlistOffers ?? [])
    .filter(o => o.expiresAt > now && o.userId !== state.currentUserId)
    .map((o): Booking => ({
      id: 'hold-' + o.bookingId, userId: '__hold__', userName: 'Várólista',
      courtId: o.courtId, date: o.date, hour: o.hour, status: 'active',
      totalPrice: 0, participantsCount: 1, createdAt: new Date(o.expiresAt).toISOString(),
    }));
  return holds.length ? [...state.bookings, ...holds] : state.bookings;
}
