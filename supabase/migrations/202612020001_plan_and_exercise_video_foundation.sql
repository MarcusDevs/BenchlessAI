-- Foundation only: no professional programme or demonstration content is inserted.
-- Plan generation/review is separate from workout execution.

create or replace function public.is_benchless_content_editor()
returns boolean language sql stable set search_path = ''
as $$ select coalesce((auth.jwt() -> 'app_metadata' ->> 'benchless_role') in ('content_editor','content_reviewer'), false) $$;

create or replace function public.is_benchless_content_reviewer()
returns boolean language sql stable set search_path = ''
as $$ select coalesce((auth.jwt() -> 'app_metadata' ->> 'benchless_role') = 'content_reviewer', false) $$;

create table public.training_rule_bundles (
  rules_version text primary key,
  name text not null,
  description text,
  rules_payload jsonb not null default '{}'::jsonb check (jsonb_typeof(rules_payload) = 'object'),
  review_status text not null default 'draft' check (review_status in ('draft','pending_review','approved','rejected','withdrawn')),
  publication_status text not null default 'draft' check (publication_status in ('draft','published','retired')),
  -- Preserve reviewer/submission audit trails; resolve authored content before
  -- deleting a trusted content account.
  created_by uuid references auth.users(id) on delete restrict,
  submitted_at timestamptz,
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (publication_status <> 'published' or (review_status = 'approved' and approved_by is not null and approved_at is not null))
);

create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  content_kind text not null default 'sample' check (content_kind in ('sample','reviewed')),
  goal text not null check (goal in ('build-muscle','get-stronger','lose-fat','feel-fitter','sport-performance')),
  experience_level text not null check (experience_level in ('beginner','intermediate','advanced')),
  equipment text[] not null default '{}',
  weekly_schedule jsonb not null default '{}'::jsonb check (jsonb_typeof(weekly_schedule) = 'object'),
  rules_version text references public.training_rule_bundles(rules_version) on update cascade on delete restrict,
  review_status text not null default 'draft' check (review_status in ('draft','pending_review','approved','rejected','withdrawn')),
  publication_status text not null default 'draft' check (publication_status in ('draft','published','retired')),
  created_by uuid references auth.users(id) on delete restrict,
  submitted_at timestamptz,
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (content_kind <> 'sample' or publication_status <> 'published'),
  check (publication_status <> 'published' or (content_kind = 'reviewed' and review_status = 'approved' and approved_by is not null and approved_at is not null and rules_version is not null))
);

create table public.workout_template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  position smallint not null check (position >= 0),
  sets smallint not null check (sets between 1 and 30),
  reps_min smallint check (reps_min between 1 and 500),
  reps_max smallint check (reps_max between 1 and 500),
  duration_seconds_min integer check (duration_seconds_min between 1 and 86400),
  duration_seconds_max integer check (duration_seconds_max between 1 and 86400),
  rest_seconds integer not null default 60 check (rest_seconds between 0 and 7200),
  coach_note text,
  created_at timestamptz not null default now(),
  unique (template_id, position),
  check ((reps_min is null) = (reps_max is null)),
  check (reps_min is null or reps_min <= reps_max),
  check ((duration_seconds_min is null) = (duration_seconds_max is null)),
  check (duration_seconds_min is null or duration_seconds_min <= duration_seconds_max),
  check (reps_min is not null or duration_seconds_min is not null)
);

create table public.user_plan_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid not null references public.workout_templates(id) on delete restrict,
  assigned_by uuid not null references auth.users(id) on delete restrict,
  starts_on date not null default current_date,
  status text not null default 'active' check (status in ('active','paused','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, template_id, starts_on)
);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  assignment_id uuid references public.user_plan_assignments(id) on delete set null,
  template_id uuid references public.workout_templates(id) on delete set null,
  status text not null default 'in_progress' check (status in ('in_progress','completed','abandoned')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id,user_id),
  check (assignment_id is null or template_id is not null),
  check ((assignment_id is null) = (template_id is null)),
  check (status <> 'completed' or completed_at is not null)
);

