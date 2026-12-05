import { getSupabaseClient } from '../auth/supabaseClient';
import type { Goal, Experience } from '../../domain/models';
import type { AssignedPlan, WorkoutTemplate, WorkoutTemplateExercise } from './types';
import type { ServiceResult } from '../../services/contracts';

type TemplateRow = {
  id: string; slug: string; name: string; description: string | null; content_kind: 'sample' | 'reviewed';
  goal: string; experience_level: string; equipment: string[]; weekly_schedule: Record<string, unknown>;
  rules_version: string | null; review_status: WorkoutTemplate['reviewStatus']; publication_status: WorkoutTemplate['publicationStatus'];
  workout_template_exercises?: { id: string; exercise_id: string; position: number; sets: number; reps_min: number | null; reps_max: number | null; duration_seconds_min: number | null; duration_seconds_max: number | null; rest_seconds: number; coach_note: string | null; exercise: { name: string } | null }[];
};

const goals: Record<string, Goal> = { 'build-muscle': 'Build muscle', 'get-stronger': 'Get stronger', 'lose-fat': 'Lose fat', 'feel-fitter': 'Feel fitter', 'sport-performance': 'Sport performance' };
const experiences: Record<string, Experience> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
function mapTemplate(row: TemplateRow): WorkoutTemplate {
  const goal = goals[row.goal];
  const experience = experiences[row.experience_level];
  if (!goal || !experience) throw new Error(`Template ${row.slug} has an unsupported goal or experience value.`);
  const exercises: WorkoutTemplateExercise[] = (row.workout_template_exercises ?? []).map((item) => ({
    id: item.id, exerciseId: item.exercise_id, exerciseName: item.exercise?.name ?? 'Exercise unavailable', position: item.position,
    sets: item.sets, repsMin: item.reps_min, repsMax: item.reps_max,
    durationSecondsMin: item.duration_seconds_min, durationSecondsMax: item.duration_seconds_max,
    restSeconds: item.rest_seconds, coachNote: item.coach_note,
  })).sort((a, b) => a.position - b.position);
  return { id: row.id, slug: row.slug, name: row.name, description: row.description, contentKind: row.content_kind,
    goal, experience, equipment: row.equipment ?? [],
    weeklySchedule: row.weekly_schedule ?? {}, rulesVersion: row.rules_version, reviewStatus: row.review_status,
    publicationStatus: row.publication_status, exercises };
}

/** Client reads published templates and own assignments. Assignment creation is intentionally server-only. */
export const workoutTemplateService = {
  async listPublished(): Promise<ServiceResult<WorkoutTemplate[]>> {
    const client = getSupabaseClient();
    if (!client) return { ok: false, error: { code: 'unavailable', message: 'Reviewed training templates are not configured.', recoverable: true } };
    const { data, error } = await client.from('workout_templates').select('*,workout_template_exercises(id,exercise_id,position,sets,reps_min,reps_max,duration_seconds_min,duration_seconds_max,rest_seconds,coach_note,exercise:exercises(name))').eq('publication_status', 'published').eq('review_status', 'approved').eq('content_kind', 'reviewed').order('name');
    if (error) return { ok: false, error: { code: 'offline', message: 'Could not load reviewed templates. No sample plan is being substituted.', recoverable: true, debugDetails: error.message } };
    try { return { ok: true, value: ((data ?? []) as unknown as TemplateRow[]).map(mapTemplate), source: 'remote' }; }
    catch (mappingError) { return { ok: false, error: { code: 'invalid', message: 'A published template contains unsupported setup values and cannot be used.', recoverable: false, debugDetails: mappingError instanceof Error ? mappingError.message : undefined } }; }
  },
  async listMyAssignments(): Promise<ServiceResult<AssignedPlan[]>> {
    const client = getSupabaseClient();
    if (!client) return { ok: false, error: { code: 'unavailable', message: 'Plan assignments are not configured.', recoverable: true } };
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) return { ok: false, error: { code: 'unauthorized', message: 'Sign in to load your assigned plans.', recoverable: true } };
    const { data, error } = await client.from('user_plan_assignments').select('id,user_id,template_id,starts_on,status').eq('user_id', user.id).order('starts_on', { ascending: false });
    if (error) return { ok: false, error: { code: 'offline', message: 'Could not load your assigned plans.', recoverable: true, debugDetails: error.message } };
    return { ok: true, value: (data ?? []).map((item) => ({ id: item.id, userId: item.user_id, templateId: item.template_id, startsOn: item.starts_on, status: item.status })), source: 'remote' };
  },
};
