/** Shared frontend contracts for local storage and future API payloads. */
export type Goal = 'Build muscle' | 'Get stronger' | 'Lose fat' | 'Feel fitter' | 'Sport performance';
export type Experience = 'Beginner' | 'Intermediate' | 'Advanced';
export type InjuryStatus = 'No current injury' | 'I’m managing an injury' | 'I’m returning from injury';
export type BodyArea = 'Head' | 'Neck' | 'Shoulder' | 'Elbow' | 'Wrist' | 'Chest' | 'Abdomen' | 'Hip' | 'Lower back' | 'Knee' | 'Calf' | 'Ankle';
export type Side = 'Left' | 'Right';
export type Equipment = 'Full gym' | 'Dumbbells at home' | 'Bodyweight';

export type OnboardingProfile = {
  goal: Goal;
  experience: Experience;
  equipment: Equipment[];
  cardio: boolean;
  days: number[];
  injuryStatus: InjuryStatus;
  area: BodyArea;
  side: Side;
  areas: { area: BodyArea; side: Side }[];
  face: 'front' | 'back';
  pain: number;
  painAnswered?: boolean;
  onset: string;
  onsetAnswered?: boolean;
  cause: string;
  /** null means unanswered; true/false are explicit Yes/No responses. */
  redFlags: (boolean | null)[];
  birthYear: string;
  acknowledged: boolean;
  membership: 'Annual' | 'Monthly';
  trainingTime: string;
  workoutReminders: boolean;
  sessionCheckIns: boolean;
};

export type LoggedSet = {
  exerciseId: string;
  setNumber: number;
  reps: number;
  weightKg: number;
  durationSeconds?: number;
  completedAt: string;
};

export type SessionCheckIn = {
  feel: 'Perfect' | 'A bit much' | 'Too much' | 'Too easy';
  pain: number;
  exerciseId?: string;
  createdAt: string;
};

export type PhaseProgress = {
  phase: number;
  sessionsInPhase: number;
  settledDays: number;
  decision: 'HOLD' | 'ADVANCE' | 'STEP BACK';
  updatedAt: string;
};

export type UserId = string;
export type RecordId = string;
export type AccountIdentity = { userId: UserId; fullName: string | null };

export type ProfileRecord = {
  userId: UserId;
  onboarding: OnboardingProfile;
  completedAt: string | null;
  updatedAt: string;
};

export type PlanRecord = {
  id: RecordId;
  userId: UserId;
  generatedAt: string;
  /** Server-owned rules version; clients must not invent or reinterpret safety rules. */
  rulesVersion: string;
  payload: unknown;
};

export type WorkoutLog = {
  id: RecordId;
  userId: UserId;
  startedAt: string;
  completedAt: string | null;
  sets: LoggedSet[];
};

export type CheckInRecord = {
  id: RecordId;
  userId: UserId;
  createdAt: string;
  value: SessionCheckIn;
};

export type ProgressSnapshot = {
  userId: UserId;
  updatedAt: string;
  payload: unknown;
};

export type EntitlementStatus = 'unknown' | 'trial' | 'active' | 'expired' | 'grace-period';
export type EntitlementRecord = {
  userId: UserId;
  status: EntitlementStatus;
  productId: string | null;
  renewsAt: string | null;
};

export type NotificationPreferences = {
  workoutReminders: boolean;
  sessionCheckIns: boolean;
  trainingTime: string | null;
};

export type ExportRequest = { requestedAt: string; status: 'queued' | 'ready' | 'failed' };

export type WorkoutHistoryEntry = {
  id: string;
  date: string;
  title: string;
  minutes: number;
  sets: number;
  pain?: number;
  feel?: SessionCheckIn['feel'];
  exercises: { name: string; detail: string }[];
};

export type InjuryRecordStatus = 'active' | 'healed' | 're-injured';
export type InjurySafetyOutcome = 'clear' | 'stop';
export type InjurySafetyAnswer = { question: string; answeredYes: boolean | null };
export type InjuryCheckIn = {
  id: string;
  createdAt: string;
  pain: number;
  answers: InjurySafetyAnswer[];
  outcome: InjurySafetyOutcome;
  note: string | null;
  source: 'onboarding' | 'injury-entry' | 'pain-log' | 're-injury';
};
/** Personal injury context. Null rule progress means no reviewed rules service supplied it. */
export type InjuryRecord = {
  id: string;
  userId: UserId;
  area: BodyArea;
  side: Side;
  onsetLabel: string | null;
  onsetDate: string | null;
  status: InjuryRecordStatus;
  safetyOutcome: InjurySafetyOutcome;
  redFlagAnswers: InjurySafetyAnswer[];
  initialPain: number | null;
  checkIns: InjuryCheckIn[];
  phaseProgress: PhaseProgress | null;
  createdAt: string;
  updatedAt: string;
  syncPending?: boolean;
};