create table public.workout_session_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  template_exercise_id uuid references public.workout_template_exercises(id) on delete set null,
  exercise_id uuid not null references public.exercises(id) on delete restrict,
  set_number smallint not null check (set_number between 1 and 30),
  reps smallint check (reps between 0 and 500),
  weight_kg numeric(7,2) check (weight_kg is null or weight_kg >= 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  rest_seconds integer check (rest_seconds is null or rest_seconds between 0 and 7200),
  rest_skipped boolean not null default false,
  note text,
  recorded_at timestamptz not null default now(),
  idempotency_key uuid not null,
  foreign key (session_id,user_id) references public.workout_sessions(id,user_id) on delete cascade,
  unique (session_id,idempotency_key),
  check (reps is not null or duration_seconds is not null)
);

create index workout_templates_publish_idx on public.workout_templates(publication_status,goal,experience_level);
create index workout_template_exercises_order_idx on public.workout_template_exercises(template_id,position);
create index user_plan_assignments_owner_idx on public.user_plan_assignments(user_id,status,starts_on desc);
create index workout_sessions_owner_idx on public.workout_sessions(user_id,started_at desc);
create index workout_session_sets_session_idx on public.workout_session_sets(session_id,set_number);

create or replace function public.guard_plan_assignment_template()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.workout_templates t
    where t.id = new.template_id
      and t.content_kind = 'reviewed'
      and t.review_status = 'approved'
      and t.publication_status = 'published'
  ) then
    raise exception 'Only a published, approved reviewed template can be assigned';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger guard_plan_assignment_template before insert or update on public.user_plan_assignments
for each row execute function public.guard_plan_assignment_template();

create or replace function public.guard_reviewed_content_publication()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.created_by is distinct from old.created_by then
    raise exception 'Submission creator is immutable';
  end if;
  if tg_op = 'UPDATE' and old.review_status = 'approved' and not public.is_benchless_content_reviewer() then
    raise exception 'Only a reviewer can change approved content';
  end if;
  if tg_op = 'UPDATE' and new.review_status is distinct from old.review_status
    and new.review_status in ('approved','rejected','withdrawn')
    and not public.is_benchless_content_reviewer() then
    raise exception 'Only a reviewer can approve, reject or withdraw content';
  end if;
  if tg_op = 'UPDATE' and old.review_status = 'approved' and new.review_status = 'approved' then
    if new.approved_by is distinct from old.approved_by or new.approved_at is distinct from old.approved_at then
      raise exception 'Approval audit fields are system-managed';
    end if;
    if tg_table_name = 'training_rule_bundles' and row(new.rules_version,new.name,new.description,new.rules_payload) is distinct from row(old.rules_version,old.name,old.description,old.rules_payload) then
      raise exception 'Approved rules are immutable; create a new version for review';
    elsif tg_table_name = 'workout_templates' and row(new.slug,new.name,new.description,new.content_kind,new.goal,new.experience_level,new.equipment,new.weekly_schedule,new.rules_version) is distinct from row(old.slug,old.name,old.description,old.content_kind,old.goal,old.experience_level,old.equipment,old.weekly_schedule,old.rules_version) then
      raise exception 'Approved templates are immutable; revoke approval and resubmit changes for review';
    end if;
  end if;
  if new.review_status = 'approved' then
    if not public.is_benchless_content_reviewer() then raise exception 'Only an authorised reviewer can approve content'; end if;
    if new.created_by is not null and new.created_by = auth.uid() then raise exception 'A reviewer cannot approve their own submission'; end if;
    if tg_table_name = 'workout_templates' and new.content_kind <> 'reviewed' then raise exception 'Sample templates cannot be approved or published'; end if;
    if tg_op = 'INSERT' then
      new.approved_by := auth.uid(); new.approved_at := now();
    elsif old.review_status is distinct from 'approved' then
      new.approved_by := auth.uid(); new.approved_at := now();
    end if;
  elsif tg_op = 'UPDATE' and old.review_status = 'approved' then
    new.approved_by := null; new.approved_at := null;
    if new.publication_status = 'published' then new.publication_status := 'draft'; end if;
  end if;
  if new.publication_status = 'published' then
    if not public.is_benchless_content_reviewer() then raise exception 'Only an authorised reviewer can publish content'; end if;
    new.published_at := coalesce(new.published_at,now());
    if tg_table_name = 'workout_templates' then
      if new.content_kind <> 'reviewed' or new.rules_version is null then raise exception 'Only reviewed templates with a rules version can be published'; end if;
      perform 1 from public.training_rule_bundles r where r.rules_version = new.rules_version and r.publication_status = 'published' and r.review_status = 'approved' for share;
      if not found then raise exception 'The referenced rules version is not published'; end if;
      if not exists (select 1 from public.workout_template_exercises e where e.template_id = new.id) then raise exception 'A template needs at least one exercise before publication'; end if;
    end if;
  else
    new.published_at := null;
  end if;
  if tg_table_name = 'training_rule_bundles' and tg_op = 'UPDATE'
    and new.rules_version is distinct from old.rules_version
    and exists (select 1 from public.workout_templates t where t.rules_version = old.rules_version and t.publication_status = 'published') then
    raise exception 'Retire dependent published templates before changing this rules version';
  end if;
  if tg_table_name = 'training_rule_bundles' and tg_op = 'UPDATE'
    and old.publication_status = 'published' and new.publication_status <> 'published'
    and exists (select 1 from public.workout_templates t where t.rules_version = old.rules_version and t.publication_status = 'published') then
    raise exception 'Retire dependent published templates before unpublishing this rules version';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger guard_training_rule_publication before insert or update on public.training_rule_bundles for each row execute function public.guard_reviewed_content_publication();
