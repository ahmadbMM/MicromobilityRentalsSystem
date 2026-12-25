-- ============================================================================
-- Rollback of 20261227230000_xp25_t100_bike.sql: the four functions back to the text they had (each change undone on the live
-- text, found exactly once), the new function and the trigger dropped, the two settings and the ledger row deleted. A T100
-- registration still on 'Any' (needs a bike, type not chosen) keeps it, so the number of bikes needed is not lost: staff give it
-- a type in Race and team. The words of the Updates line stay, for lines already written.
-- ============================================================================
begin;
set local lock_timeout = '5s';

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public.customer_create_booking(text,text,jsonb)',
     $a$    if _type = 'Any' and coalesce(s.ride_kind, '') <> 'saturday' then$a$,
     $b$    if _type = 'Any' and coalesce(s.ride_kind, '') not in ('saturday', 't100r') then$b$),
    ('public._tri_bike_follow(text)',
     $a$      update queue_entries set type_preference = 'Own', size = '', height = null where id = p_entry;$a$,
     $b$      update queue_entries e set size = '', height = null,
             type_preference = case when (select s.ride_kind from sessions s where s.id = e.session_id) = 't100r' then 'Any' else 'Own' end   -- the T100: to be chosen (20261227230000)
       where e.id = p_entry;$b$),
    ('public.staff_tri_save(text,text,text,text,text,text,integer)',
     $a$  if p_type is not null and p_type not in ('Own', 'None') and not coalesce(p_height between 80 and 230, false) then$a$,
     $b$  if p_type = 'Any' and coalesce(v_kind, '') <> 't100r' then   -- "type to be chosen" is the T100's alone (20261227230000)
    raise exception 'BAD_INPUT' using errcode = '22023', detail = 'type_preference';
  end if;
  if p_type is not null and p_type not in ('Own', 'None', 'Any') and not coalesce(p_height between 80 and 230, false) then$b$),
    ('public._updates_sweep()',
     $a$  delete from push_outbox where created_at < now() - interval '90 days';$a$,
     $b$  delete from push_outbox where created_at < now() - interval '90 days'
    and (tag <> 't100-bike' or created_at < now() - interval '400 days');   -- said once for ever: its row is what remembers it (20261227230000)$b$)
  ) v(fn, a, b) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    n := (length(d) - length(replace(d, p.b, ''))) / length(p.b);
    if n <> 1 then raise exception '%: the text to undo was found % times, not once: %', p.fn, n, left(btrim(p.b), 80); end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;

drop trigger if exists site_content_t100_bikes on public.site_content;
drop function if exists public._t100_bikes_out();
drop function if exists public.customer_t100_bike(text, text, text, text, integer, text);
delete from public.site_content where key in ('t100.bikes', 't100.train');
delete from supabase_migrations.schema_migrations where version = '20261227230000';

commit;

notify pgrst, 'reload schema';
