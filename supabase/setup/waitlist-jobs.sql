-- Run as the project owner after deploying waitlist-mail and configuring Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('palyapont-waitlist','* * * * *','select private.run_waitlist_jobs()');
select cron.schedule('palyapont-waitlist-mail','* * * * *',$job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='palyapont_url') || '/functions/v1/waitlist-mail',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='palyapont_waitlist_secret')
    ),
    body := '{}'::jsonb, timeout_milliseconds := 115000
  )
  where exists(select 1 from private.waitlist_mail where sent_at is null and retry_at<=now() and valid_until>now());
$job$);
