begin;
create extension if not exists pgtap with schema extensions;
select plan(21);
insert into auth.users(id,email) values
 ('10000000-0000-0000-0000-000000000001','a@example.test'),
 ('10000000-0000-0000-0000-000000000002','b@example.test'),
 ('10000000-0000-0000-0000-000000000003','nonmember@example.test');
insert into public.trove_members(user_id) values ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
insert into public.trove_places(id,owner_id,name,location) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Private place','DC');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select is((select count(*)::int from public.trove_places),0,'Other member cannot read places');
select throws_ok($$insert into public.trove_places(owner_id,name,location) values('10000000-0000-0000-0000-000000000001','Forged','DC')$$,'42501',null,'Cannot forge owner');
select throws_ok($$select public.trove_publish_review('20000000-0000-0000-0000-000000000001','Forged',5,null,null,null)$$,'42501',null,'Cannot review another owner place');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select is((select count(*)::int from public.trove_places),1,'Owner can read');
select throws_ok($$select public.trove_publish_review('20000000-0000-0000-0000-000000000001','Invalid',6,null,null,null)$$,'23514',null,'Reject invalid rating');
select lives_ok($$select public.trove_publish_review('20000000-0000-0000-0000-000000000001','Good',5,null,null,null)$$,'Owner can publish');
select is((select status from public.trove_places limit 1),'been','Publishing marks Been');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
select is((select count(*)::int from public.trove_places),0,'Nonmember cannot read');
-- iOS v1: open accounts and imports.
select throws_ok($$insert into public.trove_members(user_id) values(auth.uid())$$,'42501',null,'Membership cannot be inserted directly');
select lives_ok($$select public.trove_join()$$,'A signed-in user can join');
select is((select count(*)::int from public.trove_members),1,'Joining adds only the caller');
select lives_ok($$select public.trove_confirm_import('30000000-0000-0000-0000-000000000001','{"name":"Toki","location":"DC","note":"First","source_url":"https://www.instagram.com/p/a/","place_provider":"apple","provider_place_id":"I-1"}')$$,'Confirm an import');
select is(public.trove_confirm_import('30000000-0000-0000-0000-000000000001','{"name":"Again","location":"DC"}'),(select id from public.trove_places),'A retry returns the same place');
select is(public.trove_confirm_import('30000000-0000-0000-0000-000000000002','{"name":"Toki","location":"DC","note":"Second","place_provider":"apple","provider_place_id":"I-1"}'),(select id from public.trove_places),'The same restaurant is not saved twice');
select is((select note from public.trove_places),'First','An existing note is kept');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select is((select count(*)::int from public.trove_imports),0,'Another account cannot read imports');
select throws_ok($$select public.trove_confirm_import('30000000-0000-0000-0000-000000000001','{"name":"Stolen","location":"DC"}')$$,'42501',null,'Another account cannot confirm an import');
select lives_ok($$select public.trove_delete_account()$$,'A user can delete their account');
reset role;
select is((select count(*)::int from auth.users where id::text like '10000000-0000-0000-0000-00000000000%'),2,'Only the caller was deleted');
set local role anon;
select throws_ok($$select public.trove_join()$$,'42501',null,'Anonymous users cannot join');
select throws_ok($$select * from public.trove_places$$,'42501',null,'Anonymous has no private data access');
select * from finish();
rollback;
