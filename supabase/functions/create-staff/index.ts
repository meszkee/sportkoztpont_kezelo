import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

function respond(status: number, body: object) {
  return Response.json(body, { status, headers });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return respond(405, { error: 'Csak POST kérés engedélyezett.' });
  const token = req.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return respond(401, { error: 'Bejelentkezés szükséges.' });

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return respond(500, { error: 'Hiányos szerverbeállítás.' });
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user) return respond(401, { error: 'Érvénytelen munkamenet.' });
  const { data: manager, error: profileError } = await admin.from('profiles')
    .select('id, block_reason').eq('id', user.id).eq('role', 'manager').eq('is_active', true).maybeSingle();
  if (profileError) return respond(500, { error: 'A jogosultság ellenőrzése sikertelen.' });
  if (!manager) return respond(403, { error: 'Aktív vezetői fiók szükséges.' });

  const input = await req.json().catch(() => null);
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
  const role = input?.role;
  if (name.length < 2 || name.length > 100 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !['receptionist', 'manager'].includes(role)) {
    return respond(400, { error: 'Érvénytelen név, e-mail-cím vagy szerepkör.' });
  }

  // Only return the generated login secret to the authenticated creator in this response.
  const password = 'Pp!9' + crypto.randomUUID().replaceAll('-', '');
  const { error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { name },
    app_metadata: { palyapont_staff_role: role, palyapont_created_by: user.id },
  });
  if (error) {
    if (error.code === 'email_exists' || error.code === 'user_already_exists') {
      return respond(409, { error: 'Az e-mail-cím már foglalt.' });
    }
    return respond(400, { error: 'A fiók létrehozása sikertelen.' });
  }
  return respond(201, { password });
});
