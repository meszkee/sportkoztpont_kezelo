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
  emailVerified: boolean;
  verificationCode?: string;
  reliabilityPoints: number;
  pointHistory: PointEvent[];
  createdAt: string;
}

export type SportType = 'foci' | 'kosarlabda' | 'kezilabda' | 'vizilabda' | 'egyeb';

export interface SportCenterSettings {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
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
}

export interface CourtClosure {
  id: string;
  courtId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  reason: string;
  createdAt: string;
}

export type BookingStatus = 'active' | 'cancelled' | 'cancelled_by_closure';

export interface Booking {
  id: string;
  courtId: string;
  userId: string;
  userName: string;
  date: string; // YYYY-MM-DD
  hour: number; // 0..23
  participantsCount: number;
  totalPrice: number;
  status: BookingStatus;
  createdAt: string;
  cancelledAt?: string;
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

export interface PalyapontPersistedState {
  center: SportCenterSettings;
  users: User[];
  courts: Court[];
  closures: CourtClosure[];
  bookings: Booking[];
  notifications: AppNotification[];
  currentUserId: string | null;
}
