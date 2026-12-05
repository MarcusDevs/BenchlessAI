import { JsonRepository } from '../../data/storage/JsonRepository';
import { asyncStorageAdapter } from '../../data/storage/AsyncStorageAdapter';
import type { UserId } from '../../domain/models';
import type { Feel } from './types';

export type WorkoutSetRecord = {
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  reps: number;
  weightKg: number;
  durationSeconds?: number;
  restSeconds: number;
  restSkipped: boolean;
  note: string | null;
  previous: { reps: number; weightKg: number; durationSeconds?: number } | null;
  personalRecord: boolean;
  completedAt: string;
};

export type WorkoutSessionRecord = {
  id: string;
  userId: UserId;
  title: string;
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  pausedDurationSeconds: number;
  status: 'in-progress' | 'completed';
  pausedAt: string | null;
  pauseReason: 'user' | 'pain' | null;
  source: 'sample-preview' | 'reviewed-plan';
  rulesVersion: string | null;
  sets: WorkoutSetRecord[];
  checkIn: { feel: Feel; pain: number; exerciseId?: string; createdAt: string } | null;
  syncStatus: 'local-only' | 'pending' | 'synced' | 'failed';
};

function repository(userId: UserId) {
  return new JsonRepository<WorkoutSessionRecord[]>(asyncStorageAdapter, `benchless.workout-sessions.v1.${encodeURIComponent(userId)}`, 1);
}

/** User-scoped local-first storage. Remote sync is deliberately not claimed here. */
export const localWorkoutStore = {
  async list(userId: UserId): Promise<WorkoutSessionRecord[]> {
    return (await repository(userId).load()) ?? [];
  },
  async save(record: WorkoutSessionRecord): Promise<void> {
    const records = await this.list(record.userId);
    const next = [record, ...records.filter((entry) => entry.id !== record.id)];
    await repository(record.userId).save(next);
  },
  async clear(userId: UserId): Promise<void> {
    await repository(userId).clear();
  },
};

export function workoutRecordToHistory(record: WorkoutSessionRecord) {
  return {
    id: record.id,
    date: new Date(record.startedAt).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }),
    title: record.title,
    minutes: Math.max(1, Math.round(record.durationSeconds / 60)),
    sets: record.sets.length,
    pain: record.checkIn?.pain,
    feel: record.checkIn?.feel,
    exercises: [...new Set(record.sets.map((item) => item.exerciseName))].map((name) => ({
      name,
      detail: `${record.sets.filter((item) => item.exerciseName === name).length} sets`,
    })),
  };
}
