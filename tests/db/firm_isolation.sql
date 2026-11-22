-- Firm isolation test: proves one firm can never see another firm's data.
--
-- Runs inside a transaction and rolls back at the end, so it leaves nothing
-- behind. Any failed check stops it with an error that says what went wrong.
-- Run it against the Supabase database after every change to security rules.
--
-- Cast (all invented):
--   Admin A    admin of Firm A only
--   Tech B     tech at Firm B only
--   Tech AB    a 1099 tech who works for both firms

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin.a@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'tech.b@example.test', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000ab', 'tech.ab@example.test', 'authenticated', 'authenticated');

insert into public.firms (id, name) values
  ('00000000-0000-0000-0000-00000000f00a', 'Firm A (test)'),
  ('00000000-0000-0000-0000-00000000f00b', 'Firm B (test)');

insert into public.memberships (firm_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000b1', 'tech'),
  ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000ab', 'tech'),
  ('00000000-0000-0000-0000-00000000f00b', '00000000-0000-0000-0000-0000000000ab', 'tech');

-- From here on, act as a signed-in app user, not as the database owner.
set local role authenticated;

-- 1. Admin A sees Firm A only, and only Firm A's people.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.firms) <> 1 then
    raise exception 'FAIL 1a: Admin A should see exactly 1 firm';
  end if;
  if exists (select 1 from public.firms where name = 'Firm B (test)') then
    raise exception 'FAIL 1b: Admin A can see Firm B';
  end if;
  if exists (select 1 from public.profiles where email = 'tech.b@example.test') then
    raise exception 'FAIL 1c: Admin A can see a Firm B tech';
  end if;
  if (select count(*) from public.memberships) <> 2 then
    raise exception 'FAIL 1d: Admin A should see Firm A''s 2 memberships only';
  end if;
end $$;

-- 2. Tech B sees Firm B only and cannot add themselves to Firm A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.firms) <> 1
     or exists (select 1 from public.firms where name = 'Firm A (test)') then
    raise exception 'FAIL 2a: Tech B should see Firm B only';
  end if;
  begin
    insert into public.memberships (firm_id, user_id, role)
    values ('00000000-0000-0000-0000-00000000f00a', '00000000-0000-0000-0000-0000000000b1', 'admin');
    raise exception 'FAIL 2b: Tech B added themselves to Firm A';
  exception when insufficient_privilege then
    null; -- blocked, as it should be
  end;
end $$;

-- 3. The two-firm tech sees both firms (one login, several firms).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000ab","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.firms) <> 2 then
    raise exception 'FAIL 3a: the two-firm tech should see both firms';
  end if;
  -- A tech is not an admin, so they cannot rename a firm (0 rows change).
  update public.firms set name = 'Renamed' where id = '00000000-0000-0000-0000-00000000f00a';
  if exists (select 1 from public.firms where name = 'Renamed') then
    raise exception 'FAIL 3b: a tech renamed a firm';
  end if;
end $$;

-- 4. Admin A cannot change Tech AB's role at Firm B.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
update public.memberships set role = 'admin'
where firm_id = '00000000-0000-0000-0000-00000000f00b';

-- Check as the database owner, who can see every row.
reset role;
do $$
begin
  if exists (select 1 from public.memberships
             where firm_id = '00000000-0000-0000-0000-00000000f00b' and role = 'admin') then
    raise exception 'FAIL 4: Admin A changed a Firm B membership';
  end if;
end $$;

-- 5. Someone who isn't signed in sees nothing at all.
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.firms;
    raise exception 'FAIL 5: a signed-out visitor can read firms';
  exception when insufficient_privilege then
    null; -- blocked, as it should be
  end;
end $$;

reset role;
select 'PASS: all firm isolation checks passed' as result;

rollback;
