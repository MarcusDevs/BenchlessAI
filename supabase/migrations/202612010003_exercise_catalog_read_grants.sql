-- Let signed-in app users read the published catalogue under its existing RLS policies.
-- Keep the public client role and all client-side write operations out of this catalogue.
grant usage on schema public to authenticated;

revoke all privileges on table
  public.exercise_catalog_versions,
  public.exercise_categories,
  public.muscle_groups,
  public.exercise_equipment_catalog,
  public.exercise_sources,
  public.exercises,
  public.exercise_muscles,
  public.exercise_equipment,
  public.exercise_media
from anon;

revoke insert, update, delete, truncate, references, trigger on table
  public.exercise_catalog_versions,
  public.exercise_categories,
  public.muscle_groups,
  public.exercise_equipment_catalog,
  public.exercise_sources,
  public.exercises,
  public.exercise_muscles,
  public.exercise_equipment,
  public.exercise_media
from authenticated;

grant select on table
  public.exercise_catalog_versions,
  public.exercise_categories,
  public.muscle_groups,
  public.exercise_equipment_catalog,
  public.exercise_sources,
  public.exercises,
  public.exercise_muscles,
  public.exercise_equipment,
  public.exercise_media
to authenticated;
