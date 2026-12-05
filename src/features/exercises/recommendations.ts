import type { Equipment, Goal } from '../../domain/models';
import type { ExerciseCatalogItem } from './types';

export type TrainingFocus = 'Upper body' | 'Lower body';

const equipmentForProfile: Record<Equipment, ReadonlySet<string> | null> = {
  'Full gym': null,
  'Dumbbells at home': new Set(['none', 'dumbbells']),
  Bodyweight: new Set(['none']),
};

const focusMuscles: Record<TrainingFocus, ReadonlySet<string>> = {
  'Upper body': new Set(['chest', 'upper back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms']),
  'Lower body': new Set(['quadriceps', 'hamstrings', 'glutes', 'calves', 'hip flexors']),
};

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function matchesFocus(item: ExerciseCatalogItem, focus: TrainingFocus): boolean {
  return [...item.primaryMuscles, ...item.secondaryMuscles]
    .some((muscle) => focusMuscles[focus].has(muscle.toLocaleLowerCase()));
}

function goalMatch(item: ExerciseCatalogItem, goal: Goal, cardio: boolean): boolean {
  const preferredTypes: Record<Goal, ReadonlySet<string>> = {
    'Build muscle': new Set(['Strength']),
    'Get stronger': new Set(['Strength']),
    'Lose fat': new Set(cardio ? ['Cardio', 'Conditioning'] : ['Strength']),
    'Feel fitter': new Set(cardio ? ['Cardio', 'Conditioning'] : ['Strength']),
    'Sport performance': new Set(['Conditioning', 'Plyometric', 'Strength']),
  };
  return preferredTypes[goal].has(item.type);
}

/** Rotates catalogue browsing picks daily, filtered to saved equipment and today's split. */
export function selectDailyExercisePicks({
  items,
  equipment,
  focus,
  goal,
  cardio,
  userId,
  dayKey,
  limit = 7,
}: {
  items: ExerciseCatalogItem[];
  equipment: Equipment[];
  focus: TrainingFocus;
  goal: Goal;
  cardio: boolean;
  userId: string;
  dayKey: string;
  limit?: number;
}): ExerciseCatalogItem[] {
  const allowedEquipment = equipment.length
    ? equipment.map((value) => equipmentForProfile[value])
    : [new Set(['none'])];
  const compatible = items.filter((item) => item.requiredEquipment.every((required) =>
    allowedEquipment.some((allowed) => allowed === null || allowed?.has(required.toLocaleLowerCase())),
  ));

  const focused = compatible.filter((item) => matchesFocus(item, focus));
  const pool = focused.length >= limit
    ? focused
    : [...focused, ...compatible.filter((item) => !matchesFocus(item, focus))];
  const seed = `${userId}:${dayKey}:${focus}:${goal}`;
  const relevance = (item: ExerciseCatalogItem) => Number(matchesFocus(item, focus)) * 2 + Number(goalMatch(item, goal, cardio));

  return [...pool]
    .sort((left, right) => relevance(right) - relevance(left) || stableHash(`${seed}:${left.slug}`) - stableHash(`${seed}:${right.slug}`))
    .slice(0, limit);
}
