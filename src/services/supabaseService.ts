import { supabase } from '@/lib/supabase';
import {
  AppNotification,
  Booking,
  BookingInviteDetails,
  BookingParticipant,
  BookingStatus,
  CheckinAuditLog,
  CheckInMethod,
  Court,
  CourtClosure,
  PointEvent,
  RsvpStatus,
  ScoringRules,
  SportCenterSettings,
  SportType,
  User,
  UserRole,
} from '@/types/domain';
import { DEFAULT_SCORING_RULES } from '@/utils/attendanceRules';
import { toDateKey } from '@/utils/bookingRules';
import { normalizeEmail, normalizePhone } from '@/utils/crypto';
import { INACTIVE_MESSAGE } from '@/utils/accounts';

export interface SupabaseHydratedPayload {
  waitlistOffers: import('@/types/domain').WaitlistOffer[];
  center: SportCenterSettings;
  scoringRules: ScoringRules;
  currentUser: User;
  courts: Court[];
  closures: CourtClosure[];
  bookings: Booking[];
  participants: BookingParticipant[];
  auditLogs: CheckinAuditLog[];
  notifications: AppNotification[];
}

interface DbProfileRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  reliability_points: number;
  gdpr_location_accepted_at?: string | null;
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

interface DbScoringRulesRow {
  no_show_penalty: number;
  late_cancel_penalty: number;
  attendance_bonus: number;
  restriction_threshold: number;
  max_points: number;
  updated_at: string;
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
  is_archived?: boolean;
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
  user_id: string | null;
  guest_phone?: string | null;
  recorded_by?: string | null;
  user_name: string;
  booking_date: string;
  booking_hour: number;
  participants_count: number;
  total_price: number;
  status: BookingStatus;
  invite_token?: string | null;
  checked_in_count?: number | null;
  attendance_bonus_awarded?: boolean | null;
  no_show_penalty_applied?: number | null;
  no_show_reverted_at?: string | null;
  no_show_revert_reason?: string | null;
  no_show_reverted_by?: string | null;
  completed_at?: string | null;
  created_at: string;
  cancelled_at: string | null;
}

interface DbParticipantRow {
  id: string;
  booking_id: string;
  user_id: string | null;
  guest_key: string | null;
  display_name: string;
  is_organizer: boolean;
  rsvp_status: RsvpStatus;
  rsvp_at: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  check_in_method: CheckInMethod | null;
  checked_in_by: string | null;
  check_in_distance_meters: number | null;
}

interface DbAuditLogRow {
  id: string;
  booking_id: string;
  participant_id: string | null;
  actor_user_id: string | null;
  action: CheckinAuditLog['action'];
  details: Record<string, unknown> | null;
  created_at: string;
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
    isArchived: Boolean(row.is_archived),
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
    userId: row.user_id ?? '',
    guestPhone: row.guest_phone ?? undefined,
    recordedBy: row.recorded_by ?? undefined,
    userName: row.user_name,
    date: row.booking_date,
    hour: row.booking_hour,
    participantsCount: row.participants_count,
    totalPrice: row.total_price,
    status: row.status,
    inviteToken: row.invite_token ?? undefined,
    checkedInCount: row.checked_in_count ?? 0,
    attendanceBonusAwarded: Boolean(row.attendance_bonus_awarded),
    noShowPenaltyApplied: row.no_show_penalty_applied ?? 0,
    noShowRevertedAt: row.no_show_reverted_at ?? null,
    noShowRevertReason: row.no_show_revert_reason ?? null,
    noShowRevertedBy: row.no_show_reverted_by ?? null,
    completedAt: row.completed_at ?? null,
    createdAt: row.created_at,
    cancelledAt: row.cancelled_at ?? undefined,
  };
}

function mapParticipant(row: DbParticipantRow): BookingParticipant {
  return {
    id: row.id,
    bookingId: row.booking_id,
    userId: row.user_id,
    guestKey: row.guest_key,
    displayName: row.display_name,
    isOrganizer: row.is_organizer,
    rsvpStatus: row.rsvp_status,
    rsvpAt: row.rsvp_at,
    checkedInAt: row.checked_in_at,
    checkedOutAt: row.checked_out_at,
    checkInMethod: row.check_in_method,
    checkedInBy: row.checked_in_by,
    checkInDistanceMeters: row.check_in_distance_meters,
  };
}

