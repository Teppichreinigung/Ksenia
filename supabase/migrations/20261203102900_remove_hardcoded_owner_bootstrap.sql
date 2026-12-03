drop trigger if exists assign_initial_owner_after_signup on auth.users;
drop function if exists public.assign_initial_owner();
