-- Forward-only security fixes for an already-created plan/media foundation.
-- Requires 202612020001_plan_and_exercise_video_foundation.sql to have run.
-- This migration deliberately does not recreate any tables or buckets.

-- Mobile users may read only their assignments. Assignment creation belongs to
-- a trusted server operation and must point to approved, published content.
alter table public.user_plan_assignments enable row level security;
do $$
declare p record;
begin
  for p in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'user_plan_assignments'
      and cmd in ('INSERT','UPDATE','DELETE','ALL')
  loop
    execute format('drop policy %I on public.user_plan_assignments', p.policyname);
  end loop;
end $$;
drop policy if exists "users read own plan assignments" on public.user_plan_assignments;
create policy "users read own plan assignments" on public.user_plan_assignments
for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.user_plan_assignments from public, anon, authenticated;
grant select on public.user_plan_assignments to authenticated;

create or replace function public.guard_plan_assignment_template()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.workout_templates t
    where t.id = new.template_id and t.content_kind = 'reviewed'
      and t.review_status = 'approved' and t.publication_status = 'published'
  ) then
    raise exception 'Only a published, approved reviewed template can be assigned';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists guard_plan_assignment_template on public.user_plan_assignments;
create trigger guard_plan_assignment_template before insert or update on public.user_plan_assignments
for each row execute function public.guard_plan_assignment_template();

-- Tighten child rows and execution records against unpublished catalogue data.
drop policy if exists "content team add template exercises" on public.workout_template_exercises;
create policy "content team add template exercises" on public.workout_template_exercises
for insert to authenticated with check (
  public.is_benchless_content_editor()
  and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved')
  and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published')
);
drop policy if exists "content team edit template exercises" on public.workout_template_exercises;
create policy "content team edit template exercises" on public.workout_template_exercises
for update to authenticated using (
  public.is_benchless_content_editor()
  and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved')
) with check (
  public.is_benchless_content_editor()
  and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved')
  and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published')
);
drop policy if exists "content team delete template exercises" on public.workout_template_exercises;
create policy "content team delete template exercises" on public.workout_template_exercises
for delete to authenticated using (
  public.is_benchless_content_editor()
  and exists (select 1 from public.workout_templates t where t.id = template_id and t.publication_status = 'draft' and t.review_status <> 'approved')
);

drop policy if exists "users create own workout sets" on public.workout_session_sets;
create policy "users create own workout sets" on public.workout_session_sets
for insert to authenticated with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published')
  and (template_exercise_id is null or exists (
    select 1 from public.workout_template_exercises te
    join public.workout_sessions s on s.id = session_id
    where te.id = template_exercise_id and te.exercise_id = exercise_id
      and te.template_id = s.template_id and s.user_id = (select auth.uid())
  ))
);
drop policy if exists "users update own workout sets" on public.workout_session_sets;
create policy "users update own workout sets" on public.workout_session_sets
for update to authenticated using ((select auth.uid()) = user_id) with check (
  (select auth.uid()) = user_id
  and exists (select 1 from public.workout_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published')
  and (template_exercise_id is null or exists (
    select 1 from public.workout_template_exercises te
    join public.workout_sessions s on s.id = session_id
    where te.id = template_exercise_id and te.exercise_id = exercise_id
      and te.template_id = s.template_id and s.user_id = (select auth.uid())
  ))
);

-- Generic catalogue media predates review. Do not expose legacy video URIs.
drop policy if exists "authenticated read published exercise media" on public.exercise_media;
drop policy if exists "authenticated read published exercise images" on public.exercise_media;
create policy "authenticated read published exercise images" on public.exercise_media
for select to authenticated using (
  kind = 'image' and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published')
);

-- Execute this availability view with caller privileges so base-table RLS applies.
alter view public.exercise_demo_availability set (security_invoker = true);

-- Preserve trusted reviewer and author references rather than silently erasing
-- the review audit trail on auth-user deletion.
alter table public.training_rule_bundles drop constraint if exists training_rule_bundles_created_by_fkey;
alter table public.training_rule_bundles add constraint training_rule_bundles_created_by_fkey foreign key (created_by) references auth.users(id) on delete restrict;
alter table public.training_rule_bundles drop constraint if exists training_rule_bundles_approved_by_fkey;
alter table public.training_rule_bundles add constraint training_rule_bundles_approved_by_fkey foreign key (approved_by) references auth.users(id) on delete restrict;
alter table public.workout_templates drop constraint if exists workout_templates_created_by_fkey;
alter table public.workout_templates add constraint workout_templates_created_by_fkey foreign key (created_by) references auth.users(id) on delete restrict;
alter table public.workout_templates drop constraint if exists workout_templates_approved_by_fkey;
alter table public.workout_templates add constraint workout_templates_approved_by_fkey foreign key (approved_by) references auth.users(id) on delete restrict;
alter table public.exercise_demonstrations drop constraint if exists exercise_demonstrations_owner_user_id_fkey;
alter table public.exercise_demonstrations add constraint exercise_demonstrations_owner_user_id_fkey foreign key (owner_user_id) references auth.users(id) on delete restrict;
alter table public.exercise_demonstrations drop constraint if exists exercise_demonstrations_reviewed_by_fkey;
alter table public.exercise_demonstrations add constraint exercise_demonstrations_reviewed_by_fkey foreign key (reviewed_by) references auth.users(id) on delete restrict;

-- Replace the original approval trigger functions with the reviewed guards.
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
drop trigger if exists guard_training_rule_publication on public.training_rule_bundles;
create trigger guard_training_rule_publication before insert or update on public.training_rule_bundles
for each row execute function public.guard_reviewed_content_publication();
drop trigger if exists guard_workout_template_publication on public.workout_templates;
create trigger guard_workout_template_publication before insert or update on public.workout_templates
for each row execute function public.guard_reviewed_content_publication();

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
drop trigger if exists guard_exercise_demo_review on public.exercise_demonstrations;
create trigger guard_exercise_demo_review before insert or update on public.exercise_demonstrations
for each row execute function public.guard_exercise_demonstration_review();

-- Replace media visibility and Storage policies to enforce private approved use.
update storage.buckets set public = false, file_size_limit = 104857600,
  allowed_mime_types = array['video/mp4','video/quicktime']
where id = 'exercise-demo-videos';
update storage.buckets set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp']
where id = 'exercise-demo-thumbnails';

drop policy if exists "users read approved demonstrations" on public.exercise_demonstrations;
create policy "users read approved demonstrations" on public.exercise_demonstrations for select to authenticated
using (review_status = 'approved' and allowed_use @> array['mobile_app']::text[]);
drop policy if exists "content team read demonstrations" on public.exercise_demonstrations;
create policy "content team read demonstrations" on public.exercise_demonstrations for select to authenticated
using (public.is_benchless_content_editor());
drop policy if exists "content team submit demonstrations" on public.exercise_demonstrations;
create policy "content team submit demonstrations" on public.exercise_demonstrations for insert to authenticated
with check (public.is_benchless_content_editor() and created_by = auth.uid() and review_status in ('draft','pending_review') and exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));
drop policy if exists "content team update demonstrations" on public.exercise_demonstrations;
create policy "content team update demonstrations" on public.exercise_demonstrations for update to authenticated
using (public.is_benchless_content_editor()) with check (public.is_benchless_content_editor());