function mapAuditLog(row: DbAuditLogRow): CheckinAuditLog {
  return {
    id: row.id,
    bookingId: row.booking_id,
    participantId: row.participant_id,
    actorUserId: row.actor_user_id,
    action: row.action,
    details: row.details ?? {},
    createdAt: row.created_at,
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

  // Run server-side attendance lifecycle check softly before hydrating
  try {
    await supabase.rpc('process_palyapont_attendance_jobs');
  } catch {
    // Non-fatal if Sprint 2 migration has not been pushed yet
  }

  const today = new Date();
  const historyStart = new Date(today);
  historyStart.setDate(today.getDate() - 45);
  const historyStartKey = toDateKey(historyStart);
  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 21);

  const [
    centerRes,
    scoringRes,
    profileRes,
    pointEventsRes,
    courtsRes,
    closuresRes,
    bookingsRes,
    auditLogsRes,
    busySlotsRes,
    holdsRes,
    notifsRes,
  ] = await Promise.all([
    supabase
      .from('sport_center_settings')
      .select('name, address, latitude, longitude')
      .eq('id', 1)
      .single(),
    supabase
      .from('scoring_rules')
      .select(
        'no_show_penalty, late_cancel_penalty, attendance_bonus, restriction_threshold, max_points, updated_at'
      )
      .eq('id', 1)
      .maybeSingle(),
    supabase
      .from('profiles')
      .select(
        'id, name, email, phone, role, reliability_points, gdpr_location_accepted_at, is_active, created_at'
      )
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
        'id, name, sport, hourly_rate, open_hour, close_hour, recommended_capacity, parent_court_id, is_divisible_parent, is_archived'
      )
      .order('created_at', { ascending: true }),
    supabase
      .from('court_closures')
      .select('id, court_id, start_date, end_date, reason, created_at')
      .order('start_date', { ascending: true }),
    supabase
      .from('bookings')
      .select(
        'id, court_id, user_id, user_name, guest_phone, recorded_by, booking_date, booking_hour, participants_count, total_price, status, invite_token, checked_in_count, attendance_bonus_awarded, no_show_penalty_applied, no_show_reverted_at, no_show_revert_reason, no_show_reverted_by, completed_at, created_at, cancelled_at'
      )
      .gte('booking_date', historyStartKey)
      .order('booking_date', { ascending: false })
      .limit(1000),
    supabase
      .from('checkin_audit_logs')
      .select('id, booking_id, participant_id, actor_user_id, action, details, created_at')
      .order('created_at', { ascending: false })
      .limit(100),
    supabase.rpc('get_calendar_busy_slots', {
      p_start_date: toDateKey(today),
      p_end_date: toDateKey(endDate),
    }),
    supabase.rpc('calendar_waitlist_holds'),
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

  const visibleBookingRows = (bookingsRes.data ?? []) as DbBookingRow[];
  const visibleBookingIds = visibleBookingRows.map((row) => row.id);
  const participantsRes =
    visibleBookingIds.length > 0
      ? await supabase
          .from('booking_participants')
          .select(
            'id, booking_id, user_id, guest_key, display_name, is_organizer, rsvp_status, rsvp_at, checked_in_at, checked_out_at, check_in_method, checked_in_by, check_in_distance_meters'
          )
          .in('booking_id', visibleBookingIds)
          .order('rsvp_at', { ascending: true })
      : { data: [] as DbParticipantRow[], error: null };

  const profileRow = profileRes.data as DbProfileRow;
  if (!profileRow.is_active) {
    throw new Error(INACTIVE_MESSAGE);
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

  const ownAndVisibleBookings = visibleBookingRows.map(mapBooking);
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

  const scoringRow = scoringRes.data as DbScoringRulesRow | null;
  const scoringRules: ScoringRules = scoringRow
    ? {
        noShowPenalty: scoringRow.no_show_penalty,
        lateCancelPenalty: scoringRow.late_cancel_penalty,
        attendanceBonus: scoringRow.attendance_bonus,
        restrictionThreshold: scoringRow.restriction_threshold,
        maxPoints: scoringRow.max_points,
        updatedAt: scoringRow.updated_at,
      }
    : DEFAULT_SCORING_RULES;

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
    gdprLocationAcceptedAt: profileRow.gdpr_location_accepted_at ?? null,
    createdAt: profileRow.created_at,
  };

  return {
    center: centerRes.data ?? {
      name: 'PályaPont Sportközpont',
      address: '1117 Budapest, Bogdánfy Ödön u. 10.',
      latitude: 47.4735,
      longitude: 19.0558,
    },
    scoringRules,
    currentUser,
    courts: ((courtsRes.data ?? []) as DbCourtRow[]).map(mapCourt),
    closures: ((closuresRes.data ?? []) as DbClosureRow[]).map(mapClosure),
    bookings: mergedBookings,
    waitlistOffers: (holdsRes.data ?? []).map((row: {
      slot_key: string; court_id: string; booking_date: string; booking_hour: number;
      is_mine: boolean; expires_at: string;
    }) => ({
      bookingId: row.slot_key, courtId: row.court_id, date: row.booking_date, hour: row.booking_hour,
      userId: row.is_mine ? userId : '__hold__', expiresAt: Date.parse(row.expires_at),
    })),
    participants: ((participantsRes.data ?? []) as DbParticipantRow[]).map(mapParticipant),
    auditLogs: ((auditLogsRes.data ?? []) as DbAuditLogRow[]).map(mapAuditLog),
    notifications: ((notifsRes.data ?? []) as DbNotificationRow[]).map(mapNotification),
  };
}

export async function updateScoringRulesWithSupabase(rules: ScoringRules): Promise<void> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { error } = await supabase
    .from('scoring_rules')
    .update({
      no_show_penalty: Math.round(rules.noShowPenalty),
      late_cancel_penalty: Math.round(rules.lateCancelPenalty),
      attendance_bonus: Math.round(rules.attendanceBonus),
      restriction_threshold: Math.round(rules.restrictionThreshold),
      max_points: Math.round(rules.maxPoints),
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  if (error) throw new Error(error.message);
}

export async function fetchBookingInviteDetailsSupabase(
  token: string
): Promise<BookingInviteDetails> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.rpc('get_booking_invite_details', {
    p_token: token,
  });
  if (error) throw new Error(error.message);
  return data as BookingInviteDetails;
}

export async function respondToBookingInviteSupabase(params: {
  token: string;
  rsvpStatus: 'going' | 'not_going';
  displayName?: string;
  guestKey?: string;
}): Promise<BookingInviteDetails> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.rpc('respond_to_booking_invite', {
    p_token: params.token,
    p_rsvp_status: params.rsvpStatus,
    p_display_name: params.displayName ?? null,
    p_guest_key: params.guestKey ?? null,
  });
  if (error) throw new Error(error.message);
  return data as BookingInviteDetails;
}

