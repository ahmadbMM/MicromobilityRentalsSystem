-- ============================================================================
-- A rider's change to their own booking, said before it is made (the user, 2026-12-30: "i want the customers to be able to
-- edit and reschedule and cancel their booking easily from the website and booking website, if modifying or editing their
-- booking would make them have to pay more or move them to the waitlist make them confirm it while telling them clearly
-- what will happen especially the waitlist and that they would need to wait"). For PROD and STAGING.
--
-- Before this a move onto a full date and a change to a bike type with no place left were refused, a rider added on a full
-- night was waitlisted and told afterwards, a dearer bike type was priced without a question, and a party's move went rider
-- by rider (a refusal half way left it on two dates). This reverses the owner's answer of 2026-12-25 to "May a rider move
-- their booking onto a full date's waitlist?" (No): the rider now may, once they have read what it means and said yes.
--
-- What it adds
--  1. customer_booking_change(p_id, p_token, p_change): one change to the account's own booking on a session, all of it or
--     none of it: riders taken off, riders' own changes (bike type, height, size, a co-rider's name), a move to another
--     session, riders added. It goes through the doors the pages already use, row by row (customer_booking_update,
--     customer_create_booking), so every rule of theirs and every trigger of queue_entries decides as before.
--       p_change = { "session": the booking's session,
--                    "ids":      [row ids]   the rows a move is for (left out: every live row of the booking),
--                    "expected": [row ids]   the live rows the page's form was filled from (another set answers "changed"),
--                    "to":       a session   the move,
--                    "rows":     [{"id", "patch": {type_preference, height, size, name}}],
--                    "remove":   [row ids],
--                    "add":      [entries as customer_create_booking takes them, for this session],
--                    "apply":    true to make the change; anything else only says what it would do,
--                    "agreed":   {"wait": [row ids], "more": number, "lockers": number}   what the rider said yes to }
--     It answers what the change does: each rider's place before and after ("rows"), who would be on a waitlist that the
--     rider has to hear of ("wait": a rider moved who lands on one, a rider with a place who loses it, a rider added who
--     gets none; "why" on their row is 'type' when it is their bike type that has no place and 'date' when the session has
--     none), how much more the booking then costs ("more": what is still to pay plus what the wallet paid, after less
--     before, never under 0) and how many lockers the move cannot take along ("lockers").
--     Without "apply" everything it did is undone before it answers: {"ok": true, "applied": false, ...}.
--     With "apply" it is kept only when nothing in the answer goes past what "agreed" names; otherwise everything is undone
--     and it answers {"ok": false, "error": "confirm", ...} with the same facts, for the page to ask. So nobody is put on a
--     waitlist, or made to pay more, by a place that went between the question and the yes: the page asks again.
--     A refusal undoes everything too: {"ok": false, "error", "id"?, "db"?: {code, message, details, hint}} where "db" is
--     the database's own refusal as the pages already read it (TYPE_CLOSED, NOT_OPEN_YET, GROUP_CAP, WAITLIST_FULL...).
--     Errors of its own: signin, bad, gone (none of the rows is live), changed, closed (a move the session does not take),
--     paid_type (a paid booking onto a dearer bike: the desk's, as before), refused.
--     Kept: the add-on stock follows where each rider landed (customer_addon_stock), as the pages did after their writes.
--  2. customer_booking_update, changed in place on its live text (md5 of prosrc 432b988127148f50402d6415ddf708fb, read on
--     2026-12-30, the same in both databases), three anchors that must each be found exactly once:
--     a. a move keeps "status": "waitlist" as the rider's own word when the row is already on a waitlist (it was read as "no
--        status asked", and a rider waiting for a full bike type could not take that wait to another date: TYPE_FULL);
--     b. a rider with a place may give it up to wait for another of our bike types on the same session: "status":
--        "waitlist" with a new "type_preference", on a session that takes bookings and nobody approves, never a Petromin
--        night (a full type stays shut there). A paid row onto a dearer bike is refused as before;
--     c. the place given up in b goes to the next rider in line, as a cancel's does.
--     No page sends either of the two today, so nothing changes for the pages now live.
--
-- Rows: none is changed. Runs twice without harm.
-- Rollback: supabase/rollbacks/20261230200000_booking_change.sql
-- Check (read only): supabase/checks/booking-change.sql
-- ============================================================================

begin;
set local lock_timeout = '5s';

do $pre$
declare x text;
begin
  foreach x in array array['public.customer_booking_update(text,text,text,jsonb)', 'public.customer_create_booking(text,text,jsonb)',
                           'public.customer_addon_stock(text,text,jsonb)', 'public._cust_token_ok(text,text)', 'public._addon_map(text)',
                           'public._promote_next_waitlist(text)', 'public._session_window(public.sessions)', 'public._type_ok(text)',
                           'public._wl_type_left(public.sessions,text,text)', 'public._out_eff(jsonb,jsonb)'] loop
    if to_regprocedure(x) is null then raise exception 'booking_change needs %', x; end if;
  end loop;
  if to_regclass('public.locker_rentals') is null then raise exception 'booking_change needs public.locker_rentals'; end if;
end $pre$;

create temp table _bkc_before on commit drop as
select p.oid::regprocedure::text as sig, p.proowner, p.prosecdef, p.provolatile, coalesce(p.proconfig, '{}')::text as cfg,
       coalesce(p.proacl::text, '') as acl
  from pg_proc p
 where p.oid = 'public.customer_booking_update(text,text,text,jsonb)'::regprocedure;

-- ── 1. customer_booking_update: the rider's own word to wait ────────────────────────────────────────────────────────
do $patch$
declare p record; d text; n int;
begin
  for p in select * from (values
    -- a. on a move, "waitlist" asked by a row already waiting is still the rider's word
    ($a$    _new_status := case when coalesce(_to.status,'') = 'full' or _want = 'waitlist' then 'waitlist' else 'waiting' end;$a$,
     $b$    _new_status := case when coalesce(_to.status,'') = 'full' or coalesce(_p->>'status','') = 'waitlist'   -- the rider's own word, waiting already or not (20261230200000)
                        then 'waitlist' else 'waiting' end;$b$),
    -- b. a place given up to wait for another bike type, the rider's own choice
    ($a$  elsif _want in ('waiting','waitlist') then
    if q.status <> 'cancelled' or coalesce(q.cancelled_by,'') <> 'customer' then return false; end if;$a$,
     $b$  elsif _want = 'waitlist' and q.status = 'waiting' then
    /* A rider gives up their place to wait for another of our bike types, their own choice, said yes to on the page
       (customer_booking_change, 20261230200000): only with that change of type, on a session that takes bookings and
       nobody approves. A full type stays shut on a Petromin night, as for a new booking there. */
    select * into _at from sessions where sessions.id = q.session_id;
    begin _ended := (select w.ends_at from _session_window(_at) w) <= now();
    exception when others then _ended := false; end;
    if _at.id is null or coalesce(_at.status,'') not in ('open','full') or coalesce(_at.needs_approval,false)
       or _at.wl_closed_at is not null or _at.session_date < _today or coalesce(_ended, false)
       or (coalesce(_at.event_kind,'') = 'community' and coalesce(_at.ride_kind,'') = 'petromin')
       or not (_p ? 'type_preference' and _type_ok(_p->>'type_preference')
               and (_p->>'type_preference') not in ('Any','Own')
               and (_p->>'type_preference') is distinct from q.type_preference) then
      return false;
    end if;
    _new_status := 'waitlist';
  elsif _want in ('waiting','waitlist') then
    if q.status <> 'cancelled' or coalesce(q.cancelled_by,'') <> 'customer' then return false; end if;$b$),
    -- c. the place given up goes to the next in line
    ($a$  if (q.status = 'waiting' and (_new_status = 'cancelled' or _move)) or _to_own$a$,
     $b$  if (q.status = 'waiting' and (_new_status in ('cancelled','waitlist') or _move)) or _to_own   -- 'waitlist': a place given up to wait for another type (20261230200000)$b$)
  ) v(a, b) loop
    d := pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure);
    if position(p.b in d) > 0 then raise notice 'customer_booking_update: already changed'; continue; end if;
    n := (length(d) - length(replace(d, p.a, ''))) / length(p.a);
    if n <> 1 then raise exception 'customer_booking_update: the text to change was found % times, not once: %', n, left(p.a, 80); end if;
    execute replace(d, p.a, p.b);
  end loop;
