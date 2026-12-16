const { handler } = require('./edge-harness.cjs');
const assert = require('node:assert/strict');
const { test } = require('node:test');

test('US-04: rejects unauthorized mail jobs, acknowledges only delivered messages', async () => {
  const acknowledged = [];
  const db = { rpc: async (name, args) => {
    if (name === 'claim_waitlist_mail') return { data: [1,2].map(mail_id => ({
      mail_id, email: 'test@example.invalid', subject: 'Ajánlat', body: 'Teszt',
    })) };
    assert.equal(name, 'finish_waitlist_mail');
    acknowledged.push(args.p_id);
    return {};
  }};
  const invoke = handler('waitlist-mail', db, async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    return new Response(null, { status: options.headers['Idempotency-Key'].endsWith('-1') ? 200 : 429 });
  });
  assert.equal((await invoke('invalid')).status,403);
  const response = await invoke('test-WAITLIST_CRON_SECRET');
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{ claimed:2, sent:1 });
  assert.deepEqual(acknowledged,[1]);
});

test('US-13: staff provisioning checks manager and restricts roles', async () => {
  let manager = false;
  const users = [];
  const db = {
    auth: {
      getUser: async () => ({ data: { user: { id: 'creator' } } }),
      admin: { createUser: async input => { users.push(input); return {}; } },
    },
    from: () => db, select: () => db, eq: () => db,
    maybeSingle: async () => ({ data: manager ? { id: 'creator' } : null }),
  };
  const invoke = handler('create-staff', db, () => { throw Error('Unexpected network call'); });
  const body = { name: 'Teszt Elek', email: 'test@example.org', role: 'receptionist' };
  assert.equal((await invoke('test',body)).status,403);
  manager = true;
  assert.equal((await invoke('test',{...body,role:'player'})).status,400);
  assert.equal((await invoke('test',body)).status,201);
  assert.equal(users.length,1);
  assert.equal(users[0].app_metadata.palyapont_staff_role,'receptionist');
  assert.equal(users[0].app_metadata.palyapont_created_by,'creator');
});
