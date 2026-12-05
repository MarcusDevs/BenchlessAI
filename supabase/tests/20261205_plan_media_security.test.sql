begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(35);

select ok(has_table_privilege('authenticated', 'public.user_plan_assignments', 'SELECT'), 'signed-in users can read assignments subject to owner RLS');
select ok(not has_table_privilege('authenticated', 'public.user_plan_assignments', 'INSERT'), 'signed-in users cannot insert assignments directly');
select ok(not has_table_privilege('authenticated', 'public.user_plan_assignments', 'UPDATE'), 'signed-in users cannot change assignments directly');
select ok(not has_table_privilege('authenticated', 'public.user_plan_assignments', 'DELETE'), 'signed-in users cannot delete assignments directly');
select ok(not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_plan_assignments' and cmd = 'INSERT'), 'no authenticated assignment insert policy exists');
select ok((select relrowsecurity from pg_class where oid = 'public.user_plan_assignments'::regclass), 'assignment row-level security is enabled');
select ok((select qual like '%auth.uid%' from pg_policies where schemaname = 'public' and tablename = 'user_plan_assignments' and policyname = 'users read own plan assignments'), 'assignment reads are owner-scoped');
select ok(exists (select 1 from pg_trigger where tgrelid = 'public.user_plan_assignments'::regclass and tgname = 'guard_plan_assignment_template' and not tgisinternal), 'assignment eligibility trigger is installed');
select ok(position('publication_status = ''published''' in pg_get_functiondef('public.guard_plan_assignment_template()'::regprocedure)) > 0 and position('review_status = ''approved''' in pg_get_functiondef('public.guard_plan_assignment_template()'::regprocedure)) > 0, 'database trigger blocks assignments to draft or unapproved templates');

select ok((select relrowsecurity from pg_class where oid = 'public.workout_templates'::regclass), 'template row-level security is enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.training_rule_bundles'::regclass), 'rule bundle row-level security is enabled');
select ok(exists (select 1 from pg_constraint where conrelid = 'public.workout_templates'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%review_status%approved%'), 'published template rows require approval at the constraint layer');
select ok(exists (select 1 from pg_constraint where conrelid = 'public.training_rule_bundles'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%review_status%approved%'), 'published rules rows require approval at the constraint layer');
select ok((select relrowsecurity from pg_class where oid = 'public.workout_template_exercises'::regclass), 'template exercise row-level security is enabled');
select ok((select with_check like '%review_status%' and with_check like '%approved%' from pg_policies where schemaname = 'public' and tablename = 'workout_template_exercises' and policyname = 'content team add template exercises'), 'approved templates cannot receive unreviewed exercise edits');
select ok(to_regprocedure('public.guard_reviewed_content_publication()') is not null, 'review and publication trigger function exists');
select ok(position('Only an authorised reviewer can publish content' in pg_get_functiondef('public.guard_reviewed_content_publication()'::regprocedure)) > 0, 'publication is guarded by reviewer role');
select ok(position('A reviewer cannot approve their own submission' in pg_get_functiondef('public.guard_reviewed_content_publication()'::regprocedure)) > 0, 'template and rules authors cannot approve their own submissions');
select ok(position('for share' in lower(pg_get_functiondef('public.guard_reviewed_content_publication()'::regprocedure))) > 0, 'template publication locks its rules version against concurrent retirement');

select ok((select relrowsecurity from pg_class where oid = 'public.workout_sessions'::regclass), 'workout sessions use row-level security');
select ok((select relrowsecurity from pg_class where oid = 'public.workout_session_sets'::regclass), 'workout sets use row-level security');
select ok((select qual like '%auth.uid%' and with_check like '%auth.uid%' from pg_policies where schemaname = 'public' and tablename = 'workout_sessions' and policyname = 'users create own workout sessions'), 'workout session creation checks owner identity');
select ok((select with_check like '%auth.uid%' and with_check like '%publication_status%published%' from pg_policies where schemaname = 'public' and tablename = 'workout_session_sets' and policyname = 'users create own workout sets'), 'workout set creation checks owner and published exercise');
select ok((select with_check like '%auth.uid%' and with_check like '%publication_status%published%' from pg_policies where schemaname = 'public' and tablename = 'workout_session_sets' and policyname = 'users update own workout sets'), 'workout set updates check owner and published exercise');

select ok((select relrowsecurity from pg_class where oid = 'public.exercise_demonstrations'::regclass), 'demonstration metadata uses row-level security');
select ok(to_regprocedure('public.guard_exercise_demonstration_review()') is not null, 'demonstration review trigger function exists');
select ok(position('A reviewer cannot approve their own demonstration submission' in pg_get_functiondef('public.guard_exercise_demonstration_review()'::regprocedure)) > 0, 'demonstration submitters cannot approve their own media');
select ok(position('Only a reviewer can approve, reject or withdraw demonstrations' in pg_get_functiondef('public.guard_exercise_demonstration_review()'::regprocedure)) > 0, 'only reviewers can approve, reject or withdraw media');
select ok(exists (select 1 from pg_index where indexrelid = 'public.one_approved_primary_demo_per_exercise'::regclass and indisunique and indpred is not null), 'one approved primary demonstration per exercise is enforced by a partial unique index');
select ok((select qual like '%approved%' and qual like '%mobile_app%' from pg_policies where schemaname = 'public' and tablename = 'exercise_demonstrations' and policyname = 'users read approved demonstrations'), 'app users can read only approved mobile-use media metadata');
select ok((select qual like '%image%' from pg_policies where schemaname = 'public' and tablename = 'exercise_media' and policyname = 'authenticated read published exercise images'), 'legacy catalogue media cannot expose unreviewed video URIs');
select ok((select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.exercise_demo_availability'::regclass), 'availability view evaluates with caller RLS and privileges');
select ok((select not public from storage.buckets where id = 'exercise-demo-videos'), 'video bucket is private');
select ok((select not public from storage.buckets where id = 'exercise-demo-thumbnails'), 'thumbnail bucket is private');
select ok((select qual like '%approved%' and qual like '%mobile_app%' from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'users read approved exercise demo files'), 'storage reads require approved mobile-use media');

select * from finish();
rollback;