create trigger guard_workout_template_publication before insert or update on public.workout_templates for each row execute function public.guard_reviewed_content_publication();

alter table public.training_rule_bundles enable row level security;
alter table public.workout_templates enable row level security;
alter table public.workout_template_exercises enable row level security;
alter table public.user_plan_assignments enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_session_sets enable row level security;

revoke all on public.training_rule_bundles,public.workout_templates,public.workout_template_exercises,public.user_plan_assignments,public.workout_sessions,public.workout_session_sets from public,anon;

create policy "authenticated read published rules" on public.training_rule_bundles for select to authenticated using (publication_status = 'published');
create policy "content team read rules" on public.training_rule_bundles for select to authenticated using (public.is_benchless_content_editor());
create policy "content team create rules" on public.training_rule_bundles for insert to authenticated with check (public.is_benchless_content_editor() and created_by = auth.uid() and publication_status = 'draft' and review_status in ('draft','pending_review'));
create policy "content team update rules" on public.training_rule_bundles for update to authenticated using (public.is_benchless_content_editor()) with check (public.is_benchless_content_editor());

create policy "authenticated read published templates" on public.workout_templates for select to authenticated using (publication_status = 'published');
create policy "content team read templates" on public.workout_templates for select to authenticated using (public.is_benchless_content_editor());
create policy "content team create templates" on public.workout_templates for insert to authenticated with check (public.is_benchless_content_editor() and created_by = auth.uid() and publication_status = 'draft' and review_status in ('draft','pending_review'));
create policy "content team update templates" on public.workout_templates for update to authenticated using (public.is_benchless_content_editor()) with check (public.is_benchless_content_editor());