drop policy if exists "content team upload exercise demo files" on storage.objects;
drop policy if exists "content team read all exercise demo files" on storage.objects;
drop policy if exists "users read approved exercise demo files" on storage.objects;
drop policy if exists "content team update unapproved exercise demo files" on storage.objects;
drop policy if exists "content team delete unapproved exercise demo files" on storage.objects;
create policy "content team upload exercise demo files" on storage.objects for insert to authenticated
with check (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor() and exists (select 1 from public.exercises e where e.id::text = (storage.foldername(name))[1] and e.publication_status = 'published'));
create policy "content team read all exercise demo files" on storage.objects for select to authenticated
using (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor());
create policy "users read approved exercise demo files" on storage.objects for select to authenticated
using (
  (bucket_id = 'exercise-demo-videos' and exists (select 1 from public.exercise_demonstrations d where d.video_object_path = name and d.review_status = 'approved' and d.allowed_use @> array['mobile_app']::text[]))
  or (bucket_id = 'exercise-demo-thumbnails' and exists (select 1 from public.exercise_demonstrations d where d.thumbnail_object_path = name and d.review_status = 'approved' and d.allowed_use @> array['mobile_app']::text[]))
);
create policy "content team update unapproved exercise demo files" on storage.objects for update to authenticated
using (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor()
  and not exists (select 1 from public.exercise_demonstrations d where d.review_status = 'approved' and ((bucket_id = 'exercise-demo-videos' and d.video_object_path = name) or (bucket_id = 'exercise-demo-thumbnails' and d.thumbnail_object_path = name))))
with check (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor()
  and not exists (select 1 from public.exercise_demonstrations d where d.review_status = 'approved' and ((bucket_id = 'exercise-demo-videos' and d.video_object_path = name) or (bucket_id = 'exercise-demo-thumbnails' and d.thumbnail_object_path = name))));
create policy "content team delete unapproved exercise demo files" on storage.objects for delete to authenticated
using (bucket_id in ('exercise-demo-videos','exercise-demo-thumbnails') and public.is_benchless_content_editor()
  and not exists (select 1 from public.exercise_demonstrations d where d.review_status = 'approved' and ((bucket_id = 'exercise-demo-videos' and d.video_object_path = name) or (bucket_id = 'exercise-demo-thumbnails' and d.thumbnail_object_path = name))));

grant select on public.user_plan_assignments to authenticated;
grant select,insert,update on public.exercise_demonstrations to authenticated;

-- Run the pgTAP suite in a local Supabase database before production.
