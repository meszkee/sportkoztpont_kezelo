// Scheduled worker. Only the server-side scheduler knows WAITLIST_CRON_SECRET.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

Deno.serve(async request => {
  const token = Deno.env.get('WAITLIST_CRON_SECRET');
  if (request.method !== 'POST' || !token || request.headers.get('Authorization') !== 'Bearer ' + token) {
    return new Response('Forbidden', { status: 403 });
  }
  const sender = Deno.env.get('WAITLIST_FROM');
  const key = Deno.env.get('RESEND_API_KEY');
  if (!sender || !key) return new Response('Missing email configuration', { status: 503 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.rpc('claim_waitlist_mail');
  if (error) return new Response('Cannot claim messages', { status: 500 });
  let sent = 0;
  for (const mail of data) {
    try {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key, 'Content-Type': 'application/json',
          'Idempotency-Key': 'palyapont-waitlist-' + mail.mail_id,
        },
        body: JSON.stringify({ from: sender, to: [mail.email], subject: mail.subject, text: mail.body }),
        signal: AbortSignal.timeout(5000),
      });
      await result.body?.cancel();
      if (!result.ok) continue;
      const ack = await db.rpc('finish_waitlist_mail', { p_id: mail.mail_id });
      if (!ack.error) sent++;
    } catch {
      // The database lease expires automatically. Never log addresses or access tokens.
    }
  }
  return Response.json({ claimed: data.length, sent }, { status: sent === data.length ? 200 : 503 });
});
