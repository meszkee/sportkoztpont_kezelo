export type UserRole = 'player' | 'receptionist' | 'manager';

export interface PointEvent {
  id: string;
  delta: number;
  reason: string;
  bookingId?: string;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  isActive?: boolean;
  blockReason?: string | null;
  emailVerified: boolean;
  verificationCode?: string;
  reliabilityPoints: number;
  pointHistory: PointEvent[];
  gdprLocationAcceptedAt?: string | null;
  createdAt: string;
}

export type SportType = 'foci' | 'kosarlabda' | 'kezilabda' | 'vizilabda' | 'egyeb';

export interface SportCenterSettings {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
}

export interface ScoringRules {
  noShowPenalty: number;
  lateCancelPenalty: number;
  attendanceBonus: number;
  restrictionThreshold: number;
  maxPoints: number;
  updatedAt?: string;
}

export interface Court {
  id: string;
  name: string;
  sport: SportType;
  hourlyRate: number;
  openHour: number;
  closeHour: number;
  recommendedCapacity: number;
  parentCourtId?: string | null;
  isDivisibleParent?: boolean;
  isArchived?: boolean;
}

export interface CourtClosure {
  id: string;
  courtId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  reason: string;
  createdAt: string;
}

export type BookingStatus =
  | 'active'
  | 'cancelled'
  | 'cancelled_by_closure'
  | 'completed'
  | 'no_show';

export type RsvpStatus = 'going' | 'not_going' | 'pending';
export type CheckInMethod = 'gps' | 'manual';

export interface Booking {
  id: string;
  guestPhone?: string;
  recordedBy?: string;
  courtId: string;
  userId: string;
  userName: string;
  date: string; // YYYY-MM-DD
  hour: number; // 0..23
  participantsCount: number;
  totalPrice: number;
  status: BookingStatus;
  inviteToken?: string;
  checkedInCount?: number;
  attendanceBonusAwarded?: boolean;
  noShowPenaltyApplied?: number;
  noShowRevertedAt?: string | null;
  noShowRevertReason?: string | null;
  noShowRevertedBy?: string | null;
  completedAt?: string | null;
  createdAt: string;
  cancelledAt?: string;
}

export interface BookingParticipant {
  id: string;
  bookingId: string;
  userId?: string | null;
  guestKey?: string | null;
  displayName: string;
  isOrganizer: boolean;
  rsvpStatus: RsvpStatus;
  rsvpAt: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  checkInMethod?: CheckInMethod | null;
  checkedInBy?: string | null;
  checkInDistanceMeters?: number | null;
}

export interface CheckinAuditLog {
  id: string;
  bookingId: string;
  participantId?: string | null;
  actorUserId?: string | null;
  action:
    | 'gps_checkin'
    | 'manual_checkin'
    | 'auto_checkout'
    | 'no_show_marked'
    | 'no_show_reverted';
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface BookingInviteParticipantView {
  id: string;
  displayName: string;
  isOrganizer: boolean;
  isRegisteredUser: boolean;
  rsvpStatus: RsvpStatus;
  rsvpAt: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  checkInMethod?: CheckInMethod | null;
  checkInDistanceMeters?: number | null;
}

export interface BookingInviteDetails {
  bookingId: string;
  inviteToken: string;
  courtId: string;
  courtName: string;
  sport: SportType;
  centerName: string;
  centerAddress: string;
  centerLatitude: number;
  centerLongitude: number;
  date: string;
  hour: number;
  organizerName: string;
  participantsCount: number;
  totalPrice: number;
  status: BookingStatus;
  isExpired: boolean;
  canCheckInWindow: boolean;
  goingCount: number;
  notGoingCount: number;
  checkedInCount: number;
  participants: BookingInviteParticipantView[];
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success';
  read: boolean;
  createdAt: string;
}

export type SlotStateKind =
  | 'free'
  | 'booked'
  | 'own_booking'
  | 'closed'
  | 'conflict_parent'
  | 'conflict_child';

export interface SlotState {
  hour: number;
  kind: SlotStateKind;
  booking?: Booking;
  closure?: CourtClosure;
  conflictCourtName?: string;
  isPast?: boolean;
}

export interface WaitlistOffer {
  bookingId: string;
  courtId: string;
  date: string;
  hour: number;
  userId: string;
  expiresAt: number;
}

export interface PalyapontPersistedState {
  waitlistOffers?: WaitlistOffer[];
  waitlists?: Record<string, string[]>;
  center: SportCenterSettings;
  scoringRules: ScoringRules;
  users: User[];
  courts: Court[];
  closures: CourtClosure[];
  bookings: Booking[];
  participants: BookingParticipant[];
  auditLogs: CheckinAuditLog[];
  notifications: AppNotification[];
  currentUserId: string | null;
}
