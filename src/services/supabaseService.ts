import { supabase } from '@/lib/supabase';
import {
  AppNotification,
  Booking,
  Court,
  CourtClosure,
  PointEvent,
  SportCenterSettings,
  SportType,
  User,
  UserRole,
} from '@/types/domain';
import { toDateKey } from '@/utils/bookingRules';
import { normalizeEmail, normalizePhone } from '@/utils/crypto';

export interface SupabaseHydratedPayload {
  center: SportCenterSettings;
  currentUser: User;
  courts: Court[];
  closures: CourtClosure[];
  bookings: Booking[];
  notifications: AppNotification[];
}

interface DbProfileRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  reliability_points: number;
  is_active: boolean;
  created_at: string;
}

interface DbPointEventRow {
  id: string;
  user_id: string;
  delta: number;
  reason: string;
  booking_id: string | null;
  created_at: string;
}

interface DbCourtRow {
  id: string;
  name: string;
  sport: SportType;
  hourly_rate: number;
  open_hour: number;
  close_hour: number;
  recommended_capacity: number;
  parent_court_id: string | null;
  is_divisible_parent: boolean;
}

interface DbClosureRow {
  id: string;
  court_id: string;
  start_date: string;
  end_date: string;
  reason: string;
  created_at: string;
}

interface DbBookingRow {
  id: string;
  court_id: string;
  user_id: string;
  user_name: string;
  booking_date: string;
  booking_hour: number;
  participants_count: number;
  total_price: number;
  status: 'active' | 'cancelled' | 'cancelled_by_closure';
  created_at: string;
  cancelled_at: string | null;
}

interface DbBusySlotRow {
  court_id: string;
  booking_date: string;
  booking_hour: number;
  is_own: boolean;
}

interface DbNotificationRow {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success';
  read: boolean;
  created_at: string;
}

function mapCourt(row: DbCourtRow): Court {
  return {
    id: row.id,
    name: row.name,
    sport: row.sport,
    hourlyRate: row.hourly_rate,
    openHour: row.open_hour,
    closeHour: row.close_hour,
    recommendedCapacity: row.recommended_capacity,
    parentCourtId: row.parent_court_id,
    isDivisibleParent: row.is_divisible_parent,
  };
}

function mapClosure(row: DbClosureRow): CourtClosure {
  return {
    id: row.id,
    courtId: row.court_id,
    startDate: row.start_date,
    endDate: row.end_date,
    reason: row.reason,
    createdAt: row.created_at,
  };
}

function mapBooking(row: DbBookingRow): Booking {
  return {
    id: row.id,
    courtId: row.court_id,
    userId: row.user_id,
    userName: row.user_name,
    date: row.booking_date,
    hour: row.booking_hour,
    participantsCount: row.participants_count,
    totalPrice: row.total_price,
    status: row.status,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at ?? undefined,
  };
}

function mapNotification(row: DbNotificationRow): AppNotification {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    message: row.message,
    type: row.type,
    read: row.read,
    createdAt: row.created_at,
  };
}

export async function fetchPublicCenterSettings(): Promise<SportCenterSettings | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('sport_center_settings')
    .select('name, address, latitude, longitude')
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return null;
  return {
    name: data.name,
    address: data.address,
    latitude: data.latitude,
    longitude: data.longitude,
  };
}

