-- Spoken log entries (owner, 2026-12-31): a tech can tap Speak and talk instead of
-- typing a note. The words are checked by the tech before saving and saved exactly
-- as approved. The reviewer sees "Spoken" next to the entry. It doesn't print on the
-- daily log. Only notes can be spoken (arrival and departure lines are made by the app).
-- Notes saved before this change were typed, so false is their true value.
-- The log stays add-only: update and delete are already revoked (migration 20261122000008).

alter table public.visit_log
  add column spoken boolean not null default false;

alter table public.visit_log
  add constraint visit_log_only_notes_spoken check (not spoken or kind = 'note');
