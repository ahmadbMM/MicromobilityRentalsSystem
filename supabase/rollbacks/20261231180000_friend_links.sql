-- ============================================================================
-- Rollback of 20261231180000_friend_links.sql   (after the app that sends friend_id is gone)
-- Takes the pieces back out of the seven live functions, then drops the friends functions and tables. A place booked for a
-- friend stays the friend's own booking; who made it is forgotten with the column.
-- ============================================================================
begin;
set local lock_timeout = '5s';
do $patch$
declare p record; d text;
begin
  for p in select * from (values
    (1, 'public.customer_create_booking(text,text,jsonb)', $a$  _sid := p_entries->0->>'session_id';$a$,
        $b$  p_entries := _friend_entries(p_id, p_entries);   -- a friend's place is the friend's own (20261231180000)
  _sid := p_entries->0->>'session_id';$b$),
    (2, 'public.customer_create_booking(text,text,jsonb)', $a$    if lower(_nm) <> lower($a$, $b$    if it->>'_cust' is null and lower(_nm) <> lower($b$),
    (3, 'public.customer_create_booking(text,text,jsonb)', $a$    if _i = 0 and _house is not null$a$, $b$    if _i = 0 and it->>'_cust' is null and _house is not null$b$),
    (4, 'public.customer_create_booking(text,text,jsonb)', $a$then _ph := coalesce(cust.phone, ''); end if;$a$,
        $b$then _ph := case when it->>'_cust' is null then coalesce(cust.phone, '') else '' end; end if;$b$),
    (5, 'public.customer_create_booking(text,text,jsonb)', $a$      _em := coalesce(cust.email, '');$a$,
        $b$      _em := case when it->>'_cust' is null then coalesce(cust.email, '') else '' end;$b$),
    (6, 'public.customer_create_booking(text,text,jsonb)', $a$      customer_id, walk_in, group_id,$a$, $b$      customer_id, booked_by, walk_in, group_id,$b$),
    (7, 'public.customer_create_booking(text,text,jsonb)', $a$      _rc,
      p_id,
      false,$a$, $b$      _rc,
      coalesce(it->>'_cust', p_id),
      case when it->>'_cust' is not null then p_id end,
      false,$b$),
    (8, 'public.customer_create_booking(text,text,jsonb)', $a$  perform set_config('mm.promo_code', '', true);$a$,
        $b$  perform _friend_booked_say(p_id, _ids);
  perform set_config('mm.promo_code', '', true);$b$),
    (9, 'public.my_bookings(text,text)', $a$    r.desk_note := null;$a$, $b$    r.desk_note := null;
    r.booked_by := null;   /* another account's id (20261231180000) */$b$),
    (10, 'public.customer_booking_change(text,text,jsonb)', $a$      left join queue_entries q on q.id = z.id and q.customer_id = p_id;$a$,
        $b$      left join queue_entries q on q.id = z.id and (q.customer_id = p_id or q.booked_by = p_id);$b$),
    (11, 'public._community_booking_gate()', $a$     and coalesce(s.ride_kind, '') not in ('t100r', 'fri', 'tyouth')$a$,
        $b$     -- a friend a member brings, as they may bring a companion (20261231180000)
     and not (tg_op = 'INSERT' and new.booked_by is not null
              and (_member_active(new.booked_by) or (coalesce(s.ride_kind, '') = 'petromin' and _petromin_holder(new.booked_by))))
     and coalesce(s.ride_kind, '') not in ('t100r', 'fri', 'tyouth')$b$),
    (12, 'public._members_first_guard()', $a$  if new.customer_id is not null and _member_active(new.customer_id) then return new; end if;$a$,
        $b$  if new.customer_id is not null and _member_active(new.customer_id) then return new; end if;
  if tg_op = 'INSERT' and new.booked_by is not null and _member_active(new.booked_by) then return new; end if;   -- a friend a member brings (20261231180000)$b$),
    (13, 'public._merge_more_spec()', $a$
  ) v(ord, t, c, keys, uniq, cond)$a$, $b$,
    (66, 'friend_codes',     'customer_id', '{}'::text[],                      '{}'::text[],                      null),
    (67, 'friend_links',     'customer_id', '{friend_id}'::text[],             '{friend_id}'::text[],             'r.friend_id <> $1'),
    (68, 'friend_links',     'friend_id',   '{customer_id}'::text[],           '{customer_id}'::text[],           'r.customer_id <> $1'),
    (69, 'queue_entries',    'booked_by',   '{id}'::text[],                    null,                              'r.customer_id <> $1')
  ) v(ord, t, c, keys, uniq, cond)$b$),
    (14, 'public.customer_my_export(text,text,boolean)',
        $a$('saved_riders', 'customer_riders', 'customer_id', array['name', 'height_cm', 'bike_type', 'created_at', 'removed_at']),$a$,
        $b$('saved_riders', 'customer_riders', 'customer_id', array['name', 'height_cm', 'bike_type', 'created_at', 'removed_at']),
    ('friend_code', 'friend_codes', 'customer_id', array['code', 'made_at']),
    ('friends', 'friend_links', 'customer_id', array['created_at']),$b$)
  ) v(o, fn, a, b) order by o loop
    d := pg_get_functiondef(p.fn::regprocedure);
    if position(p.b in d) = 0 then raise notice '% (%) does not hold the change', p.fn, p.o; continue; end if;
    execute replace(d, p.b, p.a);
  end loop;
end $patch$;
drop trigger if exists customers_friends_gone on public.customers;
drop function if exists public.customer_friends(text, text), public.customer_friend_code(text, text, boolean), public.customer_friend_peek(text, text, text),
  public.customer_friend_connect(text, text, text), public.customer_friend_remove(text, text, uuid), public.customer_friend_cancel(text, text, text),
  public._friend_entries(text, jsonb), public._friend_booked_say(text, text[]), public._friends_gone(), public._friend_can_cancel(public.queue_entries),
  public._friend_say(text, text, text, text[], text), public._friend_first(text), public._friend_code_look(text, text), public._friend_code_make(text, boolean);
drop table if exists public.friend_links, public.friend_codes;
alter table public.queue_entries drop column if exists booked_by;
delete from public.push_words where key in ('frbk', 'frbkoff', 'frlink');
delete from supabase_migrations.schema_migrations where version = '20261231180000';
commit;
notify pgrst, 'reload schema';
