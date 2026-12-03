create extension if not exists pgcrypto;

create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  role text not null check (role in ('admin', 'owner')),
  created_at timestamptz not null default now()
);

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
      and role in ('admin', 'owner')
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
      and role = 'owner'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

create table public.site_settings (
  id boolean primary key default true check (id),
  mode text not null default 'live' check (mode in ('live', 'maintenance', 'countdown')),
  release_at timestamptz not null default (now() + interval '1 day'),
  house_rate_cents integer not null default 1800 check (house_rate_cents between 0 and 100000),
  carpet_rate_cents integer not null default 2000 check (carpet_rate_cents between 0 and 100000),
  travel_fee_cents integer not null default 500 check (travel_fee_cents between 0 and 100000),
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (true) on conflict (id) do nothing;

create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  service text not null check (service in ('Teppichreinigung', 'Hausreinigung')),
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254 and email ~* '^[^@]+@[^@]+[.][^@]+$'),
  phone text not null default '' check (char_length(phone) <= 50),
  street_address text not null check (char_length(street_address) between 1 and 180),
  postal_city text not null check (char_length(postal_city) between 1 and 120),
  notes text not null default '' check (char_length(notes) <= 1500),
  requested_date date not null check (requested_date >= current_date),
  requested_time time not null check (requested_time in (
    time '09:00', time '10:00', time '11:00', time '12:00', time '13:00',
    time '14:00', time '15:00', time '16:00', time '17:00'
  )),
  status text not null default 'new'
    check (status in ('new', 'confirmed', 'completed', 'declined', 'cancelled')),
  amount_cents integer not null default 0 check (amount_cents between 0 and 100000000),
  consent boolean not null check (consent),
  created_at timestamptz not null default now()
);

create index booking_requests_created_at_idx on public.booking_requests (created_at desc);
create index booking_requests_requested_at_idx on public.booking_requests (requested_date, requested_time);

create table public.calendar_slots (
  slot_date date not null,
  slot_time time not null check (slot_time in (
    time '09:00', time '10:00', time '11:00', time '12:00', time '13:00',
    time '14:00', time '15:00', time '16:00', time '17:00'
  )),
  kind text not null check (kind in ('blocked', 'confirmed')),
  primary key (slot_date, slot_time)
);

create index calendar_slots_date_idx on public.calendar_slots (slot_date);

alter table public.admin_users enable row level security;
alter table public.site_settings enable row level security;
alter table public.booking_requests enable row level security;
alter table public.calendar_slots enable row level security;

create policy "Admins can read their own role and manage users"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "Admins can remove owner access"
on public.admin_users for delete to authenticated
using ((select public.is_admin()) and role = 'owner');

create policy "Public can read website settings"
on public.site_settings for select to anon, authenticated
using (true);

create policy "Staff can read booking requests"
on public.booking_requests for select to authenticated
using ((select public.is_staff()));

create policy "Visitors can submit requests"
on public.booking_requests for insert to anon, authenticated
with check (
  status = 'new'
  and amount_cents = 0
  and consent = true
  and created_at <= now()
  and created_at > now() - interval '10 minutes'
);

create policy "Public can see occupied calendar slots"
on public.calendar_slots for select to anon, authenticated
using (true);

grant usage on schema public to anon, authenticated;
grant select on public.site_settings, public.calendar_slots to anon, authenticated;
grant insert (
  service, customer_name, email, phone, street_address, postal_city, notes,
  requested_date, requested_time, consent
) on public.booking_requests to anon, authenticated;
grant select on public.admin_users, public.booking_requests to authenticated;
grant delete on public.admin_users to authenticated;

