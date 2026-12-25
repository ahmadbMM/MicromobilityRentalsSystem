-- The Privacy Notice of 27 December 2026 says when sign-in links, ticket links and sign-in keys are deleted. Each is already
-- swept a few at a time when a new one is made; this job, once a day, makes the words true on quiet days too.
-- Run after 20261227110000, 20261227150000 and 20261227170000. Safe to run again. Touches only rows that have ended.
-- Rollback: select cron.unschedule('mm-links-purge');
do $cron$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'mm-links-purge';
    perform cron.schedule('mm-links-purge', '50 0 * * *', $j$
delete from public.customer_signin_links where ends_at < now() - interval '30 days';
delete from public.ticket_links t using public.queue_entries q
 where q.id = t.entry_id and public._safe_date(q.session_date) < (now() at time zone 'Asia/Riyadh')::date - 2;
delete from public.customer_keeps where expires_at <= now();
$j$);
  end if;
end $cron$;