end $patch$;

-- ── 2. The change, said first ───────────────────────────────────────────────────────────────────────────────────────
create or replace function public.customer_booking_change(p_id text, p_token text, p_change jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $fn$
declare
  c jsonb := coalesce(p_change, '{}'::jsonb);
  k_id constant text := '^[A-Za-z0-9_-]{1,64}$';
  v_sid text; v_to text; v_apply boolean; v_ag jsonb;
  v_live text[]; v_ids text[]; v_remove text[] := '{}'; v_expected text[]; v_ag_wait text[] := '{}';
  v_add jsonb := '[]'::jsonb;
  v_patch jsonb := '{}'::jsonb;        -- {row id: what the rider changes on it}
  v_before jsonb := '{}'::jsonb;       -- {row id: the row as it stood}
  v_lk_ids uuid[] := '{}';
  v_owed0 numeric := 0; v_owed1 numeric := 0;
  v_id text; v_p jsonb; v_b jsonb; v_x jsonb; v_ok boolean; v_e jsonb; v_e2 jsonb;
  v_why jsonb := '{}'::jsonb;          -- {row id: 'type'}: a rider who waits for their bike type
  v_added text[] := '{}';
  v_fail jsonb; v_need boolean := false;
  v_rows jsonb := '[]'::jsonb; v_wait text[] := '{}'; v_more numeric := 0; v_lk int := 0;
  v_s sessions%rowtype; v_t sessions%rowtype; v_nowait boolean;
  v_it record; v_d int;
  v_msg text; v_det text; v_hint text; v_state text;
begin
  if p_id is null or p_token is null or not _cust_token_ok(p_id, p_token) then
    return jsonb_build_object('ok', false, 'error', 'signin');
  end if;
  if jsonb_typeof(c) <> 'object' then return jsonb_build_object('ok', false, 'error', 'bad'); end if;
  v_sid := c->>'session';
  v_to := nullif(c->>'to', '');
  v_apply := coalesce((c->'apply') = 'true'::jsonb, false);
  v_ag := case when jsonb_typeof(c->'agreed') = 'object' then c->'agreed' else '{}'::jsonb end;
  if v_sid is null or v_sid !~ k_id or (v_to is not null and (v_to !~ k_id or v_to = v_sid)) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  -- every list is one of ids, twenty at most
  for v_it in select * from (values ('ids'), ('expected'), ('remove')) v(k) loop
    if c ? v_it.k and (jsonb_typeof(c->v_it.k) <> 'array' or jsonb_array_length(c->v_it.k) > 20
         or exists (select 1 from jsonb_array_elements(c->v_it.k) e where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ k_id)) then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
  end loop;
  if jsonb_typeof(v_ag->'wait') = 'array' then
    select coalesce(array_agg(e #>> '{}'), '{}') into v_ag_wait from jsonb_array_elements(v_ag->'wait') e where jsonb_typeof(e) = 'string';
  end if;
  if c ? 'rows' and (jsonb_typeof(c->'rows') <> 'array' or jsonb_array_length(c->'rows') > 20
       or exists (select 1 from jsonb_array_elements(c->'rows') e
                   where jsonb_typeof(e) <> 'object' or coalesce(e->>'id', '') !~ k_id or jsonb_typeof(e->'patch') <> 'object')) then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if c ? 'add' then
    if jsonb_typeof(c->'add') <> 'array' or jsonb_array_length(c->'add') > 10 or v_to is not null
       or exists (select 1 from jsonb_array_elements(c->'add') e
                   where jsonb_typeof(e) <> 'object' or e->>'session_id' is distinct from v_sid or coalesce(e->>'id', '') !~ k_id) then
      return jsonb_build_object('ok', false, 'error', 'bad');
    end if;
    v_add := c->'add';
  end if;

  -- the account's own changes to one booking take turns (the key customer_create_booking_checked holds too)
  for v_it in select k from (values (v_sid), (v_to)) v(k) where k is not null order by k loop
    perform pg_advisory_xact_lock(hashtext('cbk_edit:' || p_id || ':' || v_it.k));
  end loop;
  perform 1 from queue_entries q
   where q.customer_id = p_id and q.session_id = v_sid and q.status in ('waiting', 'waitlist')
   order by q.id for update of q;
  select coalesce(array_agg(q.id order by q.queue_num, q.id), '{}') into v_live
    from queue_entries q
   where q.customer_id = p_id and q.session_id = v_sid and q.status in ('waiting', 'waitlist');
  if cardinality(v_live) = 0 then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  if c ? 'expected' then
    select coalesce(array_agg(e #>> '{}'), '{}') into v_expected from jsonb_array_elements(c->'expected') e;
    if (select array_agg(z order by z) from unnest(v_expected) z) is distinct from (select array_agg(z order by z) from unnest(v_live) z) then
      return jsonb_build_object('ok', false, 'error', 'changed');
    end if;
  end if;
  if c ? 'ids' then
    select coalesce(array_agg(e #>> '{}'), '{}') into v_ids from jsonb_array_elements(c->'ids') e;
    if cardinality(v_ids) = 0 or not (v_ids <@ v_live) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
    -- in the booking's own order, so the numbers on another session follow it
    select array_agg(z order by array_position(v_live, z)) into v_ids from (select distinct unnest(v_ids) z) u;
  else
    v_ids := v_live;
  end if;
  if c ? 'remove' then
    select coalesce(array_agg(distinct e #>> '{}'), '{}') into v_remove from jsonb_array_elements(c->'remove') e;
    if not (v_remove <@ v_live) then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
  end if;
  -- what the rider changes on a row: these four and nothing else (never a status, a session, a price, a code, add-ons)
  if c ? 'rows' then
    for v_x in select * from jsonb_array_elements(c->'rows') loop
      v_id := v_x->>'id';
      if not (v_id = any(v_live)) or v_id = any(v_remove) or v_patch ? v_id then return jsonb_build_object('ok', false, 'error', 'gone'); end if;
      select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_p
        from jsonb_each(v_x->'patch') e where e.key in ('type_preference', 'height', 'size', 'name');
      v_patch := v_patch || jsonb_build_object(v_id, v_p);
    end loop;
  end if;
  if v_to is null and v_patch = '{}'::jsonb and cardinality(v_remove) = 0 and jsonb_array_length(v_add) = 0 then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;

  select * into v_s from sessions where id = v_sid;
  if v_to is not null then select * into v_t from sessions where id = v_to; end if;
  -- a full bike type stays shut on a Petromin night: nobody waits for one there
  v_nowait := coalesce(coalesce(v_t.event_kind, v_s.event_kind), '') = 'community' and coalesce(coalesce(v_t.ride_kind, v_s.ride_kind), '') = 'petromin';

  select coalesce(jsonb_object_agg(q.id, jsonb_build_object(
           'name', q.name, 'status', q.status, 'type', q.type_preference, 'price', coalesce(q.price, 0), 'paid', coalesce(q.paid, false),
           'wallet', coalesce(q.wallet_paid, 0), 'session', q.session_id, 'addons', q.addons, 'promo', coalesce(q.promo_code, ''))), '{}'::jsonb),
         coalesce(sum(case when coalesce(q.paid, false) then 0 else greatest(coalesce(q.price, 0) - coalesce(q.wallet_paid, 0), 0) end
                      + coalesce(q.wallet_paid, 0)), 0)
    into v_before, v_owed0
    from queue_entries q where q.id = any(v_live);
  select coalesce(array_agg(r.id), '{}') into v_lk_ids from locker_rentals r where r.booking_id = any(v_live) and r.status = 'reserved';

  begin   -- everything from here is undone unless the change is applied
    -- riders taken off first: the place each frees goes to the line before anybody here asks for one
    foreach v_id in array v_remove loop
      v_ok := null; v_e := null;
      begin
        v_ok := customer_booking_update(p_id, p_token, v_id, jsonb_build_object('status', 'cancelled', 'assigned_bike_id', null));
      exception when others then
        get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail, v_hint = pg_exception_hint, v_state = returned_sqlstate;
        v_e := jsonb_build_object('code', v_state, 'message', v_msg, 'details', v_det, 'hint', v_hint);
      end;
      if not coalesce(v_ok, false) then
        v_fail := jsonb_strip_nulls(jsonb_build_object('error', 'refused', 'id', v_id, 'db', v_e));
        raise exception using errcode = 'MC003', message = 'refused';
      end if;
    end loop;

    -- the riders who stay: their own changes, and the move
    foreach v_id in array v_live loop
      continue when v_id = any(v_remove);
      v_p := coalesce(v_patch->v_id, '{}'::jsonb);
      v_b := v_before->v_id;
      if v_to is not null and v_id = any(v_ids) then
        v_p := v_p || jsonb_build_object('session_id', v_t.id, 'session_day', v_t.day, 'session_date', v_t.session_date, 'status', 'waiting');
      end if;
      continue when v_p = '{}'::jsonb;
      v_ok := null; v_e := null;
      begin
        v_ok := customer_booking_update(p_id, p_token, v_id, v_p);
      exception when others then
        get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail, v_hint = pg_exception_hint, v_state = returned_sqlstate;
        v_e := jsonb_build_object('code', v_state, 'message', v_msg, 'details', v_det, 'hint', v_hint);
      end;
      /* No place for the rider's bike type: they may wait for it, which is theirs to say yes to. On a move the database
         says so (TYPE_FULL); on the same session a change of type to one of ours with no place answers a bare no, or
         TYPE_FULL where riders already wait for that type. */
      if not coalesce(v_ok, false) and not v_nowait
         and ((v_p ? 'session_id' and coalesce(v_e->>'message', '') = 'TYPE_FULL')
              or (not (v_p ? 'session_id') and v_b->>'status' = 'waiting' and v_p ? 'type_preference'
                  and (v_p->>'type_preference') not in ('Any', 'Own') and (v_p->>'type_preference') is distinct from v_b->>'type'
                  and (v_e is null or coalesce(v_e->>'message', '') = 'TYPE_FULL'))) then
        v_e2 := null;
        begin
          v_ok := customer_booking_update(p_id, p_token, v_id, v_p || jsonb_build_object('status', 'waitlist'));
        exception when others then
          get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail, v_hint = pg_exception_hint, v_state = returned_sqlstate;
          v_ok := false;
          v_e2 := jsonb_build_object('code', v_state, 'message', v_msg, 'details', v_det, 'hint', v_hint);
        end;
        if coalesce(v_ok, false) then v_e := null; v_why := v_why || jsonb_build_object(v_id, 'type');
        elsif v_e2 is not null then v_e := v_e2;   -- why they cannot wait either (the waitlist is full)
        end if;
      end if;
      if not coalesce(v_ok, false) then
        v_fail := jsonb_strip_nulls(jsonb_build_object(
          'error', case when v_e is not null then 'refused'
                        when v_p ? 'session_id' then 'closed'                                   -- the session takes no move, or the ride it leaves is over
                        when (v_b->>'paid')::boolean and v_p ? 'type_preference' then 'paid_type'   -- a paid booking onto a dearer bike, or past its code
                        else 'refused' end,
          'id', v_id, 'db', v_e));
        raise exception using errcode = 'MC003', message = 'refused';
      end if;
    end loop;

    -- riders added: new bookings, under every rule of a first one
    if jsonb_array_length(v_add) > 0 then
      v_e := null;
      begin
        select coalesce(array_agg(x.id), '{}') into v_added from customer_create_booking(p_id, p_token, v_add) x;
      exception when others then
        get stacked diagnostics v_msg = message_text, v_det = pg_exception_detail, v_hint = pg_exception_hint, v_state = returned_sqlstate;
        v_e := jsonb_build_object('code', v_state, 'message', v_msg, 'details', v_det, 'hint', v_hint);
      end;
      if v_e is not null or cardinality(v_added) <> jsonb_array_length(v_add) then
        v_fail := jsonb_strip_nulls(jsonb_build_object('error', 'refused', 'add', true, 'db', v_e));
        raise exception using errcode = 'MC003', message = 'refused';
      end if;
    end if;

    -- what stands now
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', z.id, 'name', coalesce(q.name, z.b->>'name'),
             'new', case when z.b is null then true end,
             'gone', case when q.id is null or q.status not in ('waiting', 'waitlist') then true end,
             'was', case when z.b is not null then jsonb_build_object('status', z.b->>'status', 'type', z.b->>'type', 'price', (z.b->>'price')::numeric,
                                                                    'paid', (z.b->>'paid')::boolean, 'session', z.b->>'session') end,
             'now', case when q.id is not null and q.status in ('waiting', 'waitlist')
                         then jsonb_build_object('status', q.status, 'type', q.type_preference, 'price', coalesce(q.price, 0),
                                                 'paid', coalesce(q.paid, false), 'session', q.session_id, 'queue_num', q.queue_num) end,
             -- 'type': it is the bike type that has no place while the session still has one; else the session
             'why', case when q.status = 'waitlist' and z.w then
                           case when v_why ? z.id then 'type'
                                when (select coalesce(s.status, '') <> 'full'
                                             and coalesce(_wl_type_left(s, q.type_preference, q.id), 1) <= 0
                                             and (select count(*) from queue_entries x
                                                   where x.session_id = s.id and coalesce(x.status, '') not in ('cancelled', 'removed', 'noshow', 'waitlist')
                                                     and ((coalesce(s.event_kind, '') = 'community' and coalesce(s.ride_kind, '') = 'petromin')
                                                          or coalesce(x.type_preference, '') <> 'Own'))
                                                 < coalesce(s.capacity, 12) - coalesce((select sum(greatest(0, floor((o.value #>> '{}')::numeric)))
                                                                                          from jsonb_each(_out_eff(s.out_bikes, s.svc_out)) o
                                                                                         where jsonb_typeof(o.value) = 'number'), 0)
                                        from sessions s where s.id = q.session_id) then 'type'
                                else 'date' end end)) order by z.o), '[]'::jsonb),
           coalesce(array_agg(z.id order by z.o) filter (where q.status = 'waitlist' and z.w), '{}'),
           coalesce(sum(case when q.id is null or q.status not in ('waiting', 'waitlist') then 0
                             else (case when coalesce(q.paid, false) then 0 else greatest(coalesce(q.price, 0) - coalesce(q.wallet_paid, 0), 0) end
                                   + coalesce(q.wallet_paid, 0)) end), 0)
      into v_rows, v_wait, v_owed1
      from (select u.id, u.o, v_before->u.id as b,
                   -- whose waitlist the rider has to hear of: a rider moved, a rider who had a place, a rider added
                   (v_before->u.id is null or (v_to is not null and u.id = any(v_ids)) or (v_before->u.id->>'status') = 'waiting') as w
              from unnest(v_live || v_added) with ordinality u(id, o)) z
      left join queue_entries q on q.id = z.id and q.customer_id = p_id;
    v_more := trim_scale(greatest(round(v_owed1 - v_owed0, 2), 0));
    select count(*) into v_lk from locker_rentals r where r.id = any(v_lk_ids) and r.status = 'cancelled';

    if not v_apply then
      raise exception using errcode = 'MC001', message = 'a look';
    end if;
    if exists (select 1 from unnest(v_wait) w where not (w = any(v_ag_wait)))
       or v_more > (case when (v_ag->>'more') ~ '^[0-9]{1,6}(\.[0-9]{1,2})?$' then (v_ag->>'more')::numeric else 0 end) + 0.005
       or v_lk > (case when (v_ag->>'lockers') ~ '^[0-9]{1,3}$' then (v_ag->>'lockers')::int else 0 end) then
      v_need := true;
      raise exception using errcode = 'MC002', message = 'not agreed';
    end if;

    -- kept: the add-on stock follows where each rider landed (a place given up gives its add-ons back, a place gained takes them)
    for v_it in
      select m.key as k,
             sum(case when (b.value->>'status') = 'waiting' and coalesce(q.status, '') <> 'waiting' then m.value::int
                      when (b.value->>'status') = 'waitlist' and q.status = 'waiting' then -(m.value::int) else 0 end)::int as d
        from jsonb_each(v_before) b
        left join queue_entries q on q.id = b.key
        cross join lateral jsonb_each_text(_addon_map(b.value->>'addons')) m
       where m.key <> 'locker'
       group by m.key
    loop
      v_d := v_it.d;
      while v_d <> 0 loop   -- twenty at a time, the most the stock function moves in one entry
        perform customer_addon_stock(p_id, p_token, jsonb_build_array(jsonb_build_object('id', v_it.k, 'delta', greatest(least(v_d, 20), -20))));
        v_d := v_d - greatest(least(v_d, 20), -20);
      end loop;
    end loop;
  exception
    when sqlstate 'MC001' then null;   -- a look: nothing is kept
    when sqlstate 'MC002' then null;   -- past what the rider said yes to: nothing is kept
    when sqlstate 'MC003' then null;   -- refused: nothing is kept
  end;

  if v_fail is not null then return jsonb_build_object('ok', false) || v_fail; end if;
  return jsonb_build_object('ok', not v_need, 'applied', v_apply and not v_need,
                            'rows', v_rows, 'wait', to_jsonb(v_wait), 'more', v_more, 'lockers', v_lk)
         || case when v_need then jsonb_build_object('error', 'confirm') else '{}'::jsonb end;
end $fn$;

comment on function public.customer_booking_change(text, text, jsonb) is
  'A rider''s change to their own booking, all of it or none: says who would wait and how much more it costs, and keeps it only when that was agreed (20261230200000).';

revoke all on function public.customer_booking_change(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.customer_booking_change(text, text, jsonb) to anon, authenticated;

-- ── checks ──────────────────────────────────────────────────────────────────────────────────────────────────────────
do $chk$
declare b record; d text;
begin
  for b in select * from _bkc_before loop
    if not exists (select 1 from pg_proc p where p.oid = b.sig::regprocedure and p.proowner = b.proowner and p.prosecdef = b.prosecdef
                     and p.provolatile = b.provolatile and coalesce(p.proconfig, '{}')::text = b.cfg and coalesce(p.proacl::text, '') = b.acl) then
      raise exception '% changed its owner, its rights or its attributes', b.sig;
    end if;
  end loop;
  if (select count(*) from _bkc_before) <> 1 then raise exception 'customer_booking_update was not read before the change'; end if;
  d := pg_get_functiondef('public.customer_booking_update(text,text,text,jsonb)'::regprocedure);
  if position($x$coalesce(_p->>'status','') = 'waitlist'$x$ in d) = 0
     or position($x$elsif _want = 'waitlist' and q.status = 'waiting' then$x$ in d) = 0
     or position($x$_new_status in ('cancelled','waitlist') or _move$x$ in d) = 0 then
    raise exception 'customer_booking_update does not hold the three changes';
  end if;
  if not exists (select 1 from pg_proc p where p.oid = 'public.customer_booking_change(text,text,jsonb)'::regprocedure and p.prosecdef
                   and 'search_path=public, extensions' = any(coalesce(p.proconfig, '{}'))) then
    raise exception 'customer_booking_change lost SECURITY DEFINER or its search_path';
  end if;
  if not has_function_privilege('anon', 'public.customer_booking_change(text,text,jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.customer_booking_change(text,text,jsonb)', 'execute') then
    raise exception 'customer_booking_change: its rights are not as written here';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'customer_booking_change') <> 1 then
    raise exception 'customer_booking_change has a second overload';
  end if;
end $chk$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20261230200000', 'booking_change')
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';
