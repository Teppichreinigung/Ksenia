drop trigger if exists assign_initial_owner_after_signup on auth.users;
drop function if exists public.assign_initial_owner();

alter table public.admin_users drop constraint if exists admin_users_role_check;

update public.admin_users
set role = case role
  when 'owner' then 'admin'
  when 'manager' then 'owner'
end
where role in ('owner', 'manager');

alter table public.admin_users
  add constraint admin_users_role_check check (role in ('admin', 'owner'));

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
      and disabled = false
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
      and disabled = false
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
      and disabled = false
  );
$$;

drop policy if exists "Admins can read their own role and owner can manage users" on public.admin_users;
drop policy if exists "Admins can read their own role and manage users" on public.admin_users;
create policy "Users can read their own role and admins can read all roles"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Admins can update owner access" on public.admin_users;
create policy "Admins can update owner access"
on public.admin_users for update to authenticated
using ((select public.is_admin()) and role = 'owner')
with check ((select public.is_admin()) and role = 'owner');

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
