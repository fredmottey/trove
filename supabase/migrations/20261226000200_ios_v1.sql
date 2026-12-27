-- iOS v1: open accounts, shared-link imports, Apple Place IDs.
-- Contract: docs/ios-v1/PLAN.md, section C1.

-- Only text the user typed is stored, plus the provider's Place ID.
alter table public.trove_places
 add column city text check (length(city) <= 100),
 add column region text check (length(region) <= 100),
 add column place_provider text check (place_provider in ('apple')),
 add column provider_place_id text check (length(provider_place_id) between 1 and 300),
 add constraint trove_places_provider_pair check ((place_provider is null) = (provider_place_id is null));
-- One save per branch. Manual places have no provider ID and stay unrestricted.
create unique index trove_places_owner_provider on public.trove_places(owner_id,place_provider,provider_place_id)
 where provider_place_id is not null;

create table public.trove_imports (
 id uuid primary key,
 owner_id uuid not null default auth.uid() references public.trove_members(user_id) on delete cascade,
 source_url text not null default '' check (length(source_url) <= 2048 and (source_url = '' or source_url ~* '^https://')),
 shared_text text not null default '' check (length(shared_text) <= 5000),
 state text not null default 'pending' check (state in ('pending','saved','dismissed')),
 place_id uuid,
 captured_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 -- The pair makes it impossible to point at another owner's place. Deleting a
 -- place clears only place_id, so the import history survives.
 foreign key(place_id,owner_id) references public.trove_places(id,owner_id) on delete set null (place_id)
);
create index trove_imports_owner_state on public.trove_imports(owner_id,state,captured_at desc);
create index trove_imports_place on public.trove_imports(place_id,owner_id);
alter table public.trove_imports enable row level security;
create policy owner_imports on public.trove_imports for all to authenticated
 using (owner_id=(select auth.uid()) and exists(select 1 from public.trove_members where user_id=(select auth.uid())))
 with check (owner_id=(select auth.uid()) and exists(select 1 from public.trove_members where user_id=(select auth.uid())));
revoke all on public.trove_imports from anon,authenticated;
grant select,insert,delete,update(state,place_id) on public.trove_imports to authenticated;

-- SECURITY DEFINER: members cannot insert their own membership directly. The
-- function takes no user ID, so a caller can only ever act on their own account.
create function public.trove_join() returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 insert into public.trove_members(user_id) values(auth.uid()) on conflict do nothing;
end $$;

-- Cascades from auth.users remove the profile, membership, places, reviews and imports.
create function public.trove_delete_account() returns void language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
 delete from auth.users where id=auth.uid();
end $$;

-- SECURITY INVOKER: row policies still apply to every statement. The import ID is
-- the retry key: confirming twice returns the same place. A missing import row is
-- created here, which lets an add without a link use the same safe path.
create function public.trove_confirm_import(p_import_id uuid,p_place jsonb) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
 v_import public.trove_imports;
 v_place uuid;
 v_provider text := nullif(p_place->>'place_provider','');
 v_provider_id text := nullif(p_place->>'provider_place_id','');
begin
 insert into public.trove_imports(id,owner_id,source_url)
 values(p_import_id,auth.uid(),coalesce(p_place->>'source_url',''))
 on conflict(id) do nothing;
 -- The lock makes a simultaneous retry wait, then see the finished result.
 select * into v_import from public.trove_imports where id=p_import_id and owner_id=auth.uid() for update;
 if not found then raise exception 'Import not found or access denied' using errcode='42501'; end if;
 if v_import.state='saved' and v_import.place_id is not null then return v_import.place_id; end if;

 insert into public.trove_places(owner_id,name,location,cuisine,tags,note,source_url,status,city,region,place_provider,provider_place_id)
 values(auth.uid(),p_place->>'name',p_place->>'location',coalesce(p_place->>'cuisine',''),
  array(select jsonb_array_elements_text(coalesce(p_place->'tags','[]'::jsonb))),
  coalesce(p_place->>'note',''),v_import.source_url,coalesce(p_place->>'status','want'),
  nullif(p_place->>'city',''),nullif(p_place->>'region',''),v_provider,v_provider_id)
 on conflict(owner_id,place_provider,provider_place_id) where provider_place_id is not null do nothing
 returning id into v_place;
 if v_place is null then
  select id into v_place from public.trove_places
  where owner_id=auth.uid() and place_provider=v_provider and provider_place_id=v_provider_id;
 end if;
 update public.trove_imports set state='saved',place_id=v_place where id=p_import_id and owner_id=auth.uid();
 return v_place;
end $$;

revoke all on function public.trove_join(),public.trove_delete_account(),public.trove_confirm_import(uuid,jsonb) from public,anon;
grant execute on function public.trove_join(),public.trove_delete_account(),public.trove_confirm_import(uuid,jsonb) to authenticated;
