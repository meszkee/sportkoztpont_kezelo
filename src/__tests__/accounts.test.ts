import assert from 'node:assert/strict';
import test from 'node:test';

import { createInitialSeedState } from '../data/seedData';
import { type AccountChange, applyLocalAccountChange } from '../utils/accounts';
import { checkUserBookingLimit } from '../utils/bookingRules';
import { verifyPassword } from '../utils/crypto';

const { users } = createInitialSeedState();
const manager = users.find(u => u.role === 'manager')!;
const player = users.find(u => u.role === 'player')!;
const clerk = users.find(u => u.role === 'receptionist')!;
const staff = {
  kind: 'create', name: 'Teszt Anna', email: 'ANNA@example.org ', role: 'receptionist',
} as const;

function apply(change: AccountChange, actor = manager.id, rows = users) {
  return applyLocalAccountChange(rows, actor, change, 'staff-id', 'test-password', '2026-12-18T10:00:00Z');
}

test('US-13: staff creation requires an active manager and a unique address', () => {
  assert.ok('error' in apply(staff, player.id));
  assert.ok('error' in apply(staff, clerk.id));
  assert.ok('error' in apply(staff, manager.id, [{ ...manager, isActive: false }]));
  assert.ok('error' in apply({ ...staff, email: 'hiányos' }));
  for (const role of ['receptionist', 'manager'] as const) {
    const result = apply({ ...staff, role });
    if ('error' in result) throw new Error(result.error);
    const created = result.users.find(u => u.id === 'staff-id')!;
    assert.equal(created.email, 'anna@example.org');
    assert.equal(created.role, role);
    assert.ok(verifyPassword('test-password', created.passwordHash));
    assert.ok('error' in apply({ ...staff, email: created.email }, manager.id, result.users));
  }
});

test('US-13: blocking needs an explanation, preserves points and prevents bookings', () => {
  const change = { kind: 'status', id: player.id, active: false, reason: '  ' } as const;
  assert.ok('error' in apply(change));
  const result = apply({ ...change, reason: ' Visszaélés ' });
  if ('error' in result) throw new Error(result.error);
  const blocked = result.users.find(u => u.id === player.id)!;
  assert.equal(blocked.blockReason, 'Visszaélés');
  assert.deepEqual(blocked.pointHistory, player.pointHistory);
  assert.equal(checkUserBookingLimit(blocked, []).allowed, false);
  const restored = apply({ ...change, active: true }, manager.id, result.users);
  if ('error' in restored) throw new Error(restored.error);
  const active = restored.users.find(u => u.id === player.id)!;
  assert.equal(checkUserBookingLimit(active, []).allowed, true);
  assert.equal(active.blockReason, null);
});

test('US-13: staff are deactivated in place and self-deactivation is denied', () => {
  const change = { kind: 'status', id: clerk.id, active: false, reason: '' } as const;
  assert.ok('error' in apply({ ...change, id: manager.id }));
  const result = apply(change);
  if ('error' in result) throw new Error(result.error);
  assert.equal(result.users.length, users.length);
  assert.equal(result.users.find(u => u.id === clerk.id)?.isActive, false);
});
