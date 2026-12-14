-- People can change their own report titles (owner, 2026-12-13), like their own
-- name: migration 20261213000025 added profiles.report_titles but signed-in
-- people may update only the columns granted to them (full_name so far). The
-- "update own profile" policy still limits it to their own row.
grant update (report_titles) on public.profiles to authenticated;
