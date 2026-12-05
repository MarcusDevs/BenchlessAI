# Training plan and exercise media foundation

## Current behavior

This migration creates storage and review infrastructure only. It inserts no plan templates, rules bundles, videos, thumbnails, or user assignments. A workout template can be assigned only after a content reviewer approves it and publishes its associated rules bundle. The app does not generate or automatically assign plans. Workout execution remains separate from plan authoring.

Exercise catalogue detail pages show one demonstration only when an approved media record exists and both private Storage objects can be signed for playback. Other users see either “pending review” or “no approved demonstration.” Existing catalogue photos remain illustrative images, not video demonstrations. The sample workout flow is not attached to these templates.

The older generic catalogue-media table is restricted to published images; playable videos must use the reviewed demonstration records below. The availability view runs as its caller and respects underlying RLS. Content editors can see pending submissions; ordinary users see only approved media or no approved media.

## Apply the database migration

The original `supabase/migrations/202612020001_plan_and_exercise_video_foundation.sql` is a one-time migration. Verify its project-specific status before running it. If it has already been run, do not run it again; apply the forward-only `supabase/migrations/202612050001_plan_media_security_hardening.sql` once instead. First confirm the foundation tables, policies, and buckets exist. If an SQL Editor run failed partway, inspect the database before applying the forward migration so its prerequisites are known.

The migration creates:

- Draftable `training_rule_bundles`, `workout_templates`, and `workout_template_exercises`.
- User-owned plan assignments and execution records, including set-level idempotency keys.
- `exercise_demonstrations` linked to the existing exercise UUIDs, with source, owner, rights holder, licence, permission evidence reference, duration, thumbnail/video object paths, primary flag, and review lifecycle.
- Private `exercise-demo-videos` and `exercise-demo-thumbnails` Storage buckets.

## Content roles and review

The Supabase Auth JWT must contain a trusted server-managed `app_metadata.benchless_role` claim:

- `content_editor`: may create draft templates/rules and submit video demonstrations.
- `content_reviewer`: may approve or reject content and publish reviewed rules/templates.

Do not set these claims from user-editable `user_metadata`, expose a service-role key to Expo, or grant these roles to ordinary accounts. Grant or remove roles through a trusted administrative process, then refresh the user's session so the JWT reflects the change.

Suggested review sequence:

1. An editor creates a draft rule bundle and draft template, including template exercises that reference published catalogue entries.
2. The editor submits each item for review.
3. A qualified reviewer inspects the rules, template, dosage, and exercise matches. Approval is recorded by database triggers; approved content is immutable until approval is revoked and the item is resubmitted.
4. Publish the approved rules bundle first, then approve and publish the associated template. Sample templates cannot be published or assigned.
5. Assignments are created by a trusted server operation only. A database trigger independently rejects an assignment unless its template is approved, reviewed content, and currently published. The mobile client has read access to the signed-in user's assignments, but cannot insert, update, or delete assignment rows. No assignment endpoint is implemented yet, and there is no background auto-assignment.

This workflow is a technical approval gate. It does not itself establish that content is professionally reviewed. Assign qualified reviewers and require documented review evidence before publishing any training guidance, especially injury-related guidance.

Auth-user foreign keys on authored and approved plan/media records intentionally use `ON DELETE RESTRICT` to retain the review audit trail. Before deleting a trusted content account, an administrator must transfer or retire its content and clear dependent review/assignment references through an audited database operation.

## Demonstration upload and approval

An authenticated content editor or reviewer can open an exercise in Library and choose **Manage demonstrations**. They select an MP4/MOV and a JPG/PNG/WEBP thumbnail, enter the duration and rights metadata, optionally request primary status, and submit. The files are uploaded to private buckets using the signed-in user's Supabase session; the row remains `pending_review` and is not playable to trainees.

A reviewer must independently verify the exercise match, media quality, ownership and allowed use, then approve the record. The reviewer should enter any decision notes through an appropriately secured review tool. Approved metadata is immutable. To replace a primary video, withdraw or revoke approval for the old item first; then approve the replacement as primary. Only one approved primary video per exercise is permitted.

The app upload screen is a submission interface, not a reviewer dashboard. Approval and rejection are not currently available in the app UI; perform review with a trusted reviewer session or a future secured content-management surface. A reviewer cannot approve their own submission. Storage upload policies restrict writes to content roles and published exercise folders; ordinary users can read only media linked to approved demonstrations with mobile-app usage permission. Approved files cannot be overwritten or deleted by the app's content team policies.

## Expo playback

The implementation uses the Expo SDK 55-compatible `expo-video`, `expo-document-picker`, and `expo-file-system` packages. Playback does not autoplay. The player supports a thumbnail, play/pause, native controls, full screen, loading/error recovery, and rights-holder/licence display. Signed URLs last five minutes and are requested only after the app confirms an approved demonstration. A URL already issued can remain usable until its short expiry if approval is later revoked. Rebuild the Android/iOS development client after installing these native Expo modules.

## Still outstanding

- Apply and review the migration in a Supabase development project.
- Configure trusted content-role assignment and reviewer operations.
- Supply real videos/thumbnails and documented rights evidence.
- Have qualified reviewers inspect and approve each video before publication.
- Supply professionally reviewed workout templates and rules before any plan is assigned.
- No live Supabase migration, upload, reviewer approval, or playback has been performed as part of this code change.
