import type { User, UserRole } from '@/types/domain';
import { hashPassword, isValidEmail, normalizeEmail } from './crypto';

export type StaffRole = Exclude<UserRole, 'player'>;
export type AccountSummary = Pick<User, 'id' | 'name' | 'email' | 'role' | 'reliabilityPoints' | 'isActive' | 'blockReason'>;
export type AccountChange =
  | { kind: 'create'; name: string; email: string; role: StaffRole }
  | { kind: 'status'; id: string; active: boolean; reason: string };

export const INACTIVE_MESSAGE = 'Ez a felhasználói fiók inaktív vagy tiltva van.';

export function validateStaff(name: string, email: string, role: StaffRole) {
  if (name.trim().length < 2 || name.trim().length > 100) return 'Adj meg egy 2–100 karakteres nevet.';
  if (email.trim().length > 254 || !isValidEmail(email)) return 'Adj meg érvényes e-mail-címet.';
  if (role !== 'manager' && role !== 'receptionist') return 'Érvénytelen szerepkör.';
}

export function applyLocalAccountChange(
  users: User[],
  actorId: string | null,
  change: AccountChange,
  staffId: string,
  password: string,
  createdAt: string
): { error: string } | { users: User[] } {
  const actor = users.find(u => u.id === actorId);
  if (actor?.role !== 'manager' || actor.isActive === false) {
    return { error: 'Aktív vezetői fiók szükséges.' };
  }
  if (change.kind === 'create') {
    const error = validateStaff(change.name, change.email, change.role);
    if (error) return { error };
    const email = normalizeEmail(change.email);
    if (users.some(u => normalizeEmail(u.email) === email)) {
      return { error: 'Az e-mail-cím már foglalt.' };
    }
    const staff: User = {
      id: staffId, name: change.name.trim(), email, role: change.role, phone: '',
      passwordHash: hashPassword(password), emailVerified: true, isActive: true,
      reliabilityPoints: 100, pointHistory: [], createdAt,
    };
    return { users: [...users, staff] };
  }
  const target = users.find(u => u.id === change.id);
  if (!target || target.id === actorId) return { error: 'Ez a fiók nem módosítható.' };
  const blockReason = !change.active && target.role === 'player' ? change.reason.trim() : null;
  if (blockReason !== null && (!blockReason || blockReason.length > 500)) {
    return { error: 'A letiltáshoz adj meg legfeljebb 500 karakteres indoklást.' };
  }
  return {
    users: users.map(u => u.id === target.id ? { ...u, isActive: change.active, blockReason } : u),
  };
}
