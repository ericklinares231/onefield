-- Two more job types: asbestos final clearance by PCM, one for Virginia and
-- one for Maryland (owner, 2026-11-28). Existing jobs are unchanged; this
-- only widens the list of allowed types.
alter table public.jobs drop constraint jobs_job_type_check;
alter table public.jobs add constraint jobs_job_type_check check (
  job_type in (
    'asbestos_monitoring',
    'asbestos_clearance_va',
    'asbestos_clearance_md',
    'mold_assessment'
  )
);
