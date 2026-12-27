-- Row policies limit which profile a user may change, not which columns.
-- Without this, any signed-in user could set their own role to 'admin'.
-- Roles are now assigned only by trusted server-side access. The sign-up
-- trigger still works because it runs with its owner's privileges.
--
-- The check is needed because the Supabase CLI skips the original profile
-- migration (its file name uses "-" where the CLI expects "_"), so databases
-- built by the CLI have no profiles table.
do $$
begin
 if to_regclass('public.profiles') is not null then
  revoke insert, update on public.profiles from anon, authenticated;
  grant insert (id, username, full_name, avatar_url, bio),
        update (username, full_name, avatar_url, bio)
   on public.profiles to authenticated;
 end if;
end $$;
