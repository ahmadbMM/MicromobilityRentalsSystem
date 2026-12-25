-- ============================================================================
-- Rollback of 20261227140000_xp25_waitlist.sql: the nine functions back to the text they had (each change undone on the live
-- text, found exactly once), the new functions and the two triggers dropped, the ledger row deleted. Run it before the
-- rollback of 20261227130000. The columns stay (wl_told_at, wl_also, here_at, here_ok, sessions.wl_closed_at,
-- waitlist_offers.type / size) with what they hold, and so does the view with its four last columns: nothing reads them then.
-- An offer of a second choice still open is closed first: without its type a claim would give the wrong bike.
-- A session under No more places moves again by itself after this.
-- ============================================================================
begin;
set local lock_timeout = '5s';

update public.waitlist_offers set status = 'closed' where status = 'open' and type is not null;

do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    ('public._wl_plan(text,timestamptz)',
     $a$  if not found or coalesce(s.needs_approval, false) then return 'staff'; end if;$a$,
     $b$  if not found or coalesce(s.needs_approval, false) or s.wl_closed_at is not null then return 'staff'; end if;$b$),
    ('public._promote_next_waitlist(text)',
     $a$  if not found then return null; end if;$a$,
     $b$  if not found then return _wl_also_promote(p_session_id); end if;   -- nobody's own type has a place: a second choice (20261227140000)$b$),
    ('public._wl_offer_fill(text)',
     $a$  end loop;
  return _n;$a$,
     $b$  end loop;
  if _n < _free then _n := _n + _wl_also_offers(p_session_id, _free - _n, _mroom, _min); end if;   -- second choices (20261227140000)
  return _n;$b$),
    ('public._wl_offer_fill(text)',
     $a$  _min := _wl_claim_min();$a$,
     $b$  _min := _wl_offer_min(p_session_id);$b$),
    ('public._out_bikes_room(text,text,text,boolean)',
     $a$  return _live < greatest(0, _places - _n);$a$,
     $b$  return _live + _wl_also_held(p_session_id, p_type, p_exclude) < greatest(0, _places - _n);$b$),
    ('public._type_full_guard()',
     $a$  if _live < greatest(0, _places - _n) then return new; end if;$a$,
     $b$  _live := _live + _wl_also_held(new.session_id, new.type_preference, new.id);   /* on offer to a second choice (20261227140000) */
  if _live < greatest(0, _places - _n) then return new; end if;$b$),
    ('public._wl_type_over(text,text)',
     $a$       and coalesce(q.type_preference, '') not in ('', 'Any', 'Own')
$a$,
     $b$       and coalesce(q.type_preference, '') not in ('', 'Any', 'Own')
       and not (q.status = 'waitlist' and exists (select 1 from waitlist_offers o where o.booking_id = q.id and o.status = 'open'
                                                     and o.expires_at > now() and o.type is not null and o.session_id = q.session_id))
$b$),
    ('public._enforce_booking_price()',
     $a$  if tg_op = 'UPDATE' and (select is_staff()) then return new; end if;$a$,
     $b$  if tg_op = 'UPDATE' and coalesce(current_setting('mm.wl_also', true), '') <> '1' and (select is_staff()) then return new; end if;$b$),
    ('public.customer_claim_get(text)',
     $a$    'booking_status', q.status, 'queue_num', q.queue_num,$a$,
     $b$    'booking_status', q.status, 'queue_num', q.queue_num,
    'second', o.type is not null, 'type', coalesce(o.type, q.type_preference), 'size', case when o.type is null then q.size else o.size end,
    'price', case when o.type is null then q.price when coalesce(q.promo_code, '') = '' and not coalesce(q.paid, false)
                  then _fare_now(o.session_id, q.id, o.type) end,$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  _own := coalesce(_s.event_kind,'') = 'community' and coalesce(_s.ride_kind,'') = 'petromin';$a$,
     $b$  if o.type is not null then   /* the rider's second choice: every count below is of that type (20261227140000) */
    if o.type = any(coalesce(_s.closed_types, '{}'::text[])) or not _wl_also_pays(q, o.type) then
      return jsonb_build_object('ok', false, 'reason', 'FULL');
    end if;
    q.type_preference := o.type;
  end if;
  _own := coalesce(_s.event_kind,'') = 'community' and coalesce(_s.ride_kind,'') = 'petromin';$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  update queue_entries set status = 'waiting' where id = q.id and status = 'waitlist';
  get diagnostics _n = row_count;$a$,
     $b$  if o.type is null then
    update queue_entries set status = 'waiting' where id = q.id and status = 'waitlist';
    get diagnostics _n = row_count;
  else
    _n := _wl_also_seat(q.id, o.type, o.size);
  end if;$b$),
    ('public.customer_claim_spot(text,boolean)',
     $a$  return jsonb_build_object('ok', true, 'queue_num', q.queue_num);$a$,
     $b$  update queue_entries set wl_told_at = now() where id = q.id;   -- they took it themselves (20261227140000)
  return jsonb_build_object('ok', true, 'queue_num', q.queue_num);$b$)
  ) v(fn, b, a) loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.a in d) = 0 then raise notice '%: already back', p.fn; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception '%: the text to change was found % times, not once: %', p.fn, n, left(p.a, 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

drop trigger if exists queue_entries_wl_marks on public.queue_entries;
drop trigger if exists sessions_wl_reopen on public.sessions;
drop function if exists public._wl_marks_guard();
drop function if exists public.customer_booking_state(text, text, text[]);
drop function if exists public.customer_wl_told(text, text, text[], boolean);
drop function if exists public.booking_here(text, text, text, boolean, boolean);
drop function if exists public.booking_wl_also(text, text, text, jsonb);
drop function if exists public._wl_also_promote(text);
drop function if exists public._wl_also_offers(text, int, int, int);
drop function if exists public._wl_also_seat(text, text, text);
drop function if exists public._wl_also_fit(public.queue_entries, public.sessions);
drop function if exists public._wl_also_pays(public.queue_entries, text);
drop function if exists public._wl_also_room(public.sessions, text, text);
drop function if exists public._wl_also_held(text, text, text);
drop function if exists public._wl_offer_min(text);
delete from supabase_migrations.schema_migrations where version = '20261227140000';
commit;
notify pgrst, 'reload schema';
