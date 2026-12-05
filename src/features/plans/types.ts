import type { Goal, Experience, UserId } from '../../domain/models';

export type ReviewStatus = 'draft' | 'pending_review' | 'approved' | 'rejected' | 'withdrawn';
export type PublicationStatus = 'draft' | 'published' | 'retired';

export type WorkoutTemplateExercise = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  position: number;
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  durationSecondsMin: number | null;
  durationSecondsMax: number | null;
  restSeconds: number;
  coachNote: string | null;
};

export type WorkoutTemplate = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  contentKind: 'sample' | 'reviewed';
  goal: Goal;
  experience: Experience;
  equipment: string[];
  weeklySchedule: Record<string, unknown>;
  rulesVersion: string | null;
  reviewStatus: ReviewStatus;
  publicationStatus: PublicationStatus;
  exercises: WorkoutTemplateExercise[];
};

export type AssignedPlan = {
  id: string;
  userId: UserId;
  templateId: string;
  startsOn: string;
  status: 'active' | 'paused' | 'completed' | 'archived';
};

export type TrainingRuleBundle = {
  rulesVersion: string;
  name: string;
  description: string | null;
  reviewStatus: ReviewStatus;
  publicationStatus: PublicationStatus;
};