export async function checkInWithGpsSupabase(params: {
  bookingId?: string;
  inviteToken?: string;
  latitude: number;
  longitude: number;
  guestKey?: string;
  guestName?: string;
  acceptGdpr?: boolean;
}): Promise<{ distanceMeters: number; checkedInCount: number; bonusAwarded: number }> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.rpc('checkin_palyapont_booking', {
    p_booking_id: params.bookingId ?? null,
    p_invite_token: params.inviteToken ?? null,
    p_latitude: params.latitude,
    p_longitude: params.longitude,
    p_guest_key: params.guestKey ?? null,
    p_guest_name: params.guestName ?? null,
    p_accept_gdpr: Boolean(params.acceptGdpr),
  });
  if (error) throw new Error(error.message);
  const res = data as {
    distanceMeters?: number;
    checkedInCount?: number;
    bonusAwarded?: number;
  };
  return {
    distanceMeters: Number(res.distanceMeters ?? 0),
    checkedInCount: Number(res.checkedInCount ?? 1),
    bonusAwarded: Number(res.bonusAwarded ?? 0),
  };
}

export async function receptionistManualCheckInSupabase(params: {
  bookingId: string;
  participantId?: string | null;
  guestName?: string;
}): Promise<{ checkedInCount: number; bonusAwarded: number }> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.rpc('receptionist_manual_checkin', {
    p_booking_id: params.bookingId,
    p_participant_id: params.participantId ?? null,
    p_guest_name: params.guestName?.trim() || null,
  });
  if (error) throw new Error(error.message);
  const res = data as { checkedInCount?: number; bonusAwarded?: number };
  return {
    checkedInCount: Number(res.checkedInCount ?? 1),
    bonusAwarded: Number(res.bonusAwarded ?? 0),
  };
}

export async function revertNoShowSupabase(
  bookingId: string,
  reason: string
): Promise<{ restoredPoints: number; newStatus: BookingStatus }> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.rpc('revert_palyapont_no_show', {
    p_booking_id: bookingId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  const res = data as { restoredPoints?: number; newStatus?: BookingStatus };
  return {
    restoredPoints: Number(res.restoredPoints ?? 0),
    newStatus: res.newStatus ?? 'active',
  };
}

export async function runAttendanceJobsSupabase(): Promise<{
  noShowCount: number;
  completedCount: number;
}> {
  if (!supabase) throw new Error('Supabase nincs konfigurálva.');
  const { data, error } = await supabase.rpc('process_palyapont_attendance_jobs');
  if (error) throw new Error(error.message);
  const res = data as { no_show_count?: number; completed_count?: number };
  return {
    noShowCount: Number(res.no_show_count ?? 0),
    completedCount: Number(res.completed_count ?? 0),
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
