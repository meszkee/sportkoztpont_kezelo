import type { Booking, Court, PalyapontPersistedState } from '../types/domain';
import { generateInviteToken } from './attendanceRules';
import { checkUserBookingLimit, formatHourRange, getSlotState, getUpcomingDates } from './bookingRules';
import { isValidPhone, normalizePhone } from './crypto';
import { hasWaitlistHold } from './waitlist';

export interface PhoneCustomer {
  phone: string;
  playerId: string | null;
  name: string | null;
  points: number | null;
  noShows: number;
}

export interface PhoneReservation {
  phone: string;
  playerId: string | null;
  guestName: string;
  courtId: string;
  date: string;
  hour: number;
  participants: number;
}

function requireReception(state: PalyapontPersistedState) {
  const actor = state.users.find(user => user.id === state.currentUserId);
  if (!actor || actor.isActive === false || !['receptionist', 'manager'].includes(actor.role)) {
    throw new Error('Aktív recepciós vagy vezetői fiók szükséges.');
  }
  return actor;
}

export function lookupPhone(state: PalyapontPersistedState, raw: string): PhoneCustomer {
  requireReception(state);
  if (!isValidPhone(raw)) throw new Error('Adj meg egy érvényes telefonszámot.');
  const phone = normalizePhone(raw);
  const player = state.users.find(user => normalizePhone(user.phone) === phone);
  if (player && (player.role !== 'player' || player.isActive === false)) {
    throw new Error('Ehhez a telefonszámhoz nem tartozik foglalásra jogosult játékos.');
  }
  const noShows = state.bookings.filter(booking =>
    booking.guestPhone === phone && booking.status === 'no_show' && !booking.noShowRevertedAt
  ).length;
  return {
    phone,
    playerId: player?.id ?? null,
    name: player?.name ?? null,
    points: player?.reliabilityPoints ?? null,
    noShows,
  };
}

export function isPhoneSlotFree(
  state: PalyapontPersistedState, court: Court, date: string, hour: number, now = new Date()
) {
  if (!Number.isInteger(hour) || hour < court.openHour || hour >= court.closeHour) return false;
  const slot = getSlotState(court, date, hour, state.courts, state.bookings, state.closures, null, now);
  return !slot.isPast && slot.kind === 'free' && !hasWaitlistHold(state, court.id, date, hour, '', now.getTime());
}

export function addPhoneReservation(
  state: PalyapontPersistedState, input: PhoneReservation, now = new Date(), token = generateInviteToken()
): PalyapontPersistedState {
  const customer = lookupPhone(state, input.phone);
  if (customer.playerId !== input.playerId) throw new Error('A fiók megváltozott. Keresd meg újra a számot.');
  const player = state.users.find(user => user.id === customer.playerId);
  if (player) {
    const limit = checkUserBookingLimit(player, state.bookings, now, state.scoringRules.restrictionThreshold);
    if (!limit.allowed) throw new Error(limit.reason);
  } else if (customer.noShows >= 2) {
    throw new Error('Két távolmaradás után csak regisztrált fiókkal lehet foglalni.');
  }
  const name = customer.name ?? input.guestName.trim();
  if (name.length < 2 || name.length > 100) throw new Error('A név 2–100 karakter lehet.');
  if (!Number.isInteger(input.participants) || input.participants < 1 || input.participants > 40) {
    throw new Error('A létszám 1–40 fő lehet.');
  }
  const court = state.courts.find(c => c.id === input.courtId);
  if (!court || !getUpcomingDates(14, now).some(day => day.dateKey === input.date) ||
      !isPhoneSlotFree(state, court, input.date, input.hour, now)) {
    throw new Error('Az időpont már nem elérhető. Válassz másikat.');
  }
  const timestamp = now.toISOString();
  const booking: Booking = {
    id: 'phone-' + token,
    courtId: court.id,
    userId: player?.id ?? '',
    userName: name,
    recordedBy: state.currentUserId ?? undefined,
    guestPhone: player ? undefined : customer.phone,
    date: input.date,
    hour: input.hour,
    participantsCount: input.participants,
    totalPrice: court.hourlyRate,
    status: 'active',
    inviteToken: token,
    checkedInCount: 0,
    createdAt: timestamp,
  };
  return {
    ...state,
    bookings: [...state.bookings, booking],
    participants: [...state.participants, {
      id: 'organizer-' + token,
      bookingId: booking.id,
      userId: player?.id ?? null,
      guestKey: player ? null : 'phone-' + token,
      displayName: name,
      isOrganizer: true,
      rsvpStatus: 'going',
      rsvpAt: timestamp,
    }],
    notifications: player ? [...state.notifications, {
      id: 'notice-' + token,
      userId: player.id,
      title: 'Telefonos foglalás rögzítve',
      message: court.name + ' • ' + input.date + ' • ' + formatHourRange(input.hour),
      type: 'success',
      read: false,
      createdAt: timestamp,
    }] : state.notifications,
  };
}