create or replace function public.update_booking_status(p_request_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.booking_requests%rowtype;
  rows_inserted integer;
begin
  if not (select public.is_staff()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_status not in ('new', 'confirmed', 'completed', 'declined', 'cancelled') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;

  select * into request_row
  from public.booking_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;

  if p_status = 'confirmed' then
    if request_row.status = 'confirmed' then
      if not exists (
        select 1 from public.calendar_slots
        where slot_date = request_row.requested_date
          and slot_time = request_row.requested_time
          and kind = 'confirmed'
      ) then
        raise exception 'Confirmed booking slot is missing' using errcode = '23503';
      end if;
    else
      insert into public.calendar_slots (slot_date, slot_time, kind)
      values (request_row.requested_date, request_row.requested_time, 'confirmed')
      on conflict (slot_date, slot_time) do nothing;
      get diagnostics rows_inserted = row_count;
      if rows_inserted = 0 then
        raise exception 'This time is already unavailable' using errcode = '23505';
      end if;
    end if;
  elsif request_row.status = 'confirmed' and p_status in ('new', 'declined', 'cancelled') then
    delete from public.calendar_slots
    where slot_date = request_row.requested_date
      and slot_time = request_row.requested_time
      and kind = 'confirmed';
  end if;

  update public.booking_requests set status = p_status where id = request_row.id;
end;
$$;

create or replace function public.update_booking_amount(p_request_id uuid, p_amount_cents integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_amount_cents < 0 or p_amount_cents > 100000000 then
    raise exception 'Invalid amount' using errcode = '22023';
  end if;
  update public.booking_requests set amount_cents = p_amount_cents where id = p_request_id;
  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.set_calendar_block(p_date date, p_time time, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_time not in (
    time '09:00', time '10:00', time '11:00', time '12:00', time '13:00',
    time '14:00', time '15:00', time '16:00', time '17:00'
  ) then
    raise exception 'Invalid time' using errcode = '22023';
  end if;

  if p_blocked then
    insert into public.calendar_slots (slot_date, slot_time, kind)
    values (p_date, p_time, 'blocked')
    on conflict (slot_date, slot_time) do nothing;
    if not exists (
      select 1 from public.calendar_slots
      where slot_date = p_date and slot_time = p_time and kind = 'blocked'
    ) then
      raise exception 'A confirmed booking already uses this time' using errcode = '23505';
    end if;
  else
    delete from public.calendar_slots
    where slot_date = p_date and slot_time = p_time and kind = 'blocked';
  end if;
end;
$$;

create or replace function public.update_prices(
  p_house_rate_cents integer,
  p_carpet_rate_cents integer,
  p_travel_fee_cents integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_staff()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_house_rate_cents not between 0 and 100000
    or p_carpet_rate_cents not between 0 and 100000
    or p_travel_fee_cents not between 0 and 100000 then
    raise exception 'Invalid price' using errcode = '22023';
  end if;
  update public.site_settings
  set house_rate_cents = p_house_rate_cents,
      carpet_rate_cents = p_carpet_rate_cents,
      travel_fee_cents = p_travel_fee_cents,
      updated_at = now()
  where id = true;
end;
$$;

create or replace function public.update_site_mode(p_mode text, p_release_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_mode not in ('live', 'maintenance', 'countdown') or p_release_at is null then
    raise exception 'Invalid site setting' using errcode = '22023';
  end if;
  update public.site_settings
  set mode = p_mode, release_at = p_release_at, updated_at = now()
  where id = true;
end;
$$;

revoke all on function public.update_booking_status(uuid, text) from public;
revoke all on function public.update_booking_amount(uuid, integer) from public;
revoke all on function public.set_calendar_block(date, time, boolean) from public;
revoke all on function public.update_prices(integer, integer, integer) from public;
revoke all on function public.update_site_mode(text, timestamptz) from public;
grant execute on function public.update_booking_status(uuid, text) to authenticated;
grant execute on function public.update_booking_amount(uuid, integer) to authenticated;
grant execute on function public.set_calendar_block(date, time, boolean) to authenticated;
grant execute on function public.update_prices(integer, integer, integer) to authenticated;
grant execute on function public.update_site_mode(text, timestamptz) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'calendar_slots'
    ) then
      alter publication supabase_realtime add table public.calendar_slots;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'booking_requests'
    ) then
      alter publication supabase_realtime add table public.booking_requests;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'site_settings'
    ) then
      alter publication supabase_realtime add table public.site_settings;
    end if;
  end if;
end;
$$;
