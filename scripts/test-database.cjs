// Disposable PostgreSQL. No connection to a deployed project or production credentials.
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { handler } = require('./edge-harness.cjs');
const { randomUUID } = require('node:crypto');

async function run() {
  const db = new PGlite({ extensions: { pgcrypto } });
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      grant usage on schema auth to public;
      create table auth.users (
        id uuid primary key, email text, raw_user_meta_data jsonb default '{}',
        raw_app_meta_data jsonb default '{}', email_confirmed_at timestamptz default now()
      );
      create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub',true), '')::uuid $$;
      create function auth.role() returns text language sql stable as
      $$ select current_setting('role') $$;
    `);
    const dir = path.join(__dirname, '../supabase/migrations');
    for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.sql')).sort()) {
      console.log('Migration', file);
      await db.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
    }
    const query = async (sql, args = []) => (await db.query(sql, args)).rows;
    const one = async (sql, args) => (await query(sql, args))[0];
    const login = async user => {
      await db.exec('reset role');
      await query("select set_config('request.jwt.claim.sub',$1,false)", [user || '']);
      if (user) await db.exec('set role authenticated');
    };
    const [owner, first, second, manager, reception] = Array.from({length: 5}, () => randomUUID());
    for (const [index, id] of [owner, first, second, manager, reception].entries()) {
      await query('insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)',
        [id, 'test' + index + '@example.org', JSON.stringify({ name: 'Teszt ' + index, phone: '3630555555' + index })]);
    }
    await query("update public.profiles set role='manager' where id=$1",[manager]);
    await query("update public.profiles set role='receptionist' where id=$1",[reception]);
    const staffId = randomUUID();
    const signup = (id, email, user, app) => query(
      'insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values ($1,$2,$3,$4)',
      [id, email, JSON.stringify(user), JSON.stringify(app)]);
    const staffMeta = { palyapont_staff_role: 'receptionist', palyapont_created_by: manager };
    await assert.rejects(() => signup(randomUUID(),'denied@example.org',{name:'Denied'},
      { ...staffMeta, palyapont_created_by: owner }), /vezetői/);
    // Only the HTTP boundary is substituted. The real handler writes through the Auth trigger.
    const admin = {
      auth: {
        getUser: async () => ({ data: { user: { id: manager } } }),
        admin: { createUser: async input => {
          await signup(staffId, input.email, input.user_metadata, input.app_metadata);
          return {};
        } },
      },
      from: () => admin, select: () => admin, eq: () => admin,
      maybeSingle: async () => ({data: await one(
        "select id from public.profiles where id=$1 and role='manager' and is_active",[manager])}),
    };
    const provision = handler('create-staff',admin);
    const created = await provision('test',{email:'agent@example.org',name:'Próba Recepciós',role:'receptionist'});
    assert.equal(created.status,201);
    assert.ok((await created.json()).password.length >= 30);
    const publicId = randomUUID();
    await signup(publicId,'player@example.org',{name:'Teszt Játékos',phone:'06304222222',role:'manager'}, {});
    assert.equal((await one('select role from public.profiles where id=$1',[publicId])).role,'player');
    await login(manager);
    const staff = await query("select * from public.manager_accounts('agent@example.org',0)");
    assert.equal(staff.length,1);
    assert.equal(staff[0].role,'receptionist');
    assert.equal((await one("select id from public.manager_accounts('Próba',0)")).id,staffId);
    await login(staffId);
    await query("select public.lookup_phone_customer('06304222222')");
    await login(manager);
    await query('select public.set_account_status($1,false,null)',[staffId]);
    await login(staffId);
    await assert.rejects(() => query("select public.lookup_phone_customer('06304222222')"),/recepciós/);
    await login();
    console.log('PASS: staff creation, directory search, public registration and inactive sessions');
    const courts = await query('select id, name, parent_court_id from public.courts order by name');
    const child = courts.find(c => c.parent_court_id);
    const sibling = courts.find(c => c.parent_court_id && c.id !== child.id);
    const book = async (court, hour) => (await one(
      'select id from public.create_palyapont_booking($1,current_date+3,$2::smallint,8::smallint)',[court,hour])).id;
    const join = async () => (await one('select public.join_waitlist($1,current_date+3,17) as n',[child.id])).n;
    await login(owner);
    const reservation = await book(child.id,17);
    const live = await book(sibling.id,15);
    const { invite_token } = await one('select invite_token from public.bookings where id=$1',[live]);
    await login();
    await db.exec('set role anon');
    await query("select public.respond_to_booking_invite($1,'going','Teszt Vendég','anon-test')",[invite_token]);
    await login();
    await query("update public.bookings set booking_date=(now() at time zone 'Europe/Budapest')::date, booking_hour=extract(hour from now() at time zone 'Europe/Budapest')::smallint where id=$1",[live]);
    await login(owner);
    await assert.rejects(() => query('select public.checkin_palyapont_booking($1,null,0,0,null,null,true)',[live]), /150 m/);
    await query('select public.checkin_palyapont_booking($1,null,47.4735,19.0558,null,null,true)',[live]);
    assert.equal((await one('select checked_in_count from public.bookings where id=$1',[live])).checked_in_count,1);
    console.log('PASS: registration trigger, booking, guest invite, GPS distance and check-in');
    await assert.rejects(join);
    await assert.rejects(() => book(child.parent_court_id,17));
    await book(sibling.id,17);
    await login(first);
    assert.equal(await join(),1);
    assert.equal(await join(),1);
    await assert.rejects(() => query('select * from public.waitlist_entries'), /permission denied/);
    await assert.rejects(() => query('select * from public.claim_waitlist_mail()'), /permission denied/);
    await assert.rejects(() => query("update public.profiles set role='manager' where id=$1",[first]), /permission denied/);
    await assert.rejects(() => query("select * from public.manager_accounts()"));
    await assert.rejects(() => query("select public.manager_report(current_date,7)"));
    await login(second);
    assert.equal(await join(),2);
    assert.equal((await one('select * from public.my_waitlist_positions()')).place,2);
    await login(owner);
    await query('select public.cancel_palyapont_booking($1)',[reservation]);
    await assert.rejects(() => book(child.id,17), /várólistás/);
    await login(first);
    assert.equal((await one('select * from public.calendar_waitlist_holds()')).is_mine,true);
    await login();
    assert.equal((await one("select count(*)::int as n from public.notifications where user_id=$1 and title like 'Te következel%'",[first])).n,1);
    const lease = await one('select extract(epoch from expires_at-now())::int as seconds from public.waitlist_entries where user_id=$1',[first]);
    assert.ok(lease.seconds <= 1800 && lease.seconds > 1790);
    await db.exec('set role service_role');
    const mails = await query('select * from public.claim_waitlist_mail()');
    assert.equal(mails.length,1);
    assert.equal(mails[0].email,'test1@example.org');
    assert.equal((await query('select * from public.claim_waitlist_mail()')).length,0);
    await query('select public.finish_waitlist_mail($1)', [mails[0].mail_id]);
    await login();
    await query("update public.waitlist_entries set expires_at=now()-interval '1 minute' where user_id=$1",[first]);
    await query('select private.run_waitlist_jobs()');
    await db.exec('set role service_role');
    const delivered = [];
    const worker = handler('waitlist-mail', {
      rpc: async (name, args) => {
        if (name === 'claim_waitlist_mail') return {data:await query('select * from public.claim_waitlist_mail()')};
        assert.equal(name,'finish_waitlist_mail');
        await query('select public.finish_waitlist_mail($1)',[args.p_id]);
        return {};
      },
    }, async (_url, options) => {
      delivered.push(JSON.parse(options.body));
      return new Response(null,{status:200});
    });
    assert.deepEqual(await (await worker('test-WAITLIST_CRON_SECRET')).json(),{claimed:1,sent:1});
    assert.deepEqual(delivered[0].to,['test2@example.org']);
    assert.match(delivered[0].text,/17:00/);
    assert.deepEqual(await (await worker('test-WAITLIST_CRON_SECRET')).json(),{claimed:0,sent:0});
    await login(first);
    await assert.rejects(() => book(child.id,17), /várólistás/);
    await login(second);
    const accepted = await book(child.id,17);
    assert.equal((await query('select * from public.calendar_waitlist_holds()')).length,0);
    await login();
    assert.equal((await one('select user_id from public.bookings where id=$1',[accepted])).user_id,second);
    assert.equal((await query('select * from public.waitlist_entries where booking_id=$1',[reservation])).length,0);
    assert.equal((await query('select * from public.claim_waitlist_mail()')).length,0);
    console.log('PASS: FIFO, protected slots, expiry, mail, linked courts, player RLS');
    await login(manager);
    const report = await one('select public.manager_report(current_date,7,null,$1) as days',[child.id]);
    assert.equal(report.days.length,7);
    assert.deepEqual(report.days[3].occupied_hours,[17]);
    await query('select public.set_account_status($1,false,$2)',[first,'teszt']);
    await login(first);
    await assert.rejects(() => book(child.id,16));
    await login(manager);
    await query('select public.set_account_status($1,true,null)',[first]);
    await login(first);
    await book(child.id,16);
    console.log('PASS: manager report, account suspension and reactivation');
    const phone = async (hour, number = '06301234567', player = null) => (await one(
      "select public.create_phone_booking($1,$2,'Vendég Elek',$3,current_date+3,$4,4) as id",
      [number, player, child.id, hour])).id;
    await assert.rejects(() => phone(14), /recepciós/);
    await login(reception);
    await assert.rejects(() => phone(17));
    const registered = await phone(14, '06305555550', owner);
    assert.equal((await one('select user_id from public.bookings where id=$1',[registered])).user_id,owner);
    const guest = await phone(13);
    const other = await phone(12);
    const manual = await phone(11);
    const participant = await one('select id from public.booking_participants where booking_id=$1',[manual]);
    await query('select public.receptionist_manual_checkin($1,$2,null)', [manual,participant.id]);
    assert.equal((await one('select checked_in_count from public.bookings where id=$1',[manual])).checked_in_count,1);
    await login();
    await query("update public.bookings set status='no_show', booking_date=(now() at time zone 'Europe/Budapest')::date where id in ($1,$2)",[guest,other]);
    await login(reception);
    await assert.rejects(() => phone(10, '+36301234567'), /regisztrált/);
    await query("select public.revert_palyapont_no_show($1,'Recepciós javítás')",[guest]);
    await phone(10);
    console.log('PASS: telephone, linkage, staff access, manual check-in, two strikes, reversal');
  } finally {
    await db.close();
  }
}
run().catch(error => {
  console.error(error.message, error.where, error.detail, error.position, error.stack?.slice(0, 450));
  process.exitCode = 1;
});