export async function fetchAuthenticatedBundle(userId: string): Promise<SupabaseHydratedPayload> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');

  const today = new Date();
  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 21);

  const [
    centerRes,
    profileRes,
    pointEventsRes,
    courtsRes,
    closuresRes,
    bookingsRes,
    busySlotsRes,
    notifsRes,
  ] = await Promise.all([
    supabase
      .from('sport_center_settings')
      .select('name, address, latitude, longitude')
      .eq('id', 1)
      .single(),
    supabase
      .from('profiles')
      .select('id, name, email, phone, role, reliability_points, is_active, created_at')
      .eq('id', userId)
      .single(),
    supabase
      .from('point_events')
      .select('id, user_id, delta, reason, booking_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('courts')
      .select(
        'id, name, sport, hourly_rate, open_hour, close_hour, recommended_capacity, parent_court_id, is_divisible_parent'
      )
      .order('created_at', { ascending: true }),
    supabase
      .from('court_closures')
      .select('id, court_id, start_date, end_date, reason, created_at')
      .order('start_date', { ascending: true }),
    supabase
      .from('bookings')
      .select(
        'id, court_id, user_id, user_name, booking_date, booking_hour, participants_count, total_price, status, created_at, cancelled_at'
      )
      .order('booking_date', { ascending: true }),
    supabase.rpc('get_calendar_busy_slots', {
      p_start_date: toDateKey(today),
      p_end_date: toDateKey(endDate),
    }),
    supabase
      .from('notifications')
      .select('id, user_id, title, message, type, read, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  if (profileRes.error || !profileRes.data) {
    throw new Error(profileRes.error?.message ?? 'A felhasználói profil nem található.');
  }
  if (courtsRes.error) throw new Error(courtsRes.error.message);
  if (closuresRes.error) throw new Error(closuresRes.error.message);
  if (bookingsRes.error) throw new Error(bookingsRes.error.message);

  const profileRow = profileRes.data as DbProfileRow;
  if (!profileRow.is_active) {
    throw new Error('Ez a felhasználói fiók inaktív vagy tiltva van.');
  }

  const pointHistory: PointEvent[] = ((pointEventsRes.data ?? []) as DbPointEventRow[]).map(
    (ev) => ({
      id: ev.id,
      delta: ev.delta,
      reason: ev.reason,
      bookingId: ev.booking_id ?? undefined,
      createdAt: ev.created_at,
    })
  );

  const ownAndVisibleBookings = ((bookingsRes.data ?? []) as DbBookingRow[]).map(mapBooking);
  const busySlots = (busySlotsRes.data ?? []) as DbBusySlotRow[];

  // Merge non-own busy slots without exposing other players' PII
  const mergedBookings = [...ownAndVisibleBookings];
  for (const slot of busySlots) {
    if (slot.is_own) continue;
    const exists = mergedBookings.some(
      (b) =>
        b.status === 'active' &&
        b.courtId === slot.court_id &&
        b.date === slot.booking_date &&
        b.hour === slot.booking_hour
    );
    if (!exists) {
      mergedBookings.push({
        id: `busy-${slot.court_id}-${slot.booking_date}-${slot.booking_hour}`,
        courtId: slot.court_id,
        userId: '__other_player__',
        userName: 'Foglalt',
        date: slot.booking_date,
        hour: slot.booking_hour,
        participantsCount: 1,
        totalPrice: 0,
        status: 'active',
        createdAt: new Date().toISOString(),
      });
    }
  }

  const currentUser: User = {
    id: profileRow.id,
    name: profileRow.name,
    email: profileRow.email,
    phone: profileRow.phone,
    passwordHash: '',
    role: profileRow.role,
    emailVerified: true,
    reliabilityPoints: profileRow.reliability_points,
    pointHistory,
    createdAt: profileRow.created_at,
  };

  return {
    center: centerRes.data ?? {
      name: 'PályaPont Sportközpont',
      address: '1117 Budapest, Bogdánfy Ödön u. 10.',
      latitude: 47.4735,
      longitude: 19.0558,
    },
    currentUser,
    courts: ((courtsRes.data ?? []) as DbCourtRow[]).map(mapCourt),
    closures: ((closuresRes.data ?? []) as DbClosureRow[]).map(mapClosure),
    bookings: mergedBookings,
    notifications: ((notifsRes.data ?? []) as DbNotificationRow[]).map(mapNotification),
  };
}

export async function signInWithSupabase(email: string, password: string) {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(email),
    password,
  });
  if (error) {
    if (error.message.toLowerCase().includes('email not confirmed')) {
      throw new Error('A fiók még nincs megerősítve. Nyisd meg az e-mailben kapott linket.');
    }
    throw new Error('Hibás e-mail-cím vagy jelszó.');
  }
  if (!data.user) {
    throw new Error('Sikertelen bejelentkezés.');
  }
  return data.user;
}

export async function registerWithSupabase(params: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ needsEmailConfirmation: boolean; userId: string }> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');

  const emailNorm = normalizeEmail(params.email);
  const phoneNorm = normalizePhone(params.phone);

  // Check email & phone uniqueness before calling auth.signUp (US-01)
  const { data: avail, error: availErr } = await supabase.rpc('check_registration_availability', {
    p_email: emailNorm,
    p_phone_normalized: phoneNorm,
  });
  if (availErr) throw new Error(availErr.message);

  const check = Array.isArray(avail) ? avail[0] : avail;
  if (check?.email_taken) {
    throw new Error('Ezzel az e-mail-címmel már létezik regisztrált fiók.');
  }
  if (check?.phone_taken) {
    throw new Error(
      'Ezzel a telefonszámmal már létezik fiók (a pontszám védelme érdekében egy számmal csak egy fiók hozható létre).'
    );
  }

  const { data, error } = await supabase.auth.signUp({
    email: emailNorm,
    password: params.password,
    options: {
      data: {
        name: params.name.trim(),
        phone: params.phone.trim(),
        phone_normalized: phoneNorm,
      },
    },
  });

  if (error) throw new Error(error.message);
  if (!data.user) throw new Error('A regisztráció nem hozott létre felhasználót.');

  let hasSession = Boolean(data.session);
  if (!hasSession) {
    const signInRes = await supabase.auth.signInWithPassword({
      email: emailNorm,
      password: params.password,
    });
    hasSession = Boolean(signInRes.data.session);
  }

  return {
    needsEmailConfirmation: !hasSession,
    userId: data.user.id,
  };
}

export async function verifyEmailOtpWithSupabase(email: string, token: string) {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.auth.verifyOtp({
    email: normalizeEmail(email),
    token: token.trim(),
    type: 'signup',
  });
  if (error) throw new Error(error.message);
  return data.user;
}