create policy "read exercises in published templates" on public.workout_template_exercises for select to authenticated using (exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'published'));
create policy "content team read template exercises" on public.workout_template_exercises for select to authenticated using (public.is_benchless_content_editor());
create policy "content team add template exercises" on public.workout_template_exercises for insert to authenticated with check (public.is_benchless_content_editor() and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved') and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));
create policy "content team edit template exercises" on public.workout_template_exercises for update to authenticated using (public.is_benchless_content_editor() and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved')) with check (public.is_benchless_content_editor() and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved') and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));
create policy "content team delete template exercises" on public.workout_template_exercises for delete to authenticated using (public.is_benchless_content_editor() and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved'));

create policy "users read own plan assignments" on public.user_plan_assignments for select to authenticated using ((select auth.uid()) = user_id);
-- Assignments are created by a trusted server operation only. Authenticated
-- users can read their own rows but cannot directly create or alter assignments.

create policy "users read own workout sessions" on public.workout_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "users create own workout sessions" on public.workout_sessions for insert to authenticated with check ((select auth.uid()) = user_id and (template_id is null or exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'published' and t.review_status = 'approved' and t.content_kind = 'reviewed')) and (assignment_id is null or exists (select 1 from public.user_plan_assignments a where a.id = assignment_id and a.user_id = (select auth.uid()) and a.template_id = template_id)));
create policy "users update own workout sessions" on public.workout_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and (template_id is null or exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'published' and t.review_status = 'approved' and t.content_kind = 'reviewed')) and (assignment_id is null or exists (select 1 from public.user_plan_assignments a where a.id = assignment_id and a.user_id = (select auth.uid()) and a.template_id = template_id)));
create policy "users delete own workout sessions" on public.workout_sessions for delete to authenticated using ((select auth.uid()) = user_id);
create policy "users read own workout sets" on public.workout_session_sets for select to authenticated using ((select auth.uid()) = user_id);
create policy "users create own workout sets" on public.workout_session_sets for insert to authenticated with check ((select auth.uid()) = user_id and exists (select 1 from public.workout_sessions s where s.id = public.workout_session_sets.session_id and s.user_id = (select auth.uid())) and exists (select 1 from public.exercises e where e.id = public.workout_session_sets.exercise_id and e.publication_status = 'published') and (template_exercise_id is null or exists (select 1 from public.workout_template_exercises te join public.workout_sessions s on s.id = public.workout_session_sets.session_id where te.id = public.workout_session_sets.template_exercise_id and te.exercise_id = public.workout_session_sets.exercise_id and te.template_id = s.template_id and s.user_id = (select auth.uid()))));
create policy "users update own workout sets" on public.workout_session_sets for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and exists (select 1 from public.workout_sessions s where s.id = public.workout_session_sets.session_id and s.user_id = (select auth.uid())) and exists (select 1 from public.exercises e where e.id = public.workout_session_sets.exercise_id and e.publication_status = 'published') and (template_exercise_id is null or exists (select 1 from public.workout_template_exercises te join public.workout_sessions s on s.id = public.workout_session_sets.session_id where te.id = public.workout_session_sets.template_exercise_id and te.exercise_id = public.workout_session_sets.exercise_id and te.template_id = s.template_id and s.user_id = (select auth.uid()))));
create policy "users delete own workout sets" on public.workout_session_sets for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.user_plan_assignments from public, anon, authenticated;
grant select on public.user_plan_assignments to authenticated;
grant insert,update,delete,select on public.workout_sessions,public.workout_session_sets to authenticated;
grant select,insert,update,delete on public.training_rule_bundles,public.workout_templates,public.workout_template_exercises to authenticated;

create table public.exercise_demonstrations (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  title text not null,
  video_object_path text not null unique,
  thumbnail_object_path text not null,
  duration_seconds integer not null check (duration_seconds between 1 and 3600),
  media_source text not null check (media_source in ('benchless_original','licensed','permitted_third_party')),
  rights_holder text not null,
  owner_user_id uuid references auth.users(id) on delete restrict,
  license_name text not null,
  license_url text,
  permission_reference text not null,
  allowed_use text[] not null default '{mobile_app}' check (cardinality(allowed_use) > 0 and allowed_use <@ array['mobile_app','marketing','internal_review']::text[]),
  review_status text not null default 'draft' check (review_status in ('draft','pending_review','approved','rejected','withdrawn')),
  is_primary boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index one_approved_primary_demo_per_exercise on public.exercise_demonstrations(exercise_id) where is_primary and review_status = 'approved';
create index exercise_demonstrations_approved_idx on public.exercise_demonstrations(exercise_id,is_primary desc,created_at desc) where review_status = 'approved';

create or replace function public.guard_exercise_demonstration_review()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.review_status = 'approved' and not public.is_benchless_content_reviewer() then
    raise exception 'Only a reviewer can change approved demonstrations';
  end if;
  if tg_op = 'UPDATE' and new.review_status is distinct from old.review_status
    and new.review_status in ('approved','rejected','withdrawn')
    and not public.is_benchless_content_reviewer() then
    raise exception 'Only a reviewer can approve, reject or withdraw demonstrations';
  end if;
  if tg_op = 'UPDATE' and new.created_by is distinct from old.created_by then
    raise exception 'Demonstration submitter is immutable';
  end if;
  if tg_op = 'INSERT' and new.owner_user_id is distinct from auth.uid() then
    raise exception 'Demonstration owner must be the authenticated submitter';
  end if;
  if (storage.foldername(new.video_object_path))[1] is distinct from new.exercise_id::text
    or (storage.foldername(new.thumbnail_object_path))[1] is distinct from new.exercise_id::text then
    raise exception 'Media objects must be stored under the linked exercise id';
  end if;
  if tg_op = 'UPDATE' and old.review_status = 'approved' and new.review_status = 'approved'
    and row(new.exercise_id,new.title,new.video_object_path,new.thumbnail_object_path,new.duration_seconds,new.media_source,new.rights_holder,new.owner_user_id,new.license_name,new.license_url,new.permission_reference,new.allowed_use,new.is_primary)
    is distinct from row(old.exercise_id,old.title,old.video_object_path,old.thumbnail_object_path,old.duration_seconds,old.media_source,old.rights_holder,old.owner_user_id,old.license_name,old.license_url,old.permission_reference,old.allowed_use,old.is_primary) then
    raise exception 'Approved media metadata is immutable; revoke approval and resubmit changes for review';
  end if;
  if tg_op = 'UPDATE' and old.review_status = 'approved' and new.review_status = 'approved'
    and (new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at) then
    raise exception 'Review audit fields are system-managed';
  end if;
  if new.review_status = 'approved' then
    if not public.is_benchless_content_reviewer() then raise exception 'Only an authorised reviewer can approve demonstrations'; end if;
    if nullif(btrim(new.rights_holder),'') is null or nullif(btrim(new.license_name),'') is null or nullif(btrim(new.permission_reference),'') is null or new.video_object_path = '' or new.thumbnail_object_path = '' then
      raise exception 'Approval requires ownership, licence, permission and media object metadata';
    end if;
    if new.created_by = auth.uid() then raise exception 'A reviewer cannot approve their own demonstration submission'; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'exercise-demo-videos' and o.name = new.video_object_path)
      or not exists (select 1 from storage.objects o where o.bucket_id = 'exercise-demo-thumbnails' and o.name = new.thumbnail_object_path) then
      raise exception 'Both demonstration files must exist in their private Storage buckets before approval';
    end if;
    new.reviewed_by := auth.uid(); new.reviewed_at := now();
  elsif tg_op = 'UPDATE' and old.review_status = 'approved' then
    new.reviewed_by := null; new.reviewed_at := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger guard_exercise_demo_review before insert or update on public.exercise_demonstrations for each row execute function public.guard_exercise_demonstration_review();

-- The older catalogue media table predates the review workflow and allows a
-- generic video URI. Keep it available for published catalogue images only;
-- all playable video must use the reviewed demonstration records below.
drop policy if exists "authenticated read published exercise media" on public.exercise_media;
create policy "authenticated read published exercise images" on public.exercise_media for select to authenticated
using (kind = 'image' and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));

-- Exposes only a three-state availability signal; media paths and rights metadata
-- remain subject to exercise_demonstrations RLS.
create view public.exercise_demo_availability with (security_barrier = true, security_invoker = true) as
select e.id as exercise_id,
  case
    when exists (select 1 from public.exercise_demonstrations d where d.exercise_id = e.id and d.review_status = 'approved' and d.allowed_use @> array['mobile_app']::text[]) then 'approved'
    when exists (select 1 from public.exercise_demonstrations d where d.exercise_id = e.id and d.review_status = 'pending_review') then 'pending_review'
    else 'none'
  end as availability
from public.exercises e
where e.publication_status = 'published';
grant select on public.exercise_demo_availability to authenticated;

alter table public.exercise_demonstrations enable row level security;
create policy "users read approved demonstrations" on public.exercise_demonstrations for select to authenticated using (review_status = 'approved' and allowed_use @> array['mobile_app']::text[]);
create policy "content team read demonstrations" on public.exercise_demonstrations for select to authenticated using (public.is_benchless_content_editor());
create policy "content team submit demonstrations" on public.exercise_demonstrations for insert to authenticated with check (public.is_benchless_content_editor() and created_by = auth.uid() and review_status in ('draft','pending_review') and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));
create policy "content team update demonstrations" on public.exercise_demonstrations for update to authenticated using (public.is_benchless_content_editor()) with check (public.is_benchless_content_editor());
grant select,insert,update on public.exercise_demonstrations to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('exercise-demo-videos','exercise-demo-videos',false,104857600,array['video/mp4','video/quicktime']),
 ('exercise-demo-thumbnails','exercise-demo-thumbnails',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false,file_size_limit = excluded.file_size_limit,allowed_mime_types = excluded.allowed_mime_types;

create policy "content team upload exercise demo files" on storage.objects for insert to authenticated
with check (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor() and exists (select 1 from public.exercises e where e.id::text = (storage.foldername(name))[1] and e.publication_status = 'published'));
create policy "content team read all exercise demo files" on storage.objects for select to authenticated
using (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor());
create policy "users read approved exercise demo files" on storage.objects for select to authenticated
using (
 (bucket_id = 'exercise-demo-videos' and exists (select 1 from public.exercise_demonstrations d where d.video_object_path = name and d.review_status = 'approved' and d.allowed_use @> array['mobile_app']::text[]))
 or (bucket_id = 'exercise-demo-thumbnails' and exists (select 1 from public.exercise_demonstrations d where d.thumbnail_object_path = name and d.review_status = 'approved' and d.allowed_use @> array['mobile_app']::text[]))
);
create policy "content team update unapproved exercise demo files" on storage.objects for update to authenticated using (
 bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor()
 and not exists (select 1 from public.exercise_demonstrations d where d.review_status = 'approved' and ((bucket_id = 'exercise-demo-videos' and d.video_object_path = name) or (bucket_id = 'exercise-demo-thumbnails' and d.thumbnail_object_path = name)))
) with check (
 bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor()
 and not exists (select 1 from public.exercise_demonstrations d where d.review_status = 'approved' and ((bucket_id = 'exercise-demo-videos' and d.video_object_path = name) or (bucket_id = 'exercise-demo-thumbnails' and d.thumbnail_object_path = name)))
);
create policy "content team delete unapproved exercise demo files" on storage.objects for delete to authenticated using (
 bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor()
 and not exists (select 1 from public.exercise_demonstrations d where d.review_status = 'approved' and ((bucket_id = 'exercise-demo-videos' and d.video_object_path = name) or (bucket_id = 'exercise-demo-thumbnails' and d.thumbnail_object_path = name)))
);

grant execute on function public.is_benchless_content_editor() to authenticated;
grant execute on function public.is_benchless_content_reviewer() to authenticated;
comment on table public.workout_templates is 'No content is seeded. Sample content cannot be published; reviewed content requires a published rules version and reviewer approval.';
comment on table public.user_plan_assignments is 'Explicit assignment records. There is no automatic plan assignment.';
comment on table public.workout_sessions is 'Workout execution is stored separately from plan generation.';
comment on table public.exercise_demonstrations is 'Only approved exercise demonstrations are available to ordinary authenticated app users.';
