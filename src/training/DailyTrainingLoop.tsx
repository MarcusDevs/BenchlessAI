import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, Image, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import type { InjuryCheckIn, InjuryRecord, InjurySafetyAnswer, OnboardingProfile, UserId, WorkoutHistoryEntry } from '../domain/models';
import { benchlessColors, designTokens, type ColorScheme } from '../design/tokens';
import { AppearancePicker, type AppearancePreference } from '../design/AppearancePicker';
import { GlassSurface } from '../design/GlassSurface';
import { APP_TABS, TAB_ACCESSIBILITY_LABELS, type AppTab } from '../navigation/types';
import { AppStateView } from '../components/system/AppStateView';
import { localWorkoutStore, workoutRecordToHistory, type WorkoutSessionRecord } from '../features/workouts/localWorkoutStore';
import type { Feel } from '../features/workouts/types';
import { injuryService } from '../features/injury/injuryService';
import { createInjuryRecordId, createOnboardingInjuryRecords } from '../features/injury/intake';
import { lowerBackRedFlagQuestions, redFlagQuestions, supportedBodyAreas } from '../onboarding/content';
import { ExerciseLibraryScreen } from '../features/exercises/ExerciseLibraryScreen';
import { exerciseCatalogService } from '../features/exercises/catalogService';
import { ExerciseThumbnail } from '../features/exercises/ExerciseThumbnail';
import { selectDailyExercisePicks } from '../features/exercises/recommendations';
import type { ExerciseCatalogItem, ExerciseLibraryFilters } from '../features/exercises/types';

type LoopScreen = 'today' | 'tab' | 'overview' | 'why' | 'exercise' | 'active' | 'complete' | 'checkin' | 'result' | 'painTrend' | 'history' | 'sessionDetail' | 'records' | 'settings' | 'membership' | 'trialEnding' | 'locked' | 'privacy' | 'help' | 'injury' | 'logPain' | 'reinjured' | 'healed' | 'addInjury' | 'move' | 'loading' | 'offline' | 'error' | 'calorieTarget' | 'foodLog' | 'addFood' | 'sleep' | 'bodyMetrics' | 'coach' | 'customWorkout' | 'injuryHistory';
type Tab = AppTab;
type Exercise = {
  id: string; name: string; detail: string; muscles: string; image: number;
  sets: number; reps: number; weight: number; rest: number; status?: 'SWAPPED' | 'MODIFIED'; reason?: string;
};

const strengthImage = require('../../assets/training/strength-session.jpg');
const floorImage = require('../../assets/training/floor-session.jpg');
const gymImage = require('../../assets/training/gym-session.jpg');

const initialExercises: Exercise[] = [
  { id: 'bike', name: 'Bike, easy', detail: '5 min · warm-up', muscles: 'Warm-up', image: gymImage, sets: 1, reps: 5, weight: 0, rest: 30 },
  { id: 'press', name: 'Leg press, light', detail: '3 × 12', muscles: 'Quads · Glutes', image: strengthImage, sets: 3, reps: 12, weight: 40, rest: 60 },
  { id: 'squat', name: 'Back squat', detail: '3 × 8', muscles: 'Quads · Glutes', image: strengthImage, sets: 3, reps: 8, weight: 30, rest: 75 },
  { id: 'deadlift', name: 'Romanian deadlift', detail: '3 × 10', muscles: 'Hamstrings · Glutes', image: strengthImage, sets: 3, reps: 10, weight: 30, rest: 60 },
  { id: 'curl', name: 'Hamstring curl', detail: '3 × 12', muscles: 'Hamstrings', image: gymImage, sets: 3, reps: 12, weight: 20, rest: 60 },
  { id: 'deadbug', name: 'Dead bug', detail: '3 × 30 sec', muscles: 'Core', image: floorImage, sets: 3, reps: 30, weight: 0, rest: 45 },
];
const upperBodyExercises: Exercise[] = [
  { id: 'bike', name: 'Bike, easy', detail: '5 min · warm-up', muscles: 'Warm-up', image: gymImage, sets: 1, reps: 5, weight: 0, rest: 30 },
  { id: 'chestpress', name: 'Dumbbell chest press', detail: '3 × 10', muscles: 'Chest · Triceps', image: strengthImage, sets: 3, reps: 10, weight: 12, rest: 60 },
  { id: 'row', name: 'One-arm dumbbell row', detail: '3 × 10 each side', muscles: 'Back · Biceps', image: strengthImage, sets: 3, reps: 10, weight: 12, rest: 60 },
  { id: 'shoulderpress', name: 'Seated shoulder press', detail: '3 × 10', muscles: 'Shoulders · Triceps', image: gymImage, sets: 3, reps: 10, weight: 8, rest: 60 },
  { id: 'curl', name: 'Biceps curl', detail: '3 × 12', muscles: 'Biceps', image: gymImage, sets: 3, reps: 12, weight: 8, rest: 45 },
  { id: 'deadbug', name: 'Dead bug', detail: '3 × 30 sec', muscles: 'Core', image: floorImage, sets: 3, reps: 30, weight: 0, rest: 45 },
];

type Props = {
  darkMode: boolean;
  appearancePreference: AppearancePreference;
  onAppearanceChange: (value: AppearancePreference) => void;
  hasInjury: boolean;
  userId: UserId;
  selectedArea: string;
  fullName: string;
  onboarding: OnboardingProfile & { completedAt: string | null };
  onEditSetup: () => void;
  onSignOut: () => void;
  remindersActive: boolean;
  onToggleWorkoutReminders: () => void;
  onToggleSessionCheckIns: () => void;
};

export default function DailyTrainingLoop({ darkMode, appearancePreference, onAppearanceChange, hasInjury, userId, selectedArea, fullName, onboarding, onEditSetup, onSignOut, remindersActive, onToggleWorkoutReminders, onToggleSessionCheckIns }: Props) {
  const [reduceTransparency, setReduceTransparency] = useState(Platform.OS === 'ios');
  const [liquidGlassAvailable, setLiquidGlassAvailable] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let mounted = true;
    try { setLiquidGlassAvailable(isLiquidGlassAvailable()); } catch { setLiquidGlassAvailable(false); }
    void AccessibilityInfo.isReduceTransparencyEnabled().then((enabled) => {
      if (mounted) setReduceTransparency(enabled);
    }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', (enabled) => {
      if (mounted) setReduceTransparency(enabled);
    });
    return () => { mounted = false; subscription.remove(); };
  }, []);
  const useLiquidGlass = Platform.OS === 'ios' && liquidGlassAvailable && !reduceTransparency;
  const weekdayIndex = (new Date().getDay() + 6) % 7;
  const todaySessionNumber = onboarding.days.indexOf(weekdayIndex);
  const nextDayIndex = onboarding.days.find((day) => day > weekdayIndex) ?? onboarding.days[0] ?? 0;
  const sessionNumber = todaySessionNumber >= 0 ? todaySessionNumber : Math.max(0, onboarding.days.indexOf(nextDayIndex));
  const workoutName = sessionNumber % 2 === 0 ? 'Upper body' : 'Lower body';
  const isTodayTrainingDay = onboarding.days.includes(weekdayIndex);
  const upcomingDayIndex = onboarding.days.find((day) => day > weekdayIndex) ?? onboarding.days[0] ?? 0;
  const upcomingWorkoutDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][upcomingDayIndex];
  const upcomingSessionNumber = Math.max(0, onboarding.days.indexOf(upcomingDayIndex));
  const upcomingWorkoutName = upcomingSessionNumber % 2 === 0 ? 'Upper body' : 'Lower body';
  const movementFocus = isTodayTrainingDay ? workoutName : upcomingWorkoutName;
  const initialPlan = workoutName === 'Upper body' ? upperBodyExercises : initialExercises;
  const [screen, setScreen] = useState<LoopScreen>('today');
  const [tab, setTab] = useState<Tab>('Today');
  const [libraryFilters, setLibraryFilters] = useState<ExerciseLibraryFilters>(() => ({ query: '', category: 'All', selectedMuscles: [], selectedEquipment: [], onlyMyEquipment: false, filtersExpanded: false }));
  const [catalogPicks, setCatalogPicks] = useState<ExerciseCatalogItem[]>([]);
  const [catalogPicksLoading, setCatalogPicksLoading] = useState(true);
  const [catalogPicksError, setCatalogPicksError] = useState(false);
  const [catalogPicksWarning, setCatalogPicksWarning] = useState('');
  const [exercises, setExercises] = useState(() => initialPlan.map((item) => ({ ...item, reason: item.reason?.replace(/your left knee/gi, selectedArea.toLowerCase()) })));
  const [selectedExercise, setSelectedExercise] = useState(1);
  const [activeExercise, setActiveExercise] = useState(0);
  const [completedSets, setCompletedSets] = useState<Record<string, number>>({});
  const [setLogs, setSetLogs] = useState<Record<string, { weight: number; reps: number }[]>>({});
  const [workoutsCompleted, setWorkoutsCompleted] = useState(0);
  const [sessionHistory, setSessionHistory] = useState<WorkoutHistoryEntry[]>([]);
  const [sessionRecords, setSessionRecords] = useState<WorkoutSessionRecord[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSessionRecord | null>(null);
  const [workoutSaveError, setWorkoutSaveError] = useState('');
  const [workoutSyncMessage, setWorkoutSyncMessage] = useState('');
  const [savingSet, setSavingSet] = useState(false);
  const [finishingWorkout, setFinishingWorkout] = useState(false);
  const finishingWorkoutRef = useRef(false);
  const [setNote, setSetNote] = useState('');
  const [historyReady, setHistoryReady] = useState(false);
  const [historyLoadError, setHistoryLoadError] = useState('');
  const [personalRecords, setPersonalRecords] = useState<{ name: string; weight: number; reps: number; date: string }[]>([]);
  const [weight, setWeight] = useState(40);
  const [reps, setReps] = useState(12);
  const [restSeconds, setRestSeconds] = useState<number | null>(null);
  const [restSkipped, setRestSkipped] = useState(false);
  const [feel, setFeel] = useState<Feel>('Perfect');
  const [pain, setPain] = useState(1);
  const [painAnswered, setPainAnswered] = useState(false);
  const [selectedTooMuchExercise, setSelectedTooMuchExercise] = useState('');
  const [injuries, setInjuries] = useState<InjuryRecord[]>([]);
  const [injuriesReady, setInjuriesReady] = useState(false);
  const [injuryLoadFailed, setInjuryLoadFailed] = useState(false);
  const [injurySyncError, setInjurySyncError] = useState('');
  const [selectedInjuryId, setSelectedInjuryId] = useState<string | null>(null);
  const [savingInjury, setSavingInjury] = useState(false);
  const [injuryActionError, setInjuryActionError] = useState('');
  const [addInjuryArea, setAddInjuryArea] = useState('Knee');
  const [addInjurySide, setAddInjurySide] = useState<'Left' | 'Right'>('Left');
  const [addInjuryOnset, setAddInjuryOnset] = useState('Today');
  const [addInjuryPain, setAddInjuryPain] = useState(0);
  const [addInjuryPainAnswered, setAddInjuryPainAnswered] = useState(false);
  const [redFlagAnswers, setRedFlagAnswers] = useState<Record<string, boolean | null>>({});
  const [injuryNote, setInjuryNote] = useState('');
  const [checkInOutcome, setCheckInOutcome] = useState<'clear' | 'stop' | null>(null);
  const [hurtPaused, setHurtPaused] = useState(false);
  const [sessionStart, setSessionStart] = useState(Date.now());
  const [networkState, setNetworkState] = useState<'online' | 'offline' | 'error'>('online');
  const [progressRange, setProgressRange] = useState<'Week' | 'Month' | 'All time'>('Week');
  const [moveTarget, setMoveTarget] = useState('');
  const [moveSourceDay, setMoveSourceDay] = useState(weekdayIndex);
  const [moveSourceLabel, setMoveSourceLabel] = useState('');
  const [movedSessions, setMovedSessions] = useState<Record<number, string>>({});
  const [skippedDays, setSkippedDays] = useState<number[]>([]);
  const [settingsDraft, setSettingsDraft] = useState({ reminders: remindersActive, checkIns: onboarding.sessionCheckIns });
  const [privacyAnalytics, setPrivacyAnalytics] = useState(false);
  const [privacyCrashReports, setPrivacyCrashReports] = useState(false);
  const [expandedHelp, setExpandedHelp] = useState<string | null>(null);
  const [membershipChoice, setMembershipChoice] = useState(onboarding.membership);
  const [isTrialEnded, setIsTrialEnded] = useState(false);
  const [detailSessionIndex, setDetailSessionIndex] = useState(0);
  const [planWeekOffset, setPlanWeekOffset] = useState(0);
  const [targetCalories, setTargetCalories] = useState(2350);
  const [calorieDraft, setCalorieDraft] = useState('2350');
  const [foodSearch, setFoodSearch] = useState('');
  const [meal, setMeal] = useState('Lunch');
  const [foodEntries, setFoodEntries] = useState<{ name: string; kcal: number; meal: string }[]>([
    { name: 'Oats with milk', kcal: 310, meal: 'Breakfast' }, { name: 'Banana', kcal: 110, meal: 'Breakfast' }, { name: 'Boiled eggs, 2', kcal: 100, meal: 'Breakfast' }, { name: 'Rice and chicken', kcal: 640, meal: 'Lunch' },
  ]);
  const [sleepHours, setSleepHours] = useState(7.5);
  const [sleepQuality, setSleepQuality] = useState(4);
  const [weightEntries, setWeightEntries] = useState([76.4, 76.8, 77.1, 77.6]);
  const [weightDraft, setWeightDraft] = useState('');
  const [coachPrompt, setCoachPrompt] = useState('');
  const [coachMessages, setCoachMessages] = useState([{ from: 'coach', text: 'I can explain your plan and available exercise swaps. Your plan’s safety rules stay in control.' }]);
  const [customWorkoutName, setCustomWorkoutName] = useState('Lower body, my way');
  const [customExercises, setCustomExercises] = useState<string[]>(['Leg press, light', 'Romanian deadlift']);

  const c = darkMode ? darkColors : lightColors;
  const s = useMemo(() => styles(c), [c]);
  const currentExercise = exercises[activeExercise] ?? exercises[0];
  const previewExercise = exercises[selectedExercise] ?? exercises[1];
  const orderedInjuries = useMemo(() => injuries.filter((item) => supportedBodyAreas.includes(item.area)).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)), [injuries]);
  const supportedInjuries = orderedInjuries;
  const hasSupportedInjury = hasInjury && (onboarding.areas.length ? onboarding.areas.some((item) => supportedBodyAreas.includes(item.area)) : supportedBodyAreas.includes(onboarding.area));
  const currentInjury = supportedInjuries.find((item) => item.id === selectedInjuryId) ?? supportedInjuries.find((item) => item.status !== 'healed' || item.safetyOutcome === 'stop') ?? supportedInjuries[0] ?? null;
  const activeInjuries = supportedInjuries.filter((item) => item.status !== 'healed' || item.safetyOutcome === 'stop');
  const injuryActive = activeInjuries.length > 0 || ((!injuriesReady || injuryLoadFailed) && hasSupportedInjury);
  const safetyPaused = activeInjuries.some((item) => item.safetyOutcome === 'stop');
  const latchedSafetyAnswers = useMemo(() => {
    const byQuestion = new Map<string, InjurySafetyAnswer>();
    if (currentInjury) {
      for (const answer of currentInjury.redFlagAnswers) if (answer.answeredYes !== false) byQuestion.set(answer.question, answer);
      for (const entry of currentInjury.checkIns.filter((item) => item.outcome === 'stop')) {
        for (const answer of entry.answers) if (answer.answeredYes !== false && (answer.answeredYes === true || !byQuestion.has(answer.question))) byQuestion.set(answer.question, answer);
      }
    }
    return [...byQuestion.values()];
  }, [currentInjury]);
  const areaLabel = currentInjury ? `${currentInjury.side} ${currentInjury.area}` : injuryActive ? selectedArea : 'No current injury';
  const injuryCheckIns = useMemo(() => [...(currentInjury?.checkIns ?? [])].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)), [currentInjury]);
  const painHistory = injuryCheckIns.map((item) => item.pain);
  const trendCheckIns = useMemo(() => {
    if (progressRange === 'All time') return injuryCheckIns;
    const days = progressRange === 'Week' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return injuryCheckIns.filter((item) => Date.parse(item.createdAt) >= cutoff);
  }, [injuryCheckIns, progressRange]);
  const trendPain = trendCheckIns.map((item) => item.pain);
  const currentQuestions = currentInjury?.area === 'Lower back' ? [...redFlagQuestions, ...lowerBackRedFlagQuestions] : redFlagQuestions;
  const displayName = fullName.trim().split(/\s+/)[0];
  const moveWorkoutName = Math.max(0, onboarding.days.indexOf(moveSourceDay)) % 2 === 0 ? 'Upper body' : 'Lower body';
  const hasChanges = injuryActive && exercises.some((item) => item.status);
  const selectedDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].filter((_, index) => onboarding.days.includes(index));
  const now = new Date();
  const week = useMemo(() => {
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) => {
      const date = new Date(monday); date.setDate(monday.getDate() + i);
      return { name, number: date.getDate(), isToday: date.toDateString() === today.toDateString() };
    });
  }, []);

  useEffect(() => {
    let active = true;
    setHistoryLoadError('');
    setSessionHistory([]);
    setSessionRecords([]);
    setHistoryReady(false);
    setWorkoutsCompleted(0);
    setActiveSession(null);
    localWorkoutStore.list(userId).then((stored) => {
      if (active) {
        const completed = stored.filter((record) => record.status === 'completed');
        setSessionRecords(stored);
        setSessionHistory(completed.map(workoutRecordToHistory));
        setWorkoutsCompleted(completed.length);
        setActiveSession(stored.find((record) => record.status === 'in-progress') ?? null);
        const bests = completed.flatMap((record) => record.sets.filter((item) => item.personalRecord).map((item) => ({
          name: item.exerciseName,
          weight: item.weightKg,
          reps: item.durationSeconds ?? item.reps,
          date: new Date(item.completedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }),
        })));
        setPersonalRecords([...new Map(bests.map((item) => [item.name, item])).values()]);
        setHistoryReady(true);
      }
    }).catch(() => { if (active) { setHistoryLoadError('Could not load this account’s saved workout history. Retry before starting a workout.'); setHistoryReady(true); } });
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    let active = true;
    setCatalogPicksLoading(true);
    setCatalogPicksError(false);
    void exerciseCatalogService.list({ offset: 0, limit: 100 }).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setCatalogPicks([]);
        setCatalogPicksError(true);
        return;
      }
      setCatalogPicks(selectDailyExercisePicks({
        items: result.value.items,
        equipment: onboarding.equipment,
        focus: movementFocus,
        goal: onboarding.goal,
        cardio: onboarding.cardio,
        userId,
        dayKey: new Date().toDateString(),
        limit: 7,
      }));
      setCatalogPicksWarning(result.warning ?? '');
    }).catch(() => {
      if (active) {
        setCatalogPicks([]);
        setCatalogPicksError(true);
      }
    }).finally(() => {
      if (active) setCatalogPicksLoading(false);
    });
    return () => { active = false; };
  }, [userId, onboarding.equipment, onboarding.goal, onboarding.cardio, movementFocus]);

  useEffect(() => {
    let mounted = true;
    setInjuries([]);
    setSelectedInjuryId(null);
    setInjuriesReady(false);
    setInjuryLoadFailed(false);
    setInjurySyncError('');
    void (async () => {
      const result = await injuryService.list(userId);
      let records = result.ok ? result.value : [];
      let localError = result.ok ? result.warning ?? '' : result.error.message;
      if (!result.ok) setInjuryLoadFailed(true);
      if (hasSupportedInjury && records.length === 0 && result.ok) {
        const seed = createOnboardingInjuryRecords(userId, onboarding, onboarding.completedAt ?? new Date().toISOString());
        for (const record of seed) {
          const saved = await injuryService.save(userId, record);
          if (!saved.ok) localError = saved.error.message;
          record.syncPending = !saved.ok || saved.source !== 'remote';
        }
        records = seed;
      }
      if (!mounted) return;
      setInjuries(records);
      setInjuriesReady(true);
      setInjurySyncError(localError || (records.some((item) => item.syncPending) ? 'Some injury records are saved on this device and still need to sync.' : ''));
      if (records.length && !selectedInjuryId) setSelectedInjuryId(records.find((item) => item.status !== 'healed' || item.safetyOutcome === 'stop')?.id ?? records[0].id);
    })().catch(() => {
      if (mounted) { setInjuryLoadFailed(true); setInjuriesReady(true); setInjurySyncError('Could not load injury history. Training stays paused until your saved injury status can be checked. Retry when connected.'); }
    });
    return () => { mounted = false; };
  // Initial onboarding answers are used only to create the first private injury record.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (restSeconds === null) return;
    if (restSeconds <= 0) { setRestSeconds(null); return; }
    const timer = setTimeout(() => setRestSeconds((value) => value === null ? null : Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [restSeconds]);

  function openOverview() { setTab('Today'); setScreen('overview'); }
  function backToToday() { setScreen('today'); setTab('Today'); }
  function openExercise(index: number) { setSelectedExercise(index); setScreen('exercise'); }
  function setMainTab(next: Tab) { setTab(next); setScreen(next === 'Today' ? 'today' : 'tab'); }
  function openCatalogPicks(query = '') {
    setLibraryFilters((current) => ({ ...current, query, category: 'All' }));
    setMainTab('Library');
  }
  async function persistInjury(record: InjuryRecord) {
    const saved = await injuryService.save(userId, record);
    if (!saved.ok) {
      setInjuryActionError(saved.error.message);
      return saved;
    }
    const next = saved.value;
    const warning = saved.warning ?? (saved.source === 'remote' ? '' : 'Saved on this device only. Remote injury sync is not connected.');
    setInjuries((items) => [next, ...items.filter((item) => item.id !== next.id)]);
    setSelectedInjuryId(next.id);
    setInjurySyncError(warning);
    setInjuryActionError(warning);
    return saved;
  }
  async function retryInjurySync() {
    setSavingInjury(true);
    try {
      for (const record of injuries.filter((item) => item.syncPending)) await persistInjury(record);
      const refreshed = await injuryService.list(userId);
      if (refreshed.ok) { setInjuries(refreshed.value); setInjurySyncError(refreshed.value.some((item) => item.syncPending) ? 'Some records still need to sync.' : ''); }
      else setInjurySyncError(refreshed.error.message);
    } finally { setSavingInjury(false); }
  }
  function openPainLog() {
    setPain(currentInjury?.checkIns.at(-1)?.pain ?? currentInjury?.initialPain ?? 0);
    setPainAnswered(false);
    setRedFlagAnswers(Object.fromEntries(currentQuestions.map((question) => [question, null])));
    setInjuryNote('');
    setInjuryActionError('');
    setScreen('logPain');
  }
  function openReinjuryCheck() {
    setPain(0);
    setPainAnswered(false);
    setRedFlagAnswers(Object.fromEntries(currentQuestions.map((question) => [question, null])));
    setInjuryNote('');
    setInjuryActionError('');
    setScreen('reinjured');
  }
  function captureAnswers(questions: string[]): InjurySafetyAnswer[] | null {
    if (questions.some((question) => typeof redFlagAnswers[question] !== 'boolean')) return null;
    return questions.map((question) => ({ question, answeredYes: redFlagAnswers[question] === true }));
  }
  async function savePainEntry(source: 'pain-log' | 're-injury') {
    if (!currentInjury) return;
    if (!painAnswered) { setInjuryActionError('Choose a pain score before saving.'); return; }
    const answers = captureAnswers(currentQuestions);
    if (!answers) { setInjuryActionError('Answer Yes or No for each safety question before saving.'); return; }
    const positive = answers.some((answer) => answer.answeredYes);
    const outcome = currentInjury.safetyOutcome === 'stop' || positive ? 'stop' as const : 'clear' as const;
    const createdAt = new Date().toISOString();
    const checkIn: InjuryCheckIn = { id: createInjuryRecordId(), createdAt, pain, answers, outcome, note: injuryNote.trim() || null, source };
    setSavingInjury(true);
    setInjuryActionError('');
    try {
      const saved = await persistInjury({ ...currentInjury, status: source === 're-injury' ? 're-injured' : currentInjury.status, safetyOutcome: outcome, redFlagAnswers: answers, checkIns: [...currentInjury.checkIns, checkIn], updatedAt: createdAt });
      if (!saved.ok) return;
      setCheckInOutcome(outcome);
      setScreen('injury');
    } catch {
      setInjuryActionError('The check-in is still on this device but could not be confirmed. Retry sync before leaving this screen.');
    } finally { setSavingInjury(false); }
  }
  async function addInjuryRecord() {
    const area = addInjuryArea as InjuryRecord['area'];
    if (!supportedBodyAreas.includes(area)) { setInjuryActionError('Choose one of the supported areas: knee, lower back, shoulder or ankle.'); return; }
    const duplicate = injuries.find((item) => item.area === area && item.side === addInjurySide && item.status !== 'healed');
    if (duplicate) { setSelectedInjuryId(duplicate.id); setScreen('injury'); return; }
    if (!addInjuryPainAnswered) { setInjuryActionError('Choose a pain score before saving.'); return; }
    const questions = area === 'Lower back' ? [...redFlagQuestions, ...lowerBackRedFlagQuestions] : redFlagQuestions;
    const answers = captureAnswers(questions);
    if (!answers) { setInjuryActionError('Answer Yes or No for each safety question before saving.'); return; }
    const outcome = answers.some((answer) => answer.answeredYes) ? 'stop' as const : 'clear' as const;
    const createdAt = new Date().toISOString();
    const record: InjuryRecord = {
      id: createInjuryRecordId(), userId, area, side: addInjurySide, onsetLabel: addInjuryOnset, onsetDate: null,
      status: 'active', safetyOutcome: outcome, redFlagAnswers: answers,
      initialPain: addInjuryPain,
      checkIns: [{ id: createInjuryRecordId(), createdAt, pain: addInjuryPain, answers, outcome, note: injuryNote.trim() || null, source: 'injury-entry' }],
      phaseProgress: null, createdAt, updatedAt: createdAt,
    };
    setSavingInjury(true);
    setInjuryActionError('');
    try {
      const saved = await persistInjury(record);
      if (!saved.ok) return;
      setScreen('injury');
    } catch {
      setInjuryActionError('This injury is saved on this device but could not sync. Retry when connected.');
    } finally { setSavingInjury(false); }
  }
  function openAddInjury() {
    setAddInjuryArea('Knee'); setAddInjurySide('Left'); setAddInjuryOnset('Today'); setAddInjuryPain(0); setAddInjuryPainAnswered(false);
    setRedFlagAnswers(Object.fromEntries(redFlagQuestions.map((question) => [question, null])));
    setInjuryNote(''); setInjuryActionError(''); setScreen('addInjury');
  }
  function confirmMarkHealed() {
    if (!currentInjury || currentInjury.safetyOutcome === 'stop') return;
    Alert.alert('Mark this injury healed?', 'This updates your personal history only. It is not medical clearance. If you still have pain or concerns, choose Not yet.', [
      { text: 'Not yet', style: 'cancel' },
      { text: 'Mark as healed', onPress: () => { setSavingInjury(true); void persistInjury({ ...currentInjury, status: 'healed', updatedAt: new Date().toISOString() }).then((saved) => { if (saved.ok) setScreen('injury'); }).catch(() => setInjuryActionError('Could not save this status. Your injury record remains unchanged.')).finally(() => setSavingInjury(false)); } },
    ]);
  }
  function newWorkoutId() { return `session-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; }
  function previousSetFor(exercise: Exercise) {
    for (const record of sessionRecords) {
      const previous = [...record.sets].reverse().find((item) => item.exerciseId === exercise.id && record.status === 'completed');
      if (previous) return { reps: previous.reps, weightKg: previous.weightKg, durationSeconds: previous.durationSeconds };
    }
    return null;
  }
  async function saveWorkoutRecord(record: WorkoutSessionRecord) {
    await localWorkoutStore.save(record);
    setSessionRecords((items) => [record, ...items.filter((item) => item.id !== record.id)]);
    setWorkoutSaveError('');
    setWorkoutSyncMessage('Saved on this device. Workout sync is not connected yet.');
    return record;
  }
  async function startWorkout() {
    if (!historyReady || historyLoadError) {
      Alert.alert('Workout history unavailable', historyLoadError || 'Wait for your saved workout history to load before starting.');
      return;
    }
    if (injuryActive) {
      Alert.alert('Injury-aware plan unavailable', 'This preview does not have a reviewed plan for your injury. Review your training setup before starting a workout.');
      return;
    }
    if (activeSession?.status === 'in-progress') {
      Alert.alert('Workout in progress', 'You have a saved workout on this account.', [
        { text: 'Start over', style: 'destructive', onPress: () => { void startFreshWorkout(0); } },
        { text: 'Resume workout', onPress: resumeWorkout },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    await startFreshWorkout(0);
  }
  async function startFreshWorkout(startAt = 0) {
    const nowIso = new Date().toISOString();
    const record: WorkoutSessionRecord = { id: newWorkoutId(), userId, title: workoutName, startedAt: nowIso, updatedAt: nowIso, completedAt: null, durationSeconds: 0, pausedDurationSeconds: 0, status: 'in-progress', pausedAt: null, pauseReason: null, source: 'sample-preview', rulesVersion: null, sets: [], checkIn: null, syncStatus: 'local-only' };
    try {
      await saveWorkoutRecord(record);
      setActiveSession(record); setActiveExercise(startAt); setCompletedSets({}); setSetLogs({}); setRestSeconds(null); setHurtPaused(false); setSetNote('');
      setWeight(exercises[startAt]?.weight ?? 0); setReps(exercises[startAt]?.reps ?? 1);
      setSessionStart(Date.now()); setScreen('active');
    } catch {
      setWorkoutSaveError('Could not save the workout on this device. Nothing has started; retry when storage is available.');
    }
  }
  async function resumeWorkout() {
    if (!activeSession || activeSession.status !== 'in-progress') return;
    if (activeSession.pauseReason === 'pain') {
      Alert.alert('Workout remains paused', 'A pain response stopped this session. Reviewed adaptation rules are not connected, so the app cannot choose a replacement movement. End the session and check in, or read the safety guidance.', [
        { text: 'Safety guidance', onPress: () => setScreen('help') },
        { text: 'End and check in', onPress: () => { setScreen('active'); setHurtPaused(true); } },
        { text: 'Close', style: 'cancel' },
      ]);
      return;
    }
    const counts = activeSession.sets.reduce<Record<string, number>>((result, entry) => ({ ...result, [entry.exerciseId]: (result[entry.exerciseId] ?? 0) + 1 }), {});
    setCompletedSets(counts);
    setSetLogs(activeSession.sets.reduce<Record<string, { weight: number; reps: number }[]>>((result, entry) => ({ ...result, [entry.exerciseId]: [...(result[entry.exerciseId] ?? []), { weight: entry.weightKg, reps: entry.reps }] }), {}));
    const firstIncomplete = exercises.findIndex((item) => (counts[item.id] ?? 0) < item.sets);
    const exerciseIndex = firstIncomplete < 0 ? exercises.length - 1 : firstIncomplete;
    const resumedAt = new Date().toISOString();
    const pauseDuration = activeSession.pausedAt ? Math.max(0, Math.floor((Date.parse(resumedAt) - Date.parse(activeSession.pausedAt)) / 1000)) : 0;
    const resumed = { ...activeSession, pausedDurationSeconds: (activeSession.pausedDurationSeconds ?? 0) + pauseDuration, pausedAt: null, pauseReason: null, updatedAt: resumedAt };
    try { await saveWorkoutRecord(resumed); setActiveSession(resumed); }
    catch { setWorkoutSaveError('Could not restore the saved workout. It remains paused on this device.'); return; }
    setActiveExercise(exerciseIndex); setWeight(exercises[exerciseIndex]?.weight ?? 0); setReps(exercises[exerciseIndex]?.reps ?? 1);
    setSessionStart(Date.parse(activeSession.startedAt)); setHurtPaused(false); setScreen('active');
  }
  async function pauseWorkout(reason: 'user' | 'pain' = 'user', returnToToday = true) {
    if (!activeSession || activeSession.status !== 'in-progress') { backToToday(); return; }
    const pausedAt = new Date().toISOString();
    const updated = { ...activeSession, updatedAt: pausedAt, pausedAt, pauseReason: reason };
    try { await saveWorkoutRecord(updated); setActiveSession(updated); setRestSeconds(null); if (returnToToday) setScreen('today'); else setHurtPaused(true); }
    catch { setWorkoutSaveError('Could not save the paused workout. Keep this screen open and retry.'); }
  }
  async function finishWorkout(record = activeSession): Promise<boolean> {
    if (!record) return false;
    if (record.status === 'completed') return true;
    if (finishingWorkoutRef.current) return false;
    finishingWorkoutRef.current = true;
    setFinishingWorkout(true);
    const completedAt = new Date().toISOString();
    const endedAt = record.pausedAt ?? completedAt;
    const durationSeconds = Math.max(1, Math.floor((Date.parse(endedAt) - Date.parse(record.startedAt)) / 1000) - (record.pausedDurationSeconds ?? 0));
    const updated: WorkoutSessionRecord = { ...record, updatedAt: completedAt, completedAt, durationSeconds, status: 'completed', syncStatus: 'local-only' };
    try {
      await saveWorkoutRecord(updated);
      const alreadyCounted = sessionRecords.some((item) => item.id === updated.id && item.status === 'completed');
      if (!alreadyCounted) setWorkoutsCompleted((count) => count + 1);
      setActiveSession(updated);
      setSessionHistory((items) => [workoutRecordToHistory(updated), ...items.filter((item) => item.id !== updated.id)]);
      setScreen('complete');
      return true;
    } catch {
      setWorkoutSaveError('This workout could not be saved. It is still open; retry Finish before leaving.');
      return false;
    } finally { finishingWorkoutRef.current = false; setFinishingWorkout(false); }
  }
  async function beginExercise() {
    if (injuryActive) {
      Alert.alert('Injury-aware plan unavailable', 'This preview does not have a reviewed plan for your injury. Review your training setup before starting a workout.');
      return;
    }
    if (activeSession?.status === 'in-progress') { resumeWorkout(); return; }
    await startFreshWorkout(selectedExercise);
  }
  async function completeSet() {
    if (!activeSession || activeSession.status !== 'in-progress' || savingSet) return;
    const done = completedSets[currentExercise.id] ?? 0;
    const next = done + 1;
    const loggedWeight = isNaN(weight) ? currentExercise.weight : weight;
    const loggedReps = isNaN(reps) ? currentExercise.reps : reps;
    const durationSeconds = currentExercise.id === 'bike' ? Math.max(1, loggedReps) * 60 : undefined;
    const previous = previousSetFor(currentExercise);
    const priorBest = sessionRecords.filter((record) => record.status === 'completed').flatMap((record) => record.sets).filter((item) => item.exerciseId === currentExercise.id);
    const personalRecord = priorBest.length > 0 && (durationSeconds !== undefined
      ? durationSeconds > Math.max(...priorBest.map((item) => item.durationSeconds ?? 0))
      : loggedWeight * loggedReps > Math.max(...priorBest.map((item) => item.weightKg * item.reps)));
    const completedAt = new Date().toISOString();
    const setRecord = { exerciseId: currentExercise.id, exerciseName: currentExercise.name, setNumber: done + 1, reps: loggedReps, weightKg: loggedWeight, ...(durationSeconds !== undefined ? { durationSeconds } : {}), restSeconds: currentExercise.rest, restSkipped, note: setNote.trim() || null, previous, personalRecord, completedAt };
    const updated = { ...activeSession, updatedAt: completedAt, sets: [...activeSession.sets, setRecord] };
    setSavingSet(true);
    try { await saveWorkoutRecord(updated); setActiveSession(updated); }
    catch { setWorkoutSaveError('Set not recorded. Your progress is unchanged; try saving this set again.'); setSavingSet(false); return; }
    setSavingSet(false);
    setCompletedSets((prior) => ({ ...prior, [currentExercise.id]: next }));
    setSetLogs((previous) => ({ ...previous, [currentExercise.id]: [...(previous[currentExercise.id] ?? []), { weight: loggedWeight, reps: loggedReps }] }));
    setSetNote('');
    if (personalRecord) setPersonalRecords((items) => {
      const existing = items.find((item) => item.name === currentExercise.name);
      if (existing && (durationSeconds !== undefined ? existing.reps >= durationSeconds : existing.weight * existing.reps >= loggedWeight * loggedReps)) return items;
      return [{ name: currentExercise.name, weight: loggedWeight, reps: loggedReps, date: new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'short' }) }, ...items.filter((item) => item.name !== currentExercise.name)];
    });
    if (currentExercise.id === 'bike' || next < currentExercise.sets) {
      setRestSkipped(false); setRestSeconds(currentExercise.rest);
      if (currentExercise.id === 'bike') setActiveExercise(1);
    } else if (activeExercise >= exercises.length - 1) {
      await finishWorkout(updated);
    } else {
      setActiveExercise((index) => index + 1);
      const upcoming = exercises[activeExercise + 1];
      setWeight(upcoming.weight); setReps(upcoming.reps); setRestSeconds(null);
    }
  }
  async function saveCheckIn() {
    if (feel === 'Too much' && !selectedTooMuchExercise) {
      Alert.alert('Choose an exercise', 'Select the exercise that felt like too much so it can be included with your check-in.');
      return;
    }
    if (!activeSession) { Alert.alert('Workout not found', 'Your saved workout could not be found for this account. The check-in was not saved.'); return; }
    const checkedInAt = new Date().toISOString();
    const updated = { ...activeSession, updatedAt: checkedInAt, checkIn: { feel, pain, ...(feel === 'Too much' ? { exerciseId: selectedTooMuchExercise } : {}), createdAt: checkedInAt } };
    try {
      await saveWorkoutRecord(updated);
      setActiveSession(updated);
      setSessionHistory((items) => [workoutRecordToHistory(updated), ...items.filter((item) => item.id !== updated.id)]);
    } catch { setWorkoutSaveError('Your check-in could not be saved on this device. Retry before leaving.'); return; }
    setCheckInOutcome('clear');
    setScreen('result');
  }

  function Header({ title, right, onBack }: { title: string; right?: string; onBack?: () => void }) {
    return <View style={s.header}><Pressable onPress={onBack ?? backToToday} accessibilityRole="button" accessibilityLabel="Go back" style={s.iconButton}><Text style={s.iconButtonText}>‹</Text></Pressable><Text style={s.headerTitle}>{title}</Text><View style={s.headerRight}>{right ? <Text style={s.headerMeta}>{right}</Text> : null}</View></View>;
  }
  function Button({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
    return <Pressable onPress={onPress} disabled={disabled} style={[s.button, secondary && s.secondaryButton, disabled && s.disabled]}><Text style={[s.buttonText, secondary && s.secondaryButtonText]}>{label}</Text></Pressable>;
  }
  function Tag({ children, accent = false }: { children: string; accent?: boolean }) { return <View style={[s.tag, accent && s.tagAccent]}><Text style={[s.tagText, accent && s.tagAccentText]}>{children}</Text></View>; }
  function ExerciseRow({ item, index, onPress }: { item: Exercise; index: number; onPress: () => void }) {
    const completed = completedSets[item.id] ?? 0;
    return <Pressable onPress={onPress} style={s.exerciseRow}>
      <Image source={item.image} style={s.exerciseThumb} resizeMode="cover" />
      <View style={s.exerciseCopy}><Text style={s.exerciseName}>{item.name}</Text><Text style={s.metaText}>{item.detail}</Text></View>
      {injuryActive && item.status ? <Tag accent={item.status === 'SWAPPED'}>{item.status}</Tag> : completed ? <Text style={s.completedCheck}>✓</Text> : <Text style={s.chevron}>›</Text>}
    </Pressable>;
  }
  function BottomTabs() {
    const names: readonly Tab[] = APP_TABS;
    const icons = ['⌂', '▦', '✳', '▥', '○'];
    return <GlassSurface darkMode={darkMode} liquidGlassEnabled={useLiquidGlass} reduceTransparency={reduceTransparency} style={s.tabs}>
      <View accessibilityRole="tablist" style={s.tabsContent}>{names.map((name, i) => <Pressable key={name} onPress={() => setMainTab(name)} accessibilityRole="tab" accessibilityLabel={TAB_ACCESSIBILITY_LABELS[name]} accessibilityState={{ selected: tab === name }} style={s.tabItem}><Text accessible={false} style={[s.tabIcon, tab === name && s.tabActive]}>{icons[i]}</Text><Text accessible={false} style={[s.tabLabel, tab === name && s.tabActive]}>{name}</Text></Pressable>)}</View>
    </GlassSurface>;
  }
  function TodayContent() {
    const appearanceAction = darkMode ? 'Switch to light appearance' : 'Switch to dark appearance';
    return <>
      <View style={s.todayDateRow}>
        <Text style={s.dateText}>{now.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={appearanceAction}
          accessibilityHint="Changes the app appearance. Choose System, Light, or Dark in Settings."
          onPress={() => onAppearanceChange(darkMode ? 'light' : 'dark')}
          style={s.appearanceButton}
        >
          <Text accessible={false} style={s.appearanceButtonText}>{darkMode ? '☼' : '☾'}</Text>
        </Pressable>
      </View>
      <Text style={s.pageTitle}>{displayName ? `Hello, ${displayName}` : 'Today'}</Text>
      <Text style={s.subTitle}>Here’s your training for today.</Text>
      <View style={s.heroCard}>
        <Image source={strengthImage} style={s.heroImage} resizeMode="cover"/><View style={s.heroShade}/>
        {injuryActive ? <View style={s.heroContent}>
          <Tag accent>INJURY SETUP</Tag><Text style={s.heroTitle}>Workout preview unavailable</Text>
          <Text style={s.heroMeta}>Your {areaLabel.toLowerCase()} is saved, but this preview has no reviewed injury-aware plan.</Text>
          <View style={s.heroActionRow}><Pressable accessibilityRole="button" onPress={onEditSetup} style={s.heroButton}><Text style={s.heroButtonText}>Review training setup</Text></Pressable></View>
        </View> : <View style={s.heroContent}><Tag accent>SAMPLE SESSION</Tag><Text style={s.heroTitle}>{workoutName}</Text>
          <Text style={s.heroMeta}>Example exercises based on your selected training days</Text>
          <View style={s.heroActionRow}><Pressable accessibilityRole="button" onPress={openOverview} style={s.heroButton}><Text style={s.heroButtonText}>Explore example session</Text></Pressable></View>
        </View>}
      </View>
      {historyLoadError ? <View accessibilityRole="alert" style={s.warningCard}><Text style={s.warningTitle}>Workout history could not be loaded</Text><Text style={s.optionBody}>{historyLoadError}</Text><Button label="Try again" secondary onPress={() => { setHistoryLoadError(''); setHistoryReady(false); void localWorkoutStore.list(userId).then((records) => { setSessionRecords(records); const completed = records.filter((record) => record.status === 'completed'); setSessionHistory(completed.map(workoutRecordToHistory)); setWorkoutsCompleted(completed.length); setActiveSession(records.find((record) => record.status === 'in-progress') ?? null); setHistoryReady(true); }).catch(() => { setHistoryLoadError('Could not load this account’s saved workout history.'); setHistoryReady(true); }); }}/></View> : null}
      {activeSession?.status === 'in-progress' ? <View style={[s.phaseCard, activeSession.pauseReason === 'pain' && s.warningCard]}><Text style={s.exerciseName}>{activeSession.pauseReason === 'pain' ? 'Workout paused after pain' : activeSession.pausedAt ? 'Workout paused' : 'Workout in progress'}</Text><Text style={s.metaText}>{activeSession.sets.length} sets saved on this device. Sync is not connected.</Text><Button label={activeSession.pauseReason === 'pain' ? 'Review pause options' : 'Resume saved workout'} onPress={resumeWorkout}/></View> : null}
      {workoutSaveError ? <View accessibilityRole="alert" style={s.warningCard}><Text style={s.warningTitle}>Workout save needs attention</Text><Text style={s.optionBody}>{workoutSaveError}</Text></View> : null}
      <View style={s.weekSummary}>
        <View style={s.weekSummaryHeading}><Text style={s.sectionEyebrow}>THIS WEEK</Text><Text style={s.metaText}>{onboarding.days.length} training {onboarding.days.length === 1 ? 'day' : 'days'}</Text></View>
        <View style={s.weekRow}>{week.map((day, index) => { const trainingDay = onboarding.days.includes(index); return <View key={day.name} style={[s.weekDay, day.isToday && s.weekDayActive]}><Text style={[s.weekDayName, day.isToday && s.limeText]}>{day.name}</Text><Text style={[s.weekDayNumber, day.isToday && s.primaryText]}>{day.number}</Text><View style={[s.dayDot, trainingDay && s.dayDotActive]} /></View>; })}</View>
      </View>
      <View style={s.spotlightSection}>
        <View style={s.spotlightHeading}>
          <View style={s.spotlightHeadingCopy}>
            <Text style={s.sectionEyebrow}>{injuryActive ? 'EXPLORE EXERCISES' : 'MOVEMENT PICKS'}</Text>
            <Text style={s.metaText}>{injuryActive ? 'Browse the library · not checked for your injury' : `Rotates daily · goal and equipment · ${isTodayTrainingDay ? `today: ${movementFocus.toLowerCase()}` : `${upcomingWorkoutDay}: ${movementFocus.toLowerCase()}`}`}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="See all exercises in the library" onPress={() => openCatalogPicks()} style={s.spotlightBrowse}><Text style={s.limeText}>See all</Text></Pressable>
        </View>
        {catalogPicksWarning ? <Text style={s.spotlightNote}>{catalogPicksWarning}</Text> : null}
        {catalogPicksLoading ? <Text style={s.metaText}>Loading exercises from your library…</Text> : catalogPicksError ? <View style={s.pickEmpty}><Text style={s.metaText}>Exercises aren’t available right now.</Text><Pressable accessibilityRole="button" onPress={() => openCatalogPicks()} style={s.spotlightBrowse}><Text style={s.limeText}>Open library</Text></Pressable></View> : catalogPicks.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.movementRow}>
          {catalogPicks.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.name}. ${item.primaryMuscles.join(', ') || item.category}. Exercise library item.`} accessibilityHint="Opens this exercise in the library. It is not an injury safety clearance." onPress={() => openCatalogPicks(item.name)} style={s.movementCard}>
            <ExerciseThumbnail item={item} size={72} darkMode={darkMode}/>
            <Text numberOfLines={2} style={s.movementTitle}>{item.name}</Text>
            <Text numberOfLines={1} style={s.movementMeta}>{item.primaryMuscles.slice(0, 2).join(' · ') || item.category}</Text>
          </Pressable>)}
        </ScrollView> : <View style={s.pickEmpty}><Text style={s.metaText}>No exercises match your saved equipment and today’s focus.</Text><Pressable accessibilityRole="button" onPress={() => openCatalogPicks()} style={s.spotlightBrowse}><Text style={s.limeText}>Browse library</Text></Pressable></View>}
        <Text style={s.spotlightNote}>{injuryActive ? `Browse only. These aren’t checked against your ${areaLabel.toLowerCase()} and aren’t part of your workout plan.` : 'Browsing ideas only. These aren’t added to your workout plan; exercise photos are illustrative.'}</Text>
      </View>
      <View style={s.upNext}><Text style={s.sectionEyebrow}>YOUR TRAINING PREFERENCES</Text><Text style={s.exerciseName}>{selectedDays.join(' · ') || 'No training days selected'}</Text><Text style={s.metaText}>{onboarding.goal} · {onboarding.experience} · {onboarding.equipment.join(', ') || 'No equipment selected'}</Text></View>
    </>;
  }
  function PageRow({ title, detail, onPress, trailing = '›' }: { title: string; detail?: string; onPress: () => void; trailing?: string }) {
    return <Pressable onPress={onPress} accessibilityRole="button" style={s.simpleRow}><View style={{ flex: 1, gap: 3 }}><Text style={s.exerciseName}>{title}</Text>{detail ? <Text style={s.metaText}>{detail}</Text> : null}</View><Text style={s.chevron}>{trailing}</Text></Pressable>;
  }
  function MeRow({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
    return <Pressable onPress={onPress} accessibilityRole="button" style={s.meRow}><View style={s.meRowCopy}><Text style={s.meRowTitle}>{title}</Text><Text style={s.meRowDetail}>{detail}</Text></View><Text style={s.meRowChevron}>›</Text></Pressable>;
  }
  function Chip({ title, selected, onPress }: { title: string; selected: boolean; onPress: () => void }) {
    return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} style={[s.filterChip, selected && s.filterChipSelected]}><Text style={[s.filterChipText, selected && s.filterChipTextSelected]}>{title}</Text></Pressable>;
  }
  function ToggleRow({ title, detail, value, onPress }: { title: string; detail?: string; value: boolean; onPress: () => void }) {
    return <Pressable onPress={onPress} accessibilityRole="switch" accessibilityState={{ checked: value }} style={s.simpleRow}><View style={{ flex: 1, gap: 3 }}><Text style={s.exerciseName}>{title}</Text>{detail ? <Text style={s.metaText}>{detail}</Text> : null}</View><View style={[s.switchTrack, value && s.switchTrackOn]}><View style={[s.switchThumb, value && s.switchThumbOn]}/></View></Pressable>;
  }
  function ScreenHeader({ title, right, onBack }: { title: string; right?: string; onBack?: () => void }) {
    return <><Header title={title} right={right} onBack={onBack ?? (() => setScreen('tab'))}/></>;
  }
  function SectionLabel({ children }: { children: string }) { return <Text style={s.sectionHeading}>{children}</Text>; }
  function EmptyState({ icon, title, detail, action, onPress }: { icon: string; title: string; detail: string; action: string; onPress: () => void }) {
    return <View style={s.emptyState}><View style={s.emptyIcon}><Text style={s.emptyIconText}>{icon}</Text></View><Text style={s.emptyTitle}>{title}</Text><Text style={s.emptyBody}>{detail}</Text><Button label={action} onPress={onPress}/></View>;
  }
  function PainChart({ values, s: style }: { values: number[]; s: ReturnType<typeof styles> }) {
    const visible = values.slice(-8);
    return <View style={style.chartBars} accessibilityLabel={`Pain scores ${visible.join(', ')}`} accessibilityRole="image">{visible.map((value, index) => <View key={`${index}-${value}`} style={style.chartColumn}><View style={[style.chartBar, { height: 16 + value * 15 }]}/><Text style={style.chartValue}>{value}</Text></View>)}</View>;
  }
  function getRecords() { return personalRecords; }
  function retryPlanLoad() {
    setNetworkState('online');
    setScreen('loading');
    setTimeout(() => setScreen((current) => current === 'loading' ? 'today' : current), 650);
  }
  function TabContent() {
    if (tab === 'Plan') {
      const weekdayNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
      const monday = new Date(); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + planWeekOffset * 7);
      const weekDays = weekdayNames.map((name, i) => { const date = new Date(monday); date.setDate(monday.getDate() + i); return { name, date, index: (i + planWeekOffset * onboarding.days.length + 20 * onboarding.days.length) % Math.max(1, onboarding.days.length) }; });
      const sessions = weekDays.map((day, i) => ({ ...day, workout: onboarding.days.includes(i) ? (onboarding.days.indexOf(i) % 2 === 0 ? 'Upper body' : 'Lower body') : 'Rest day', sessionDay: i }));
      return <><View style={s.pageTopRow}><Text style={s.pageTitle}>Plan</Text><Text style={s.metaText}>Weekly plan</Text></View><View style={s.weekNav}><Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => setPlanWeekOffset((x) => Math.max(-3, x - 1))} style={s.iconButton}><Text style={s.iconButtonText}>‹</Text></Pressable><Text style={s.exerciseName}>{monday.toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} – {new Date(monday.getTime() + 6 * 86400000).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={() => setPlanWeekOffset((x) => Math.min(3, x + 1))} style={s.iconButton}><Text style={s.iconButtonText}>›</Text></Pressable></View>{injuryActive && <PageRow title={`Injury noted: ${areaLabel}`} detail={safetyPaused ? 'Plan paused · safety concern needs review' : 'Workout paused · reviewed rules unavailable'} onPress={() => setScreen('injury')} trailing="Injury"/>}{sessions.map(({ name, date, workout, sessionDay }) => { const movedTo = movedSessions[sessionDay]; const isToday = date.toDateString() === new Date().toDateString(); const skipped = skippedDays.includes(sessionDay); return <Pressable key={name + sessionDay} onPress={() => workout === 'Rest day' ? undefined : (setMoveSourceDay(sessionDay), setMoveSourceLabel(`${name} ${date.getDate()}`), setMoveTarget(''), setScreen('move'))} style={[s.planDayRow, isToday && s.planDayToday, skipped && s.rowMuted]}><View style={s.planDate}><Text style={s.metaText}>{name}</Text><Text style={s.planDateNumber}>{date.getDate()}</Text></View><View style={{ flex: 1, gap: 3 }}><Text style={s.exerciseName}>{skipped ? 'Session skipped' : movedTo ? `${workout} · moved` : workout}</Text><Text style={s.metaText}>{workout === 'Rest day' ? 'Recovery' : skipped ? 'You can continue with your next planned session.' : `${workout === 'Upper body' ? 45 : 40} min`}</Text></View>{workout !== 'Rest day' && <Text style={s.chevron}>{isToday ? 'TODAY' : '›'}</Text>}</Pressable>; })}<PageRow title="Review today’s sample workout" detail="Example session · not a reviewed personalized plan" onPress={() => setScreen('overview')}/><View style={s.planNote}><Text style={s.planNoteTitle}>Recovery is part of the plan.</Text><Text style={s.metaText}>Move or skip a session when life changes. Your rest days stay visible.</Text></View></>;
    }
    if (tab === 'Progress') {
      const sessionsThisWeek = Math.min(workoutsCompleted, onboarding.days.length);
      const currentPain = painHistory.at(-1);
      const muscleVolume = sessionRecords.filter((record) => record.status === 'completed').reduce<Record<string, number>>((totals, record) => { for (const set of record.sets) { const exercise = exercises.find((item) => item.id === set.exerciseId); if (exercise) for (const muscle of exercise.muscles.split(' · ')) totals[muscle] = (totals[muscle] ?? 0) + 1; } return totals; }, {});
      if (!workoutsCompleted && !painHistory.length) return <><Text style={s.pageTitle}>Progress</Text><View style={s.rangePills}>{(['Week','Month','All time'] as const).map((range) => <Chip key={range} title={range} selected={progressRange === range} onPress={() => setProgressRange(range)}/>)}</View><EmptyState icon="▥" title="No sessions yet." detail="Finish your first workout and your progress will show up here." action="Go to Today" onPress={backToToday}/></>;
      return <><Text style={s.pageTitle}>Progress</Text><View style={s.rangePills}>{(['Week','Month','All time'] as const).map((range) => <Chip key={range} title={range} selected={progressRange === range} onPress={() => setProgressRange(range)}/>)}</View><Pressable onPress={() => setScreen('history')} style={s.metricWide}><View style={s.rowBetween}><Text style={s.sectionHeading}>CONSISTENCY</Text><Text style={s.limeText}>{sessionsThisWeek} of {onboarding.days.length} done</Text></View><View style={s.consistencyDots}>{['M','T','W','T','F','S','S'].map((day, index) => <View key={day + index} style={s.consistencyDay}><View style={[s.consistencyCircle, index < sessionsThisWeek && s.consistencyDone]}><Text style={s.consistencyMark}>{index < sessionsThisWeek ? '✓' : ''}</Text></View><Text style={s.metaText}>{day}</Text></View>)}</View></Pressable>{injuryActive && <Pressable onPress={() => setScreen('painTrend')} style={s.metricWide}><View style={s.rowBetween}><Text style={s.sectionHeading}>{areaLabel.toUpperCase()} · PAIN</Text><Text style={s.limeText}>{painHistory.length ? `${painHistory[0]} → ${currentPain}` : 'No check-ins yet'}</Text></View>{painHistory.length ? <PainChart values={painHistory} s={s}/> : <Text style={s.metaText}>Your pain trend appears after you save a check-in.</Text>}<View style={s.rowBetween}><Text style={s.metaText}>Based on saved check-ins</Text><Text style={s.limeText}>See trend ›</Text></View></Pressable>}<View style={s.metricWide}><View style={s.rowBetween}><Text style={s.sectionHeading}>VOLUME BY MUSCLE</Text><Text style={s.metaText}>Logged sets</Text></View>{Object.keys(muscleVolume).length ? Object.entries(muscleVolume).map(([muscle, count]) => <View key={muscle} style={s.phaseLineRow}><Text style={s.metaText}>{muscle}</Text><Text style={s.exerciseName}>{count} sets</Text></View>) : <Text style={s.metaText}>Logged muscle volume will appear after your first workout.</Text>}</View><View style={s.metricGrid}><Metric label="SESSIONS" value={String(workoutsCompleted)}/><Metric label="PERSONAL RECORDS" value={String(getRecords().length)}/></View><PageRow title="Personal records" detail="Your best logged sets" onPress={() => setScreen('records')}/><PageRow title="Session history" detail="Review completed workouts" onPress={() => setScreen('history')}/></>;
    }
    const initials = fullName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
    return <><Text style={s.pageTitle}>Me</Text><View style={s.meIdentity}><View style={s.meAvatar}><Text style={s.meInitials}>{initials || '•'}</Text></View><View style={s.meIdentityCopy}><Text style={s.meName}>{fullName.trim() || 'Your account'}</Text><Text style={s.metaText}>Benchless account</Text></View><Text style={s.meCheck}>✓</Text></View><View style={s.mePlanCard}><Text style={s.sectionHeading}>YOUR TRAINING</Text><Text style={s.mePlanTitle}>{onboarding.goal}</Text><Text style={s.metaText}>{onboarding.experience} · {onboarding.days.length} days a week</Text><View style={s.mePlanDivider}/><Text style={s.metaText}>{onboarding.equipment.join(' · ') || 'Bodyweight'}</Text></View><MeRow title="Training settings" detail="Goal, level, equipment and schedule" onPress={() => setScreen('settings')}/><MeRow title="Injury history" detail={activeInjuries.length ? `${activeInjuries.length} active · ${areaLabel}` : orderedInjuries.length ? 'No active injury · history saved' : 'No injury history'} onPress={() => setScreen('injuryHistory')}/><SectionLabel>YOUR APP</SectionLabel><MeRow title="Reminders & check-ins" detail={`${remindersActive ? 'Reminders on' : 'Reminders off'} · ${onboarding.trainingTime}`} onPress={() => setScreen('settings')}/><MeRow title="Body metrics" detail="Weight and measurements" onPress={() => setScreen('bodyMetrics')}/><MeRow title="Food & calories" detail={`${targetCalories.toLocaleString()} kcal target`} onPress={() => setScreen('foodLog')}/><MeRow title="Sleep" detail="Log rest and recovery" onPress={() => setScreen('sleep')}/><MeRow title="Ask your coach" detail="Get an explanation for your plan" onPress={() => setScreen('coach')}/><SectionLabel>SUPPORT</SectionLabel><MeRow title="Membership" detail="Membership status and options" onPress={() => setScreen('membership')}/><MeRow title="Privacy & data" detail="Manage your information" onPress={() => setScreen('privacy')}/><MeRow title="Help & safety" detail="Training guidance and support" onPress={() => setScreen('help')}/><Button label="Edit training setup" secondary onPress={onEditSetup}/><Button label="Sign out" secondary onPress={onSignOut}/></>;
  }
  function DetailScreen() {
    if (screen === 'settings') return <><ScreenHeader title="Settings"/><Text style={s.pageTitle}>Training settings</Text><SectionLabel>APPEARANCE</SectionLabel><AppearancePicker value={appearancePreference} scheme={darkMode ? 'dark' : 'light'} onChange={onAppearanceChange}/><SectionLabel>TRAINING</SectionLabel><PageRow title="Goal" detail={onboarding.goal} onPress={onEditSetup}/><PageRow title="Level" detail={onboarding.experience} onPress={onEditSetup}/><PageRow title="Equipment" detail={onboarding.equipment.join(' + ')} onPress={onEditSetup}/><PageRow title="Training days" detail={selectedDays.join(' · ')} onPress={onEditSetup}/><SectionLabel>APP</SectionLabel><ToggleRow title="Workout reminders" detail={`${remindersActive ? 'On' : 'Off'} · ${onboarding.trainingTime}`} value={settingsDraft.reminders} onPress={() => { setSettingsDraft((x) => ({ ...x, reminders: !x.reminders })); onToggleWorkoutReminders(); }}/><ToggleRow title="Session check-ins" value={settingsDraft.checkIns} onPress={() => { setSettingsDraft((x) => ({ ...x, checkIns: !x.checkIns })); onToggleSessionCheckIns(); }}/><Button label="Edit onboarding answers" secondary onPress={onEditSetup}/></>;
    if (screen === 'calorieTarget') return <><ScreenHeader title="Daily calories"/><Text style={s.pageTitle}>Set your daily calorie target</Text><Text style={s.subTitle}>A starting estimate. You can change it any time.</Text><View style={s.phaseCard}><Text style={s.metaText}>DAILY TARGET</Text><View style={s.rowBetween}><Pressable accessibilityLabel="Decrease calorie target" onPress={() => setCalorieDraft(String(Math.max(1200, Number(calorieDraft || targetCalories) - 50)))} style={s.iconButton}><Text style={s.iconButtonText}>−</Text></Pressable><TextInput value={calorieDraft} onChangeText={(v) => setCalorieDraft(v.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" accessibilityLabel="Calories per day" style={[s.pageTitle, { textAlign: 'center', flex: 1 }]}/><Pressable accessibilityLabel="Increase calorie target" onPress={() => setCalorieDraft(String(Math.min(6000, Number(calorieDraft || targetCalories) + 50)))} style={s.iconButton}><Text style={s.iconButtonText}>+</Text></Pressable></View><Text style={s.metaText}>Estimated target · adjust with a qualified professional if you have specific nutrition needs.</Text></View><View style={s.spacerFill}/><Button label="Save calorie target" onPress={() => { const value = Number(calorieDraft); if (value >= 1200 && value <= 6000) { setTargetCalories(value); setScreen('foodLog'); } else Alert.alert('Check your target', 'Choose a daily target from 1,200 to 6,000 calories.'); }}/></>;
    if (screen === 'foodLog') { const total = foodEntries.reduce((sum, item) => sum + item.kcal, 0); return <><ScreenHeader title="Food"/><Text style={s.pageTitle}>Today’s food</Text><Pressable onPress={() => setScreen('calorieTarget')} style={s.metricWide}><View style={s.rowBetween}><Text style={s.metricLarge}>{total.toLocaleString()}</Text><Text style={s.metaText}>of {targetCalories.toLocaleString()} kcal</Text></View><View style={s.progressTrack}><View style={[s.progressFill, { width: `${Math.min(100, total / targetCalories * 100)}%` }]}/></View><Text style={s.metaText}>Food entries are stored on this device preview.</Text></Pressable>{['Breakfast','Lunch','Dinner','Snack'].map((name) => { const items = foodEntries.filter((item) => item.meal === name); return <View key={name} style={s.phaseCard}><View style={s.rowBetween}><Text style={s.exerciseName}>{name}</Text><Text style={s.metaText}>{items.reduce((sum, item) => sum + item.kcal, 0)} kcal</Text></View>{items.map((item) => <View key={item.name} style={s.phaseLineRow}><Text style={s.metaText}>{item.name}</Text><Text style={s.metaText}>{item.kcal}</Text></View>)}<Pressable onPress={() => { setMeal(name); setScreen('addFood'); }} style={s.inlineAction}><Text style={s.limeText}>+ Add food</Text></Pressable></View>; })}<Button label="Add food" onPress={() => setScreen('addFood')}/></>; }
    if (screen === 'addFood') { const foods = [{ name: 'Rice, cooked', kcal: 205 }, { name: 'Jollof rice', kcal: 380 }, { name: 'Fried rice', kcal: 420 }, { name: 'Brown rice, cooked', kcal: 216 }].filter((item) => item.name.toLowerCase().includes(foodSearch.toLowerCase())); return <><ScreenHeader title="Add food"/><TextInput value={foodSearch} onChangeText={setFoodSearch} placeholder="Search foods" placeholderTextColor={c.dim} accessibilityLabel="Search foods" style={s.searchField}/><Text style={s.subTitle}>Adding to {meal}</Text>{foods.map((item) => <Pressable key={item.name} onPress={() => { setFoodEntries((items) => [...items, { ...item, meal }]); setScreen('foodLog'); }} style={s.simpleRow}><View style={{ flex: 1 }}><Text style={s.exerciseName}>{item.name}</Text><Text style={s.metaText}>1 serving · {item.kcal} kcal</Text></View><Text style={s.limeText}>Add +</Text></Pressable>)}<View style={s.phaseCard}><Text style={s.exerciseName}>Can’t find it?</Text><Text style={s.metaText}>Custom food entry will be available with the nutrition catalogue.</Text></View></>; }
    if (screen === 'sleep') return <><ScreenHeader title="Sleep"/><Text style={s.pageTitle}>How did you sleep?</Text><Text style={s.subTitle}>Sleep can help you recover between sessions.</Text><View style={s.phaseCard}><Text style={s.sectionHeading}>LAST NIGHT</Text><View style={s.rowBetween}><Pressable accessibilityLabel="Reduce sleep duration" onPress={() => setSleepHours((h) => Math.max(0, +(h - 0.5).toFixed(1)))} style={s.iconButton}><Text style={s.iconButtonText}>−</Text></Pressable><Text style={s.metricLarge}>{Math.floor(sleepHours)} h {sleepHours % 1 ? '30' : '00'} min</Text><Pressable accessibilityLabel="Increase sleep duration" onPress={() => setSleepHours((h) => Math.min(16, +(h + 0.5).toFixed(1)))} style={s.iconButton}><Text style={s.iconButtonText}>+</Text></Pressable></View></View><SectionLabel>HOW DID IT FEEL?</SectionLabel><View style={s.chipRow}>{[1,2,3,4,5].map((n) => <Chip key={n} title={String(n)} selected={sleepQuality === n} onPress={() => setSleepQuality(n)}/>)}</View><Text style={s.metaText}>1 · Poor   5 · Rested</Text><View style={s.metricWide}><Text style={s.sectionHeading}>THIS WEEK</Text><Text style={s.exerciseName}>Average {sleepHours.toFixed(1)} hours · latest rating {sleepQuality} of 5</Text></View><Button label="Save sleep" onPress={() => Alert.alert('Sleep saved', 'Your sleep entry is saved for this app preview.')}/></>;
    if (screen === 'bodyMetrics') return <><ScreenHeader title="Body metrics"/><Text style={s.pageTitle}>Body metrics</Text><Text style={s.subTitle}>Track changes over time if they’re useful to you.</Text><View style={s.metricWide}><View style={s.rowBetween}><Text style={s.metricLarge}>{weightEntries.at(-1)} kg</Text><Text style={s.limeText}>{(weightEntries.at(-1)! - weightEntries[0]).toFixed(1)} kg since first entry</Text></View><Text style={s.metaText}>Recent entries: {weightEntries.slice(-4).join(' · ')} kg</Text></View><TextInput value={weightDraft} onChangeText={(v) => setWeightDraft(v.replace(/[^0-9.]/g, '').slice(0, 6))} keyboardType="decimal-pad" placeholder="Weight in kg" placeholderTextColor={c.dim} accessibilityLabel="Weight in kilograms" style={s.searchField}/><SectionLabel>MEASUREMENTS</SectionLabel>{[['Waist','84 cm'],['Chest','101 cm'],['Arm','35 cm']].map(([name,value]) => <PageRow key={name} title={name} detail={value} onPress={() => Alert.alert(name, 'Measurement editing will be available in the full body metrics flow.')}/>)}<Button label="Save weight" disabled={!weightDraft.trim()} onPress={() => { const value = Number(weightDraft); if (value > 20 && value < 400) { setWeightEntries((items) => [...items, value]); setWeightDraft(''); } else Alert.alert('Check the weight', 'Enter a value between 20 and 400 kg.'); }}/></>;
    if (screen === 'coach') return <><ScreenHeader title="Coach"/><Text style={s.pageTitle}>Ask your coach</Text><Text style={s.metaText}>Plan explanations only · coaching, not medical advice.</Text><View style={s.phaseCard}>{coachMessages.map((item, index) => <View key={`${item.from}-${index}`} style={[s.reasonCard, item.from === 'you' && s.planChoiceSelected]}><Text style={s.metaText}>{item.from === 'you' ? 'YOU' : 'BENCHLESS COACH PREVIEW'}</Text><Text style={s.optionBody}>{item.text}</Text></View>)}<Text style={s.helperNote}>This preview uses a fixed response. It does not provide medical guidance.</Text></View><TextInput value={coachPrompt} onChangeText={setCoachPrompt} placeholder="Ask about your plan" placeholderTextColor={c.dim} accessibilityLabel="Message your coach" style={s.searchField}/><Button label="Send question" disabled={!coachPrompt.trim()} onPress={() => { const prompt = coachPrompt.trim(); if (!prompt) return; setCoachMessages((items) => [...items, { from: 'you', text: prompt }, { from: 'coach', text: `I can explain the current plan: ${exercises.find((item) => item.status)?.reason ?? 'your plan follows your selected goal, equipment and schedule'}. Exercise safety and swaps come from the training rules, not this chat.` }]); setCoachPrompt(''); }}/></>;
    if (screen === 'customWorkout') return <><ScreenHeader title="New workout"/><Text style={s.pageTitle}>Build a session</Text><TextInput value={customWorkoutName} onChangeText={setCustomWorkoutName} placeholder="Workout name" placeholderTextColor={c.dim} accessibilityLabel="Workout name" style={s.searchField}/><SectionLabel>EXERCISES</SectionLabel>{customExercises.map((name) => <PageRow key={name} title={name} detail="3 sets · 10 reps" onPress={() => setCustomExercises((items) => items.filter((x) => x !== name))} trailing="Remove"/>)}<SectionLabel>ADD AN EXERCISE</SectionLabel>{exercises.filter((item) => !customExercises.includes(item.name)).slice(0,3).map((item) => <PageRow key={item.id} title={item.name} detail={item.muscles} onPress={() => setCustomExercises((items) => [...items, item.name])} trailing="Add +"/>)}<View style={s.spacerFill}/><Button label="Save workout" disabled={!customWorkoutName.trim() || customExercises.length === 0} onPress={() => Alert.alert('Workout saved', `${customWorkoutName} is saved in this app preview.`)}/></>;
    if (screen === 'injuryHistory') return <><ScreenHeader title="Injury history"/><Text style={s.pageTitle}>Your injuries</Text><Text style={s.subTitle}>Saved check-ins are shown with their recorded dates. No training phase is assigned here.</Text>{injurySyncError ? <View style={s.warningCard}><Text style={s.warningTitle}>Sync needs attention</Text><Text style={s.optionBody}>{injurySyncError}</Text><Button label={savingInjury ? 'Syncing…' : 'Retry sync'} secondary disabled={savingInjury} onPress={() => { void retryInjurySync(); }}/></View> : null}<SectionLabel>ACTIVE</SectionLabel>{orderedInjuries.filter((item) => item.status !== 'healed' || item.safetyOutcome === 'stop').map((item) => <Pressable key={item.id} accessibilityRole="button" onPress={() => { setSelectedInjuryId(item.id); setScreen('injury'); }} style={s.phaseCard}><View style={s.rowBetween}><Text style={s.exerciseName}>{item.side} {item.area}</Text><Tag accent>{item.safetyOutcome === 'stop' ? 'PAUSED' : item.status.toUpperCase()}</Tag></View><Text style={s.metaText}>{item.onsetLabel ? `Onset: ${item.onsetLabel} · ` : ''}{item.checkIns.length} saved check-in{item.checkIns.length === 1 ? '' : 's'}</Text></Pressable>)}{orderedInjuries.filter((item) => item.status === 'healed' && item.safetyOutcome !== 'stop').length ? <><SectionLabel>PAST</SectionLabel>{orderedInjuries.filter((item) => item.status === 'healed' && item.safetyOutcome !== 'stop').map((item) => <Pressable key={item.id} accessibilityRole="button" onPress={() => { setSelectedInjuryId(item.id); setScreen('injury'); }} style={s.phaseCard}><View style={s.rowBetween}><Text style={s.exerciseName}>{item.side} {item.area}</Text><Tag>SELF-REPORTED HEALED</Tag></View><Text style={s.metaText}>{item.checkIns.length} saved check-in{item.checkIns.length === 1 ? '' : 's'}</Text></Pressable>)}</> : null}{!orderedInjuries.length ? <EmptyState icon="⌁" title={injuryLoadFailed ? 'Injury history unavailable' : injuriesReady ? 'No injury history yet' : 'Loading injury history'} detail={injuryLoadFailed ? 'Your setup indicates an injury, so training stays paused until its saved record can be checked.' : injuriesReady ? 'Add a supported area to record its check-ins and safety answers.' : 'Your saved records will appear here.'} action={injuryLoadFailed ? 'Retry sync' : 'Add an injury'} onPress={injuryLoadFailed ? () => { void retryInjurySync(); } : openAddInjury}/> : null}{activeInjuries.length > 1 ? <View style={s.phaseCard}><Text style={s.exerciseName}>More than one area is recorded</Text><Text style={s.metaText}>This app has no reviewed rule engine for combining injuries. Each area is recorded, but the plan does not claim to account for every area or apply a strictest rule.</Text></View> : null}{!injuryLoadFailed ? <Button label="Log another injury" secondary onPress={openAddInjury}/> : null}</>;
    if (screen === 'membership') return <><ScreenHeader title="Membership"/><Text style={s.pageTitle}>Your membership</Text><View style={s.trialCard}><View style={s.rowBetween}><Text style={s.limeText}>{'MEMBERSHIP PREVIEW'}</Text><Text style={s.limeText}>{'Not connected'}</Text></View><Text style={s.metaText}>{'Membership and billing are not connected. No trial has started and no payment is being taken.'}</Text></View><SectionLabel>KEEP TRAINING</SectionLabel><View style={s.bulletList}>{['A plan adapted around your selected areas','Session check-ins that shape your next workout','Workout history and personal records'].map((item) => <Text key={item} style={s.bulletText}>✓  {item}</Text>)}</View>{(['Annual','Monthly'] as const).map((plan) => <Pressable key={plan} onPress={() => setMembershipChoice(plan)} style={[s.planChoice, membershipChoice === plan && s.planChoiceSelected]}><View style={{ flex: 1, gap: 3 }}><Text style={s.exerciseName}>{plan} · {plan === 'Annual' ? '$39.99 / year' : '$7.99 / month'}</Text><Text style={s.metaText}>{plan === 'Annual' ? 'About $3.33 / month, billed yearly.' : 'Cancel any time.'}</Text></View><View style={[s.radio, membershipChoice === plan && s.radioSelected]}>{membershipChoice === plan ? <Text style={s.radioTick}>✓</Text> : null}</View></Pressable>)}<Button label="Review subscription options" onPress={() => Alert.alert('Purchases not connected', 'Plan selection is saved for this preview. Store billing will be connected with the backend.')}/><Text style={s.helperNote}>Restore purchases and store management will be available after billing is connected.</Text></>;
    if (screen === 'trialEnding') return <><ScreenHeader title="Membership" right="Preview"/><View style={s.spacerSmall}/><Text style={s.pageTitle}>Your trial is ending.</Text><Text style={s.subTitle}>Here’s what you’ve done so far.</Text><View style={s.metricGrid}><Metric label="SESSIONS" value={String(workoutsCompleted)}/><Metric label="SAVED CHECK-INS" value={String(injuries.reduce((total, item) => total + item.checkIns.length, 0))}/><Metric label="LATEST PAIN" value={painHistory.length ? `${painHistory.at(-1)} / 5` : '—'}/></View><PlanChoiceCards/><View style={s.spacerFill}/><Button label="Review membership" onPress={() => setScreen('membership')}/><Button label="Remind me later" secondary onPress={backToToday}/><Text style={s.helperNote}>This is a preview. Trial reminders and billing aren’t connected yet.</Text></>;
    if (screen === 'locked') return <><ScreenHeader title="Today" right="Preview"/><View style={s.statusBadge}><Text style={s.warningTitle}>TRIAL ENDED · PREVIEW</Text></View><View style={s.lockCard}><View style={s.emptyIcon}><Text style={s.emptyIconText}>⌑</Text></View><Text style={s.emptyTitle}>Your trial has ended</Text><Text style={s.emptyBody}>Review membership options to continue training. Your saved history and safety guidance stay available.</Text><Button label="Review membership" onPress={() => setScreen('membership')}/></View><SectionLabel>STILL AVAILABLE</SectionLabel><PageRow title="View your history" detail="Sessions and saved check-ins" onPress={() => { setTab('Progress'); setScreen('history'); }}/><PageRow title="Safety guidance" onPress={() => setScreen('help')}/><PageRow title="Export my data" detail="Data export will be available when account services are connected" onPress={() => Alert.alert('Data export', 'Export is not connected yet. Your current preview data is stored only in this app session.')}/></>;
    if (screen === 'privacy') return <><ScreenHeader title="Privacy"/><Text style={s.pageTitle}>Privacy & data</Text><View style={s.phaseCard}><Text style={s.phaseTitle}>Injury history is private to your account.</Text><Text style={s.metaText}>Remote injury records use owner-only access rules. Unsynced records stay in this account’s device cache and are labeled for sync.</Text></View><SectionLabel>SHARING</SectionLabel><ToggleRow title="Product analytics" detail="Helps us improve the app" value={privacyAnalytics} onPress={() => setPrivacyAnalytics((x) => !x)}/><ToggleRow title="Crash reports" detail="Helps us fix problems" value={privacyCrashReports} onPress={() => setPrivacyCrashReports((x) => !x)}/><SectionLabel>YOUR DATA</SectionLabel><PageRow title="Export my data" detail="Account export is not connected in this preview" onPress={() => Alert.alert('Export not available', 'Data export will be connected with account services.')}/><Pressable onPress={() => Alert.alert('Delete workout data on this device?', 'This removes saved workout sessions for this signed-in account from this device. Remote account data is not affected.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete from device', style: 'destructive', onPress: () => { void localWorkoutStore.clear(userId).then(() => { setSessionHistory([]); setSessionRecords([]); setWorkoutsCompleted(0); setPersonalRecords([]); setActiveSession(null); setHistoryLoadError(''); setHistoryReady(true); Alert.alert('Workout data deleted', 'Saved workouts for this account were removed from this device.'); }).catch(() => Alert.alert('Could not delete data', 'Your saved workout data is still on this device. Try again.')); } }])} style={s.simpleRow}><Text style={s.dangerText}>Delete workout data from this device</Text></Pressable><Text style={s.metaText}>Deleting connected account data requires account services and is not available here.</Text></>;
    if (screen === 'help') {
      const questions = [{ title: 'How does my plan adapt?', body: 'Injury records are saved, but reviewed injury rules are not connected. Workouts stay paused when an active injury is recorded.' }, { title: 'What if my pain gets worse?', body: 'Stop the movement. For new, severe or worsening pain, swelling, instability, numbness or trouble bearing weight, seek advice from a qualified clinician before training.' }];
      return <><ScreenHeader title="Help"/><Text style={s.pageTitle}>Help & safety</Text><View style={s.warningCard}><Text style={s.warningTitle}>Coaching, not medical advice.</Text><Text style={s.optionBody}>Benchless AI doesn’t diagnose or treat injuries. If you’re hurt, see a qualified clinician.</Text></View><View style={s.phaseCard}><SectionLabel>GET CHECKED IF YOU HAVE</SectionLabel>{['Swelling or a change in shape','Trouble putting weight on it or moving normally','A joint that gives way or feels unstable','Numbness, tingling or pain spreading down a limb','Very severe pain'].map((item) => <Text key={item} style={s.bulletText}>•  {item}</Text>)}</View>{questions.map((item) => <Pressable key={item.title} onPress={() => setExpandedHelp(expandedHelp === item.title ? null : item.title)} style={s.simpleRow}><View style={{ flex: 1, gap: 6 }}><Text style={s.exerciseName}>{item.title}</Text>{expandedHelp === item.title ? <Text style={s.metaText}>{item.body}</Text> : null}</View><Text style={s.chevron}>{expandedHelp === item.title ? '−' : '›'}</Text></Pressable>)}<View style={s.spacerFill}/><Button label="Contact support" secondary onPress={() => Alert.alert('Support', 'Support contact details will be added when the service is configured.')}/><Text style={[s.metaText, { textAlign: 'center' }]}>Benchless AI · preview</Text></>;
    }
    if (screen === 'injury') return <><ScreenHeader title="Injury"/><View style={s.rowBetween}><Text style={s.pageTitle}>{currentInjury ? `${currentInjury.side} ${currentInjury.area}` : 'Injury history'}</Text>{currentInjury ? <Tag accent>{currentInjury.status === 'healed' ? 'SELF-REPORTED HEALED' : currentInjury.safetyOutcome === 'stop' ? 'TRAINING PAUSED' : 'ACTIVE'}</Tag> : null}</View>{currentInjury ? <><Text style={s.subTitle}>{currentInjury.onsetLabel ? `Onset: ${currentInjury.onsetLabel}. ` : ''}This is a training check-in record, not a medical assessment.</Text>{currentInjury.safetyOutcome === 'stop' ? <View style={s.warningCard}><Text style={s.warningTitle}>Training is paused for a safety review.</Text><Text style={s.optionBody}>A Yes answer or unanswered safety item was recorded. Speak with a qualified clinician before returning to training. This stop stays in place until reviewed safety rules are connected; marking the area healed cannot clear it.</Text>{latchedSafetyAnswers.map((answer) => <Text key={answer.question} style={s.optionBody}>{answer.answeredYes === true ? 'Yes' : 'Not answered'}: {answer.question}</Text>)}</View> : null}<View style={s.phaseCard}><Text style={s.sectionHeading}>PLAN PROGRESSION</Text><Text style={s.metaText}>Unavailable. A reviewed progression service is not connected, so no phase, settled-day or session count is shown.</Text></View><View style={s.metricWide}><View style={s.rowBetween}><Text style={s.sectionHeading}>PAIN CHECK-INS</Text><Text style={s.limeText}>{painHistory.length ? `${painHistory[0]} → ${painHistory[painHistory.length - 1]}` : 'No scores yet'}</Text></View>{painHistory.length ? <PainChart values={painHistory} s={s}/> : <Text style={s.metaText}>Save a check-in to start a trend.</Text>}{currentInjury.checkIns.map((entry) => <View key={entry.id} style={s.phaseLineRow}><Text style={s.metaText}>{new Date(entry.createdAt).toLocaleDateString()}</Text><Text style={s.exerciseName}>Pain {entry.pain}{entry.outcome === 'stop' ? ' · Safety stop' : ''}</Text></View>)}</View><Button label="Log pain today" onPress={openPainLog}/><View style={s.twoActions}><Button label="Re-injury check" secondary onPress={openReinjuryCheck}/><Button label={currentInjury.status === 'healed' ? 'Already marked healed' : 'Mark as healed'} secondary disabled={currentInjury.status === 'healed' || currentInjury.safetyOutcome === 'stop'} onPress={() => setScreen('healed')}/></View><Button label="View all injury history" secondary onPress={() => setScreen('injuryHistory')}/>{injuryActionError ? <Text accessibilityRole="alert" style={s.errorText}>{injuryActionError}</Text> : null}</> : <><EmptyState icon="⌁" title={injuryLoadFailed && hasSupportedInjury ? 'Injury history unavailable' : 'No injury selected'} detail={injuryLoadFailed && hasSupportedInjury ? 'Your setup still indicates an injury. Training stays paused until its saved status can be checked.' : 'Record a supported area to keep its symptoms and safety answers in your private history.'} action={injuryLoadFailed ? 'Retry sync' : 'Add an injury'} onPress={injuryLoadFailed ? () => { void retryInjurySync(); } : openAddInjury}/><Button label="View injury history" secondary onPress={() => setScreen('injuryHistory')}/></>}</>;
    if (screen === 'logPain') return <><ScreenHeader title="Log pain"/><Text style={s.pageTitle}>How is your {areaLabel.toLowerCase()} today?</Text><Text style={s.subTitle}>Your answers are saved with today’s date. Any Yes pauses training.</Text><SectionLabel>PAIN RIGHT NOW</SectionLabel><View style={s.painScale}>{[0,1,2,3,4,5].map((n) => <Pressable key={n} onPress={() => { setPain(n); setPainAnswered(true); }} accessibilityRole="radio" accessibilityLabel={`Pain ${n}${n === 0 ? ', none' : n === 5 ? ', severe' : ''}`} accessibilityState={{ selected: painAnswered && pain === n }} style={[s.painNumber, painAnswered && pain === n && s.painNumberSelected]}><Text style={[s.painNumberText, painAnswered && pain === n && s.painNumberTextSelected]}>{n}</Text></Pressable>)}</View><View style={s.rowBetween}><Text style={s.metaText}>None</Text><Text style={s.metaText}>Severe</Text></View><SectionLabel>SAFETY QUESTIONS</SectionLabel>{currentQuestions.map((question) => <View key={question} style={s.phaseCard}><Text style={s.exerciseName}>{question}</Text><View style={s.twoActions}>{([false, true] as const).map((value) => <Pressable key={String(value)} accessibilityRole="radio" accessibilityLabel={`${question}: ${value ? 'Yes' : 'No'}`} accessibilityState={{ selected: redFlagAnswers[question] === value }} onPress={() => setRedFlagAnswers((answers) => ({ ...answers, [question]: value }))} style={[s.safetyChoice, redFlagAnswers[question] === value && s.safetyChoiceSelected, value && redFlagAnswers[question] === true && s.safetyChoiceDanger]}><Text style={[s.exerciseName, redFlagAnswers[question] === value && s.safetyChoiceTextSelected]}>{value ? 'Yes' : 'No'}{redFlagAnswers[question] === value ? ' ✓' : ''}</Text></Pressable>)}</View></View>)}<TextInput value={injuryNote} onChangeText={setInjuryNote} placeholder="Add a note (optional)" placeholderTextColor={c.dim} style={s.searchField} accessibilityLabel="Optional injury check-in note"/><Button label={savingInjury ? 'Saving…' : 'Save today’s check-in'} disabled={savingInjury} onPress={() => { void savePainEntry('pain-log'); }}/>{injuryActionError ? <Text accessibilityRole="alert" style={s.errorText}>{injuryActionError}</Text> : null}</>;
    if (screen === 'reinjured') return <><ScreenHeader title="Re-injury safety check"/><Text style={s.pageTitle}>Has something changed?</Text><Text style={s.subTitle}>We’ll record your answers and keep training paused if any answer is Yes.</Text><SectionLabel>PAIN RIGHT NOW</SectionLabel><View style={s.painScale}>{[0,1,2,3,4,5].map((n) => <Pressable key={n} onPress={() => { setPain(n); setPainAnswered(true); }} accessibilityRole="radio" accessibilityLabel={`Pain ${n}`} accessibilityState={{ selected: painAnswered && pain === n }} style={[s.painNumber, painAnswered && pain === n && s.painNumberSelected]}><Text style={[s.painNumberText, painAnswered && pain === n && s.painNumberTextSelected]}>{n}</Text></Pressable>)}</View><SectionLabel>SAFETY QUESTIONS</SectionLabel>{currentQuestions.map((question) => <View key={question} style={s.phaseCard}><Text style={s.exerciseName}>{question}</Text><View style={s.twoActions}>{([false, true] as const).map((value) => <Pressable key={String(value)} accessibilityRole="radio" accessibilityLabel={`${question}: ${value ? 'Yes' : 'No'}`} accessibilityState={{ selected: redFlagAnswers[question] === value }} onPress={() => setRedFlagAnswers((answers) => ({ ...answers, [question]: value }))} style={[s.safetyChoice, redFlagAnswers[question] === value && s.safetyChoiceSelected, value && redFlagAnswers[question] === true && s.safetyChoiceDanger]}><Text style={[s.exerciseName, redFlagAnswers[question] === value && s.safetyChoiceTextSelected]}>{value ? 'Yes' : 'No'}{redFlagAnswers[question] === value ? ' ✓' : ''}</Text></Pressable>)}</View></View>)}<View style={s.warningCard}><Text style={s.warningTitle}>If any answer is Yes</Text><Text style={s.optionBody}>Stop training and speak with a qualified clinician. This app cannot determine whether it is safe to train.</Text></View><Button label={savingInjury ? 'Saving…' : 'Save safety check'} disabled={savingInjury} onPress={() => { void savePainEntry('re-injury'); }}/><Button label="Cancel" secondary onPress={() => setScreen('injury')}/>{injuryActionError ? <Text accessibilityRole="alert" style={s.errorText}>{injuryActionError}</Text> : null}</>;
    if (screen === 'healed') return <><ScreenHeader title="Update injury status"/><Text style={s.pageTitle}>How would you like to update this record?</Text><Text style={s.subTitle}>Marking an area healed records your self-reported status. It is not medical clearance and will not override a safety stop.</Text><View style={s.phaseCard}><Text style={s.exerciseName}>{currentInjury ? `${currentInjury.side} ${currentInjury.area}` : areaLabel}</Text><Text style={s.metaText}>{currentInjury?.safetyOutcome === 'stop' ? 'A recorded Yes answer keeps training paused. This status cannot clear it.' : 'You can keep this record active if you still have concerns.'}</Text></View>{injuryActionError ? <Text accessibilityRole="alert" style={s.errorText}>{injuryActionError}</Text> : null}<View style={s.spacerFill}/><Button label="Mark as healed" disabled={!currentInjury || currentInjury.safetyOutcome === 'stop' || savingInjury} onPress={confirmMarkHealed}/><Button label="Not yet" secondary onPress={() => setScreen('injury')}/></>;
    if (screen === 'move') return <><ScreenHeader title="Plan"/><Text style={s.pageTitle}>{moveSourceLabel} · {moveWorkoutName}</Text><Text style={s.subTitle}>Life got in the way? Move the session to another day or skip it.</Text><SectionLabel>MOVE TO</SectionLabel><View style={s.chipRow}>{week.filter((day) => !day.isToday).map((day) => <Chip key={day.name} title={`${day.name} ${day.number}`} selected={moveTarget === `${day.name} ${day.number}`} onPress={() => setMoveTarget(`${day.name} ${day.number}`)}/>)}</View><Text style={s.metaText}>We’ll keep a recovery day between lower-body sessions.</Text><View style={s.spacerFill}/><Button label="Move session" disabled={!moveTarget} onPress={() => { setMovedSessions((x) => ({ ...x, [moveSourceDay]: moveTarget })); setScreen('tab'); setTab('Plan'); }}/><Button label="Skip this session" secondary onPress={() => { setSkippedDays((items) => items.includes(moveSourceDay) ? items : [...items, moveSourceDay]); setScreen('tab'); setTab('Plan'); }}/><Text style={[s.helperNote, { textAlign: 'center' }]}>Skipped sessions don’t count against you. Your week stays yours.</Text></>;
    if (screen === 'addInjury') return <><ScreenHeader title="Add an injury"/><Text style={s.pageTitle}>Record an area</Text><Text style={s.subTitle}>Only supported areas can be recorded. This does not generate an adapted plan.</Text><SectionLabel>SUPPORTED AREA</SectionLabel><View style={s.chipRow}>{supportedBodyAreas.map((area) => <Chip key={area} title={area} selected={addInjuryArea === area} onPress={() => { setAddInjuryArea(area); const questions = area === 'Lower back' ? [...redFlagQuestions, ...lowerBackRedFlagQuestions] : redFlagQuestions; setRedFlagAnswers(Object.fromEntries(questions.map((question) => [question, null]))); }}/>)}</View><SectionLabel>SIDE</SectionLabel><View style={s.chipRow}>{(['Left', 'Right'] as const).map((side) => <Chip key={side} title={side} selected={addInjurySide === side} onPress={() => setAddInjurySide(side)}/>)}</View><SectionLabel>WHEN DID IT START?</SectionLabel><View style={s.chipRow}>{['Today', 'This week', 'Longer ago'].map((label) => <Chip key={label} title={label} selected={addInjuryOnset === label} onPress={() => setAddInjuryOnset(label)}/>)}</View><SectionLabel>PAIN RIGHT NOW · 0–5</SectionLabel><View style={s.painScale}>{[0,1,2,3,4,5].map((n) => <Pressable key={n} onPress={() => { setAddInjuryPain(n); setAddInjuryPainAnswered(true); }} accessibilityRole="radio" accessibilityLabel={'Pain ' + n} accessibilityState={{ selected: addInjuryPainAnswered && addInjuryPain === n }} style={[s.painNumber, addInjuryPainAnswered && addInjuryPain === n && s.painNumberSelected]}><Text style={[s.painNumberText, addInjuryPainAnswered && addInjuryPain === n && s.painNumberTextSelected]}>{n}</Text></Pressable>)}</View><SectionLabel>SAFETY QUESTIONS</SectionLabel>{(addInjuryArea === 'Lower back' ? [...redFlagQuestions, ...lowerBackRedFlagQuestions] : redFlagQuestions).map((question) => <View key={question} style={s.phaseCard}><Text style={s.exerciseName}>{question}</Text><View style={s.twoActions}>{([false, true] as const).map((value) => <Pressable key={String(value)} accessibilityRole="radio" accessibilityLabel={question + ': ' + (value ? 'Yes' : 'No')} accessibilityState={{ selected: redFlagAnswers[question] === value }} onPress={() => setRedFlagAnswers((answers) => ({ ...answers, [question]: value }))} style={[s.safetyChoice, redFlagAnswers[question] === value && s.safetyChoiceSelected, value && redFlagAnswers[question] === true && s.safetyChoiceDanger]}><Text style={[s.exerciseName, redFlagAnswers[question] === value && s.safetyChoiceTextSelected]}>{value ? 'Yes' : 'No'}{redFlagAnswers[question] === value ? ' ✓' : ''}</Text></Pressable>)}</View></View>)}<TextInput value={injuryNote} onChangeText={setInjuryNote} placeholder="Add a note (optional)" placeholderTextColor={c.dim} style={s.searchField}/><Button label={savingInjury ? 'Saving…' : 'Save injury record'} disabled={savingInjury} onPress={() => { void addInjuryRecord(); }}/><Button label="Cancel" secondary onPress={() => setScreen('injuryHistory')}/>{injuryActionError ? <Text accessibilityRole="alert" style={s.errorText}>{injuryActionError}</Text> : null}</>;
    const appearance: ColorScheme = darkMode ? 'dark' : 'light';
    if (screen === 'offline') return <><ScreenHeader title="Connection"/><AppStateView kind="offline" appearance={appearance} title="You’re offline" message="This preview is stored on this device. Remote plan loading and sync are not connected." actionLabel="Try again" onAction={retryPlanLoad} secondaryActionLabel="Back to Today" onSecondaryAction={backToToday}/></>;
    if (screen === 'loading') return <><ScreenHeader title="Today"/><AppStateView kind="loading" appearance={appearance} title="Loading your plan" message="Checking the plan available in this preview…" accessibilityLabel="Loading plan"/></>;
    if (screen === 'error') return <AppStateView kind="error" appearance={appearance} title="Couldn’t load the plan" message="Remote plan loading is not connected yet. Your onboarding setup remains on this device." actionLabel="Try again" onAction={retryPlanLoad} secondaryActionLabel="Back to Today" onSecondaryAction={backToToday}/>;
    if (screen === 'history') return <><ScreenHeader title="History"/><Text style={s.pageTitle}>Session history</Text>{sessionHistory.length ? sessionHistory.map((item, index) => <PageRow key={`${item.date}-${index}`} title={item.title} detail={`${item.date} · ${item.minutes} min${item.feel ? ` · ${item.feel}` : ''}`} onPress={() => { setDetailSessionIndex(index); setScreen('sessionDetail'); }}/>) : <EmptyState icon="◷" title="No sessions yet" detail="Completed workouts will appear here." action="Go to Today" onPress={backToToday}/>}</>;
    if (screen === 'sessionDetail') {
      const item = sessionHistory[detailSessionIndex];
      const record = item ? sessionRecords.find((entry) => entry.id === item.id) : undefined;
      return <><ScreenHeader title={item?.date ?? 'Session'}/><Text style={s.pageTitle}>{item?.title ?? 'Workout'}</Text><View style={s.metricGrid}><Metric label="TIME" value={`${item?.minutes ?? 0} min`}/><Metric label="SETS" value={String(record?.sets.length ?? item?.sets ?? 0)}/></View><View style={s.phaseCard}><Text style={s.exerciseName}>Saved on this device</Text><Text style={s.metaText}>Workout sync is not connected yet. Your session remains available in this account’s device storage.</Text></View>{record?.checkIn ? <View style={s.phaseCard}><Text style={s.exerciseName}>Felt {record.checkIn.feel} · pain {record.checkIn.pain}</Text><Text style={s.metaText}>Saved check-in{record.checkIn.exerciseId ? ` · ${exercises.find((entry) => entry.id === record.checkIn?.exerciseId)?.name ?? 'exercise selected'}` : ''}</Text></View> : null}<SectionLabel>SETS LOGGED</SectionLabel>{record?.sets.length ? record.sets.map((set, index) => <View key={`${set.exerciseId}-${set.setNumber}-${index}`} style={s.simpleRow}><View style={s.rowBetween}><Text style={s.exerciseName}>{set.exerciseName} · Set {set.setNumber}</Text>{set.personalRecord ? <Text style={s.limeText}>NEW BEST</Text> : null}</View><Text style={s.metaText}>{set.durationSeconds != null ? `${Math.floor(set.durationSeconds / 60)} min` : `${set.weightKg} kg × ${set.reps} reps`} · Rest ${set.restSeconds}s{set.restSkipped ? ' · rest skipped' : ''}</Text>{set.previous ? <Text style={s.metaText}>Previous: {set.previous.durationSeconds != null ? `${Math.floor(set.previous.durationSeconds / 60)} min` : `${set.previous.weightKg} kg × ${set.previous.reps}`}</Text> : null}{set.note ? <Text style={s.metaText}>Note: {set.note}</Text> : null}</View>) : <Text style={s.metaText}>No set details were saved for this session.</Text>}</>;
    }
    if (screen === 'records') return <><ScreenHeader title="Records"/><Text style={s.pageTitle}>Personal records</Text><Text style={s.subTitle}>Your best logged sets, kept up to date as you train.</Text>{personalRecords.length ? personalRecords.map((item) => <View key={item.name} style={s.simpleRow}><Text style={s.limeText}>♜</Text><View style={{ flex: 1 }}><Text style={s.exerciseName}>{item.name}</Text><Text style={s.metaText}>{item.date}</Text></View><Text style={s.exerciseName}>{item.weight ? `${item.weight} kg × ${item.reps}` : `${item.reps} sec`}</Text></View>) : <EmptyState icon="♜" title="No records yet" detail="Complete a workout and your best logged sets will show here." action="Go to Today" onPress={backToToday}/>}</>;
    if (screen === 'painTrend') return <><ScreenHeader title="Pain trend"/><Text style={s.pageTitle}>{areaLabel}</Text><Text style={s.subTitle}>How your saved pain scores have changed.</Text><View style={s.rangePills}>{(['Week','Month','All time'] as const).map((range) => <Chip key={range} title={range} selected={progressRange === range} onPress={() => setProgressRange(range)}/>)}</View>{trendPain.length ? <View style={s.metricWide}><View style={s.rowBetween}><Text style={s.sectionHeading}>PAIN, 0 TO 5</Text><Text style={s.limeText}>{painHistory[0]} → {painHistory.at(-1)}</Text></View><PainChart values={trendPain} s={s}/><View style={s.rowBetween}><Text style={s.metaText}>Earlier</Text><Text style={s.metaText}>Latest</Text></View></View> : <EmptyState icon="⌁" title="No check-ins yet" detail="Log how you feel to start seeing a trend." action="Log pain" onPress={() => setScreen('logPain')}/>}<SectionLabel>RECENT CHECK-INS</SectionLabel>{injuryCheckIns.slice(-3).reverse().map((entry) => <PageRow key={entry.id} title={new Date(entry.createdAt).toLocaleDateString()} detail={`Pain ${entry.pain} of 5${entry.outcome === 'stop' ? ' · Safety stop' : ''}`} onPress={() => setScreen('injury')} trailing=""/>)}</>;
    return null;
  }
  function PlanChoiceCards() {
    return <>{(['Annual','Monthly'] as const).map((plan) => <Pressable key={plan} onPress={() => setMembershipChoice(plan)} style={[s.planChoice, membershipChoice === plan && s.planChoiceSelected]}><View style={{ flex: 1, gap: 3 }}><Text style={s.exerciseName}>{plan} · {plan === 'Annual' ? '$39.99 / year' : '$7.99 / month'}</Text><Text style={s.metaText}>{plan === 'Annual' ? 'About $3.33 / month, billed yearly.' : 'Cancel any time.'}</Text></View><View style={[s.radio, membershipChoice === plan && s.radioSelected]}>{membershipChoice === plan ? <Text style={s.radioTick}>✓</Text> : null}</View></Pressable>)}</>;
  }

  function OverviewContent() {
    return <><Header title={now.toLocaleDateString('en-US', { weekday: 'long' })} right="TODAY"/><ScrollView contentContainerStyle={s.pageContent} showsVerticalScrollIndicator={false}>
      {injuryActive ? <>
        <Text style={s.pageTitleSmall}>Workout preview unavailable</Text>
        <View style={s.injuryPreviewCard}><Text style={s.exerciseName}>Injury noted: {areaLabel}</Text><Text style={s.metaText}>This build has no reviewed injury-aware plan. Sample exercises are hidden until a suitable plan source is connected.</Text><Button label="Review training setup" secondary onPress={onEditSetup}/></View>
      </> : <>
        <View style={s.titleLine}><Text style={s.pageTitleSmall}>{workoutName}</Text><Tag accent>SAMPLE</Tag></View>
        <View style={s.tagRow}><Tag>Example session</Tag><Tag>{`${exercises.length} example exercises`}</Tag></View>
        <Text style={s.helperNote}>This is sample content, not a reviewed personalized plan. Review each movement and stop if you feel new or worsening pain.</Text>
        <View style={s.exerciseList}>{exercises.map((item, index) => <ExerciseRow key={item.id} item={item} index={index} onPress={() => openExercise(index)}/>)}</View>
        <Button label="Start sample workout" onPress={startWorkout}/>
      </>}
      <View style={{ height: 20 }}/>
    </ScrollView></>;
  }

  function WhySheet() { return <View style={s.modalScrim}><Pressable onPress={() => setScreen('overview')} style={StyleSheet.absoluteFill}/><View style={s.bottomSheet}><View style={s.sheetHandle}/><Text style={s.sheetTitle}>About this workout</Text><Text style={s.metaText}>{injuryActive ? 'Your injury is recorded, but reviewed injury-specific rules are not connected. Workouts stay paused.' : 'This is an example workout, not a personalized plan.'}</Text><Button label="Close" secondary onPress={() => setScreen('overview')}/></View></View>; }

  function ExerciseContent() {
    return <><Header title={`Exercise ${selectedExercise + 1} of ${exercises.length}`} right=""/><ScrollView contentContainerStyle={s.pageContent} showsVerticalScrollIndicator={false}>
      <View style={s.detailImageWrap}><Image source={previewExercise.image} style={s.detailImage} resizeMode="cover" accessibilityLabel={`Illustrative exercise photo for ${previewExercise.name}`}/><View style={s.demoLabel}><Text style={s.demoLabelText}>ILLUSTRATIVE PHOTO</Text></View></View>
      <Text style={s.pageTitleSmall}>{previewExercise.name}</Text><View style={s.tagRow}><Tag>{previewExercise.muscles}</Tag><Tag>Movement guide</Tag></View>
      {previewExercise.reason ? <View style={s.reasonCard}><Text style={s.sectionEyebrow}>MOVEMENT NOTE</Text><Text style={s.optionBody}>{previewExercise.reason}</Text></View> : null}
      <View style={s.detailStats}><View style={s.statCard}><Text style={s.sectionEyebrow}>TODAY</Text><Text style={s.exerciseName}>{previewExercise.sets} × {previewExercise.reps}</Text></View><View style={s.statCard}><Text style={s.sectionEyebrow}>REST</Text><Text style={s.exerciseName}>{previewExercise.rest} sec</Text></View></View>
      <View style={s.phaseCard}><Text style={s.sectionEyebrow}>MOVEMENT DEMO</Text><Text style={s.optionBody}>No licensed exercise video is available for this movement yet. This still image is illustrative, not a step-by-step demonstration.</Text></View>
      <View style={s.phaseCard}><Text style={s.sectionEyebrow}>FORM CUES</Text><Text style={s.optionBody}>Move with control and use a comfortable range. Keep your breathing steady. Stop if you feel new or worsening pain.</Text></View>
      <Button label="Start sample session here" onPress={() => { void beginExercise(); }}/><Button label="Why this is a sample" secondary onPress={() => setScreen('why')}/>
    </ScrollView></>;
  }

  function ActiveContent() {
    const done = completedSets[currentExercise.id] ?? 0;
    const isWarmup = currentExercise.id === 'bike';
    const exerciseNumber = exercises.findIndex((item) => item.id === currentExercise.id) + 1;
    return <View style={s.activeRoot}><ScrollView style={s.activeScroll} contentContainerStyle={[s.pageContent, s.activeScrollContent]} showsVerticalScrollIndicator={false}>
      <View style={s.progressTrack}><View style={[s.progressFill, { width: `${exerciseNumber / exercises.length * 100}%` }]}/></View>
      <View style={s.detailImageWrap}><Image source={currentExercise.image} style={s.detailImage} resizeMode="cover" accessibilityLabel={`Illustrative exercise photo for ${currentExercise.name}`}/><View style={s.demoLabel}><Text style={s.demoLabelText}>ILLUSTRATIVE PHOTO</Text></View></View>
      <Text style={s.metaText}>No licensed exercise video is available yet. This photo is not a movement demonstration.</Text>
      <Text style={s.pageTitleSmall}>{currentExercise.name}</Text><Text style={s.metaText}>Exercise {exerciseNumber} of {exercises.length} · {isWarmup ? 'Warm-up' : `${done + 1} of ${currentExercise.sets} sets`}</Text>
      <View style={s.logValues}><Text style={s.sectionEyebrow}>{isWarmup ? 'LOG DURATION' : 'LOG THIS SET'}</Text>{isWarmup ? <View style={s.adjustGroup}><Text style={s.adjustGroupLabel}>Duration</Text><View style={s.adjustRow}><Pressable accessibilityRole="button" accessibilityLabel="Reduce duration by one minute" onPress={() => setReps((value) => Math.max(1, value - 1))} style={s.adjustButton}><Text style={s.adjustText}>−</Text></Pressable><Text style={s.metricValue}>{reps} min</Text><Pressable accessibilityRole="button" accessibilityLabel="Add one minute" onPress={() => setReps((value) => value + 1)} style={s.adjustButton}><Text style={s.adjustText}>+</Text></Pressable></View></View> : <><View style={s.adjustGroup}><Text style={s.adjustGroupLabel}>Load</Text><View style={s.adjustRow}><Pressable accessibilityRole="button" accessibilityLabel="Reduce load by 2.5 kilograms" onPress={() => setWeight((value) => Math.max(0, value - 2.5))} style={s.adjustButton}><Text style={s.adjustText}>−</Text></Pressable><Text style={s.metricValue}>{weight} kg</Text><Pressable accessibilityRole="button" accessibilityLabel="Add 2.5 kilograms" onPress={() => setWeight((value) => value + 2.5)} style={s.adjustButton}><Text style={s.adjustText}>+</Text></Pressable></View></View><View style={s.adjustGroup}><Text style={s.adjustGroupLabel}>Repetitions</Text><View style={s.adjustRow}><Pressable accessibilityRole="button" accessibilityLabel="Reduce repetitions by one" onPress={() => setReps((value) => Math.max(1, value - 1))} style={s.adjustButton}><Text style={s.adjustText}>−</Text></Pressable><Text style={s.metricValue}>{reps} reps</Text><Pressable accessibilityRole="button" accessibilityLabel="Add one repetition" onPress={() => setReps((value) => value + 1)} style={s.adjustButton}><Text style={s.adjustText}>+</Text></Pressable></View></View></>}{previousSetFor(currentExercise) ? <Text style={s.metaText}>Previous: {isWarmup ? `${Math.round((previousSetFor(currentExercise)?.durationSeconds ?? 0) / 60)} min` : `${previousSetFor(currentExercise)?.weightKg} kg × ${previousSetFor(currentExercise)?.reps} reps`}</Text> : <Text style={s.metaText}>No previous set saved for this exercise.</Text>}<TextInput accessibilityLabel="Optional note for this set" value={setNote} onChangeText={setSetNote} placeholder="Set note (optional)" placeholderTextColor={c.dim} style={s.searchField}/></View>
      {!isWarmup && <View style={s.setRows}>{Array.from({ length: currentExercise.sets }, (_, i) => <View key={i} style={[s.setRow, i === done && s.setRowActive]}><Text style={s.setLabel}>Set {i + 1}</Text>{i < done ? <Text style={s.completedText}>{setLogs[currentExercise.id]?.[i]?.weight ?? currentExercise.weight} kg × {setLogs[currentExercise.id]?.[i]?.reps ?? currentExercise.reps} ✓</Text> : <Text style={s.metaText}>{i === done ? 'Ready to log' : `${currentExercise.weight} kg × ${currentExercise.reps}`}</Text>}</View>)}</View>}
      {restSeconds !== null && <View style={s.restBar}><Text style={s.metaText}>REST</Text><Text style={s.restTime}>{`0:${String(restSeconds).padStart(2, '0')}`}</Text><View style={s.restTrack}><View style={[s.progressFill, { width: `${Math.min(100, (1-restSeconds/currentExercise.rest)*100)}%` }]}/></View><Pressable accessibilityRole="button" accessibilityLabel="Add 30 seconds of rest" onPress={() => setRestSeconds((value) => value === null ? null : value + 30)} style={s.restAction}><Text style={s.limeText}>+30 sec</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Skip rest" onPress={() => { setRestSeconds(null); setRestSkipped(true); }} style={s.restAction}><Text style={s.limeText}>Skip</Text></Pressable></View>}
      {hurtPaused && <View style={s.warningCard}><Text style={s.warningTitle}>Workout paused after pain</Text><Text style={s.optionBody}>Stop this movement. We cannot choose a safe replacement because reviewed rules are not connected. Seek qualified clinical advice for new, severe or worsening pain.</Text><Button label={finishingWorkout ? 'Saving…' : 'Finish and check in'} disabled={finishingWorkout} onPress={() => { void finishWorkout(); }}/><Button label="Safety guidance" secondary onPress={() => setScreen('help')}/></View>}
      <Pressable accessibilityRole="button" accessibilityLabel="Pause workout because something hurts" onPress={() => { void pauseWorkout('pain', false); }} style={s.hurtButton}><Text style={s.hurtText}>△  Something hurts?</Text></Pressable>
      {workoutSaveError ? <View accessibilityRole="alert" style={s.warningCard}><Text style={s.warningTitle}>Workout save needs attention</Text><Text style={s.optionBody}>{workoutSaveError}</Text><Button label="Retry save" onPress={() => { if (activeSession) void saveWorkoutRecord(activeSession); }}/></View> : null}
      {hurtPaused ? null : <Button label={savingSet ? 'Saving set…' : isWarmup ? 'Log warm-up' : 'Complete set'} disabled={restSeconds !== null || savingSet} onPress={() => { void completeSet(); }}/ >}
      {restSkipped && <Text style={s.helperNote}>Rest skipped. Take the time you need before the next set.</Text>}
    </ScrollView><GlassSurface darkMode={darkMode} liquidGlassEnabled={useLiquidGlass} reduceTransparency={reduceTransparency} style={s.activeGlassHeader}><View style={s.activeHeader}><Pressable accessibilityRole="button" accessibilityLabel="End workout or keep going" disabled={finishingWorkout} onPress={() => Alert.alert('End workout?', 'Your completed sets have already been saved on this device.', [{ text: 'Keep going', style: 'cancel' }, { text: 'End workout', style: 'destructive', onPress: () => { void finishWorkout(); } }])} style={s.iconButton}><Text style={s.iconButtonText}>×</Text></Pressable><Text numberOfLines={1} style={s.headerTitle}>{workoutName}</Text><Pressable accessibilityRole="button" accessibilityLabel="Pause workout" disabled={finishingWorkout} onPress={() => { void pauseWorkout('user'); }} style={s.activeFinish}><Text style={s.headerMeta}>Pause</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Finish workout" disabled={finishingWorkout} onPress={() => { void finishWorkout(); }} style={s.activeFinish}><Text style={s.headerMeta}>{finishingWorkout ? 'Saving' : 'Finish'}</Text></Pressable></View></GlassSurface></View>;
  }

  function Metric({ label, value }: { label: string; value: string }) { return <View style={s.metricCard}><Text style={s.sectionEyebrow}>{label}</Text><Text style={s.metricLarge}>{value}</Text></View>; }
  function CompletionContent() {
    const record = activeSession;
    const mins = Math.max(1, Math.round((record?.durationSeconds ?? ((Date.now() - sessionStart) / 1000)) / 60));
    const completedExerciseCount = new Set(record?.sets.map((item) => item.exerciseId) ?? []).size;
    const totalSets = record?.sets.length ?? 0;
    const newBests = record?.sets.filter((item) => item.personalRecord) ?? [];
    return <><Header title="Session complete" right="✓" onBack={backToToday}/><ScrollView contentContainerStyle={s.pageContent}><View style={s.successMark}><Text style={s.successCheck}>✓</Text></View><Text style={s.pageTitle}>Nice work.</Text><Text style={s.subTitle}>Your session is saved on this device. Workout sync is not connected yet.</Text><View style={s.metricGrid}><Metric label="TIME" value={`${mins} min`}/><Metric label="EXERCISES" value={`${completedExerciseCount} of ${exercises.length}`}/><Metric label="SETS" value={String(totalSets)}/></View><View style={s.reasonCard}><Text style={s.sectionEyebrow}>SESSION SUMMARY</Text><Text style={s.exerciseName}>{record?.title ?? workoutName} · {totalSets} sets recorded</Text><Text style={s.metaText}>Your set details and session time are stored in this account’s device cache.</Text></View>{newBests.length ? <View style={s.phaseCard}><Text style={s.sectionEyebrow}>NEW PERSONAL BEST{newBests.length > 1 ? 'S' : ''}</Text>{[...new Map(newBests.map((item) => [item.exerciseId, item])).values()].map((item) => <Text key={item.exerciseId} style={s.exerciseName}>{item.exerciseName} · {item.durationSeconds != null ? `${Math.floor(item.durationSeconds / 60)} min` : `${item.weightKg} kg × ${item.reps}`}</Text>)}</View> : null}<View style={{ height: 12 }}/>{onboarding.sessionCheckIns ? <><Button label={`Tell us how your ${injuryActive ? areaLabel.toLowerCase() : 'body'} felt`} onPress={() => setScreen('checkin')}/><Button label="Skip for now" secondary onPress={backToToday}/></> : <Button label="Back to Today" onPress={backToToday}/>}</ScrollView></>;
  }

  function CheckInContent() {
    const feels: { title: Feel; detail: string }[] = [
      { title: 'Perfect', detail: 'No pain, felt controlled.' }, { title: 'A bit much', detail: 'Some discomfort. Ease it back.' },
      { title: 'Too much', detail: 'It hurt. Change what I did.' }, { title: 'Too easy', detail: 'I could do more.' },
    ];
    return <><Header title="Check-in" right=""/><ScrollView contentContainerStyle={s.pageContent}><Text style={s.pageTitleSmall}>How did your {injuryActive ? areaLabel.toLowerCase() : 'body'} feel?</Text><Text style={s.subTitle}>Your answer shapes your next session.</Text><View style={s.optionsList}>{feels.map((item) => <Pressable key={item.title} onPress={() => setFeel(item.title)} style={[s.feelCard, feel === item.title && s.feelCardSelected]}><View style={s.exerciseCopy}><Text style={s.exerciseName}>{item.title}</Text><Text style={s.metaText}>{item.detail}</Text></View><View style={[s.radio, feel === item.title && s.radioSelected]}>{feel === item.title && <Text style={s.radioTick}>✓</Text>}</View></Pressable>)}</View>
      <Text style={s.sectionEyebrow}>PAIN RIGHT NOW</Text><View style={s.painScale}>{[0,1,2,3,4,5].map((n) => <Pressable key={n} onPress={() => setPain(n)} style={[s.painNumber, pain === n && s.painNumberSelected]}><Text style={[s.painNumberText, pain === n && s.painNumberTextSelected]}>{n}</Text></Pressable>)}</View><View style={s.cardTopRow}><Text style={s.metaText}>None</Text><Text style={s.metaText}>Severe</Text></View>
      {feel === 'Too much' && <View style={s.warningCard}><Text style={s.warningTitle}>Which exercise felt like too much?</Text>{exercises.map((item) => <Pressable key={item.id} onPress={() => setSelectedTooMuchExercise(item.id)} style={s.outInRow}><View style={[s.radio, selectedTooMuchExercise === item.id && s.radioSelected]}>{selectedTooMuchExercise === item.id && <Text style={s.radioTick}>✓</Text>}</View><Text style={s.optionBody}>{item.name}</Text></Pressable>)}<Text style={s.metaText}>This helps us review the next session.</Text></View>}
      <Text style={s.helperNote}>Coaching, not medical advice. Stop and seek qualified guidance if pain is new, severe or worsening.</Text><Button label="Save check-in" onPress={saveCheckIn}/></ScrollView></>;
  }
  function ResultContent() { return <><Header title="Check-in saved" right=""/><ScrollView contentContainerStyle={s.pageContent}><View style={s.successMark}><Text style={s.successCheck}>✓</Text></View><Text style={s.pageTitleSmall}>Thanks for checking in.</Text><Text style={s.subTitle}>Your answer was saved with this session. It does not change an injury phase.</Text>{checkInOutcome === 'stop' ? <View style={s.warningCard}><Text style={s.warningTitle}>Training remains paused.</Text><Text style={s.optionBody}>A safety answer needs review. Speak with a qualified clinician before returning to training.</Text></View> : <View style={s.phaseCard}><Text style={s.exerciseName}>Progression is unavailable.</Text><Text style={s.metaText}>Reviewed injury rules are not connected, so this check-in does not advance or step back a phase.</Text></View>}<Button label="Back to Today" onPress={backToToday}/></ScrollView></>; }

  function MainTabScreen() {
    return <View style={{ flex: 1 }}><View style={{ flex: 1, display: tab === 'Library' ? 'flex' : 'none' }}><ExerciseLibraryScreen darkMode={darkMode} userEquipment={onboarding.equipment} active={tab === 'Library'} filters={libraryFilters} onFiltersChange={setLibraryFilters} liquidGlassEnabled={useLiquidGlass} reduceTransparency={reduceTransparency}/></View>{tab !== 'Library' ? <ScrollView style={{ flex: 1 }} contentContainerStyle={[s.pageContent, s.tabScrollContent]} showsVerticalScrollIndicator={false}>{tab === 'Today' ? <TodayContent/> : <TabContent/>}</ScrollView> : null}<BottomTabs/></View>;
  }

  function SecondaryPage() {
    return <ScrollView contentContainerStyle={s.pageContent} showsVerticalScrollIndicator={false}><DetailScreen/></ScrollView>;
  }

  return <SafeAreaView style={s.safe} edges={['top','bottom']}><StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} backgroundColor={c.bg}/>
    {screen === 'today' || screen === 'tab' ? <MainTabScreen/> : null}
    {screen === 'overview' ? <>{OverviewContent()}</> : null}
    {screen === 'why' ? <><OverviewContent/><WhySheet/></> : null}
    {screen === 'exercise' ? <ExerciseContent/> : null}
    {screen === 'active' ? <ActiveContent/> : null}
    {screen === 'complete' ? <CompletionContent/> : null}
    {screen === 'checkin' ? <CheckInContent/> : null}
    {screen === 'result' ? <ResultContent/> : null}
    {screen !== 'today' && screen !== 'tab' && screen !== 'overview' && screen !== 'why' && screen !== 'exercise' && screen !== 'active' && screen !== 'complete' && screen !== 'checkin' && screen !== 'result' ? <SecondaryPage/> : null}
  </SafeAreaView>;
}

const darkColors = { bg: benchlessColors.dark.background, surface: benchlessColors.dark.surface, raised: benchlessColors.dark.surfaceRaised, selected: benchlessColors.dark.surfaceSelected, glassFallback: benchlessColors.dark.glassFallback, lime: benchlessColors.dark.accent, limeDark: benchlessColors.dark.accentStrong, text: benchlessColors.dark.text, muted: benchlessColors.dark.secondaryText, dim: benchlessColors.dark.tertiaryText, border: benchlessColors.dark.border, red: benchlessColors.dark.danger, redBg: benchlessColors.dark.dangerSurface, scrim: 'rgba(0,0,0,0.62)' };
const lightColors = { bg: benchlessColors.light.background, surface: benchlessColors.light.surface, raised: benchlessColors.light.surfaceRaised, selected: benchlessColors.light.surfaceSelected, glassFallback: benchlessColors.light.glassFallback, lime: benchlessColors.light.accent, limeDark: benchlessColors.light.accentStrong, text: benchlessColors.light.text, muted: benchlessColors.light.secondaryText, dim: benchlessColors.light.tertiaryText, border: benchlessColors.light.border, red: benchlessColors.light.danger, redBg: benchlessColors.light.dangerSurface, scrim: 'rgba(0,0,0,0.42)' };
type Palette = { [Key in keyof typeof darkColors]: string };

function styles(c: Palette) { return StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg }, header: { minHeight: designTokens.control.minimum, paddingHorizontal: designTokens.spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, activeRoot: { flex: 1 }, activeScroll: { flex: 1 }, activeScrollContent: { paddingTop: 76 }, activeGlassHeader: { position: 'absolute', top: 0, left: designTokens.spacing.md, right: designTokens.spacing.md, zIndex: 10, borderRadius: designTokens.radius.card }, activeHeader: { minHeight: 60, paddingHorizontal: designTokens.spacing.xs, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: designTokens.spacing.sm }, activeFinish: { minWidth: 56, minHeight: designTokens.control.minimum, alignItems: 'center', justifyContent: 'center' }, headerTitle: { color: c.text, fontSize: designTokens.type.bodyCompact, fontWeight: '600', flex: 1, textAlign: 'center' }, headerRight: { minWidth: 36, minHeight: designTokens.control.minimum, justifyContent: 'center', alignItems: 'flex-end' }, headerMeta: { color: c.limeDark, fontSize: designTokens.type.caption, fontWeight: '700' }, iconButton: { width: designTokens.control.minimum, height: designTokens.control.minimum, alignItems: 'center', justifyContent: 'center', borderRadius: designTokens.radius.control, backgroundColor: c.surface }, iconButtonText: { color: c.text, fontSize: 25, lineHeight: 28 }, todayDateRow: { marginTop: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, appearanceButton: { width: designTokens.control.minimum, height: designTokens.control.minimum, alignItems: 'center', justifyContent: 'center', borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, appearanceButtonText: { color: c.limeDark, fontSize: 22, lineHeight: 26 }, dateText: { color: c.muted, fontSize: designTokens.type.caption }, pageTitle: { color: c.text, fontSize: designTokens.type.title, lineHeight: designTokens.lineHeight.title, fontWeight: '700', letterSpacing: -0.7, marginTop: 1 }, pageTitleSmall: { color: c.text, fontSize: 23, lineHeight: 29, fontWeight: '700', letterSpacing: -0.5 }, subTitle: { color: c.muted, fontSize: designTokens.type.bodyCompact, lineHeight: designTokens.lineHeight.bodyCompact, marginTop: 3, marginBottom: 4 }, pageContent: { flexGrow: 1, paddingHorizontal: designTokens.spacing.lg, paddingTop: 4, paddingBottom: designTokens.spacing.md, gap: designTokens.spacing.xs },
  weekSummary: { gap: 1 }, weekSummaryHeading: { minHeight: 28, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, weekRow: { flexDirection: 'row', gap: 5, marginTop: 4 }, weekDay: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', gap: 2 }, weekDayActive: { borderColor: c.limeDark, backgroundColor: c.selected }, weekDayName: { color: c.muted, fontSize: 11 }, weekDayNumber: { color: c.text, fontSize: 12, fontWeight: '700' }, dayDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: 'transparent' }, dayDotActive: { backgroundColor: c.lime },
  spotlightSection: { gap: 9, marginTop: 2 }, spotlightHeading: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, spotlightHeadingCopy: { flex: 1, gap: 2 }, spotlightBrowse: { minHeight: designTokens.control.minimum, justifyContent: 'center', paddingHorizontal: 8 }, spotlightNote: { color: c.muted, fontSize: 12, lineHeight: 17 }, movementRow: { gap: 10, paddingRight: 20 }, movementCard: { width: 158, minHeight: 164, padding: 10, gap: 7, borderRadius: 16, overflow: 'hidden', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, movementTitle: { minHeight: 34, color: c.text, fontSize: 13, lineHeight: 17, fontWeight: '700' }, movementMeta: { color: c.muted, fontSize: 11, lineHeight: 15 }, pickEmpty: { minHeight: 52, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  phaseCard: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 17, padding: 14, gap: 7 }, cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, phaseTitle: { color: c.text, fontSize: 15, fontWeight: '700' }, phaseLineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, phaseDots: { flexDirection: 'row', gap: 4 }, dotOn: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.lime }, dotOff: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.border },
  tag: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: c.raised }, tagAccent: { backgroundColor: c.lime }, tagText: { color: c.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.2 }, tagAccentText: { color: '#172015' }, limeText: { color: c.limeDark, fontSize: 12, fontWeight: '700' }, primaryText: { color: c.text }, metaText: { color: c.muted, fontSize: 13, lineHeight: 18 }, helperNote: { color: c.dim, fontSize: 12, lineHeight: 17, marginTop: 1 },
  heroCard: { minHeight: 202, borderRadius: 19, overflow: 'hidden', backgroundColor: c.surface, justifyContent: 'flex-end' }, heroImage: { ...StyleSheet.absoluteFillObject, width: undefined, height: undefined }, heroShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.48)' }, heroContent: { padding: 14, gap: 6 }, heroTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '700' }, heroMeta: { color: '#E2E6DF', fontSize: 12, lineHeight: 17 }, heroActionRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 4 }, heroButton: { minHeight: designTokens.control.minimum, justifyContent: 'center', backgroundColor: c.lime, paddingHorizontal: 15, borderRadius: 11 }, heroButtonText: { color: '#172015', fontSize: 13, fontWeight: '800' }, heroLink: { backgroundColor: 'rgba(12,17,16,0.72)', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 11 }, heroLinkText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' }, inlineWhy: { minHeight: 51, borderRadius: 14, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }, injuryPreviewCard: { borderRadius: 17, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, padding: 14, gap: 12 }, injuryPreviewHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, injuryPreviewIcon: { width: 28, height: 28, borderRadius: 14, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden', backgroundColor: c.surface, color: c.limeDark, fontSize: 18, fontWeight: '800' }, injuryPreviewAction: { minHeight: designTokens.control.minimum, borderRadius: 11, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }, injuryPreviewActionText: { color: c.text, fontSize: 13, fontWeight: '700' }, swapIcon: { color: c.limeDark, fontSize: 19, fontWeight: '700' }, exerciseCopy: { flex: 1 }, exerciseName: { color: c.text, fontSize: 12, fontWeight: '700' }, chevron: { color: c.muted, fontSize: 23 }, upNext: { borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, padding: 13, gap: 3 }, sectionEyebrow: { color: c.muted, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  tabs: { position: 'absolute', left: designTokens.spacing.sm, right: designTokens.spacing.sm, bottom: 4, minHeight: designTokens.control.tabBar + 8, borderRadius: 24, elevation: 8, shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } }, tabsContent: { flex: 1, minHeight: designTokens.control.tabBar + 8, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingBottom: 3 }, tabScrollContent: { paddingBottom: designTokens.control.tabBar + designTokens.spacing.xl }, tabItem: { flex: 1, minHeight: designTokens.control.minimum, alignItems: 'center', justifyContent: 'center', gap: 1 }, tabIcon: { color: c.dim, fontSize: 17 }, tabLabel: { color: c.muted, fontSize: designTokens.type.caption }, tabActive: { color: c.limeDark }, simpleRow: { minHeight: 68, padding: designTokens.spacing.md, backgroundColor: c.surface, borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, gap: 5 },
  planScreen: { flexGrow: 1, justifyContent: 'space-between', gap: 20 }, planMain: { gap: 8 }, planRows: { gap: 9, marginTop: 8 }, planRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, planRowName: { color: c.text, fontSize: 16, fontWeight: '600' }, planRowAction: { color: c.limeDark, fontSize: 12, fontWeight: '600' }, planNote: { borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, padding: 16, gap: 8 }, planNoteTitle: { color: c.text, fontSize: 16, lineHeight: 21, fontWeight: '700' },
  profileScreen: { flexGrow: 1, justifyContent: 'space-between', gap: 20 }, profileDetails: { gap: 10 }, profileSettings: { gap: 9 }, profileActions: { gap: 9, paddingBottom: 4 }, progressScreen: { flexGrow: 1, justifyContent: 'space-between', gap: 20 }, progressMain: { gap: 8 }, progressFooter: { gap: 10 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 9 }, tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, changeBanner: { minHeight: 50, borderRadius: 13, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 9 }, exerciseList: { gap: 8 }, exerciseRow: { minHeight: 62, borderRadius: 14, backgroundColor: c.surface, padding: 9, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 10 }, exerciseThumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: c.raised },
  button: { minHeight: 52, borderRadius: 13, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginTop: 2 }, buttonText: { color: '#172015', fontSize: 15, fontWeight: '700' }, secondaryButton: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, secondaryButtonText: { color: c.text }, disabled: { opacity: 0.45 },
  modalScrim: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', backgroundColor: c.scrim, zIndex: 5 }, bottomSheet: { maxHeight: '78%', backgroundColor: c.bg, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 19, paddingTop: 10, paddingBottom: 21, gap: 11 }, sheetHandle: { alignSelf: 'center', width: 37, height: 4, backgroundColor: c.border, borderRadius: 3, marginBottom: 4 }, sheetTitle: { color: c.text, fontSize: 19, fontWeight: '700' }, reasonCard: { borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, padding: 12, gap: 8 }, outInRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, struckText: { color: c.dim, fontSize: 11, textDecorationLine: 'line-through' }, optionBody: { color: c.muted, fontSize: 12, lineHeight: 18 },
  detailImageWrap: { width: '100%', height: 235, borderRadius: 17, overflow: 'hidden', backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' }, detailImage: { ...StyleSheet.absoluteFillObject, width: undefined, height: undefined }, videoPlay: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.58)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }, videoPlayText: { color: '#FFFFFF', fontSize: 18, marginLeft: 3 }, demoLabel: { position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(12,17,16,0.72)', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 5 }, demoLabelText: { color: c.limeDark, fontSize: 11, fontWeight: '800' }, detailStats: { flexDirection: 'row', gap: 8 }, statCard: { flex: 1, padding: 12, borderRadius: 13, backgroundColor: c.surface, gap: 6 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metricCard: { width: '48%', minHeight: 76, padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 7 }, metricLarge: { color: c.text, fontSize: 20, fontWeight: '700' }, successMark: { alignSelf: 'center', width: 53, height: 53, borderRadius: 27, borderWidth: 1, borderColor: c.limeDark, alignItems: 'center', justifyContent: 'center', marginTop: 4, backgroundColor: c.bg }, successCheck: { color: c.limeDark, fontSize: 28 }, completedCheck: { color: c.limeDark, fontSize: 17, fontWeight: '800' },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: c.border, overflow: 'hidden' }, progressFill: { height: '100%', backgroundColor: c.lime, borderRadius: 2 }, setRows: { gap: 7, marginTop: 3 }, setRow: { minHeight: 44, paddingHorizontal: 10, borderRadius: 12, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 }, setRowActive: { borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected }, setLabel: { color: c.muted, fontSize: 12, width: 44 }, adjustRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3 }, logValues: { padding: 12, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 8 }, adjustGroup: { gap: 3 }, adjustGroupLabel: { color: c.muted, fontSize: 12, fontWeight: '600' }, adjustButton: { width: 44, height: 44, borderRadius: 10, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }, adjustText: { color: c.text, fontSize: 18 }, metricValue: { color: c.text, fontSize: 14, fontWeight: '700' }, completedText: { color: c.limeDark, fontSize: 12, fontWeight: '700' }, restBar: { minHeight: 52, paddingHorizontal: 8, borderRadius: 12, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }, restAction: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }, restTime: { color: c.text, fontSize: 16, fontWeight: '700' }, restTrack: { flex: 1, minWidth: 38, height: 4, borderRadius: 2, backgroundColor: c.border, overflow: 'hidden' }, hurtButton: { minHeight: 44, borderRadius: 11, borderWidth: 1, borderColor: c.limeDark, alignItems: 'center', justifyContent: 'center', marginTop: 2 }, hurtText: { color: c.limeDark, fontSize: 13, fontWeight: '700' }, warningCard: { borderRadius: 14, borderWidth: 1, borderColor: c.red, backgroundColor: c.redBg, padding: 12, gap: 7 }, warningTitle: { color: c.text, fontSize: 15, fontWeight: '700' },
  optionsList: { gap: 8, marginTop: 8 }, feelCard: { minHeight: 57, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 10 }, feelCardSelected: { borderColor: c.limeDark, backgroundColor: c.selected }, radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, radioSelected: { backgroundColor: c.lime, borderColor: c.lime }, radioTick: { color: '#172015', fontSize: 12, fontWeight: '900' }, painScale: { flexDirection: 'row', gap: 6, marginTop: 3 }, painNumber: { flex: 1, height: 40, borderRadius: 10, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, painNumberSelected: { backgroundColor: c.lime, borderColor: c.lime }, painNumberText: { color: c.text, fontSize: 13, fontWeight: '700' }, painNumberTextSelected: { color: '#172015' },
  safetyChoice: { flex: 1, minHeight: designTokens.control.minimum, alignItems: 'center', justifyContent: 'center', borderRadius: designTokens.radius.control, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }, safetyChoiceSelected: { borderColor: c.limeDark, backgroundColor: c.selected }, safetyChoiceDanger: { borderColor: c.red, backgroundColor: c.redBg }, safetyChoiceTextSelected: { color: c.text }, errorText: { color: c.red, fontSize: 13, lineHeight: 18 },
  pageTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, weekNav: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, planDayRow: { minHeight: 66, padding: 11, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 }, planDayToday: { borderColor: c.limeDark, backgroundColor: c.selected }, planDate: { width: 34, alignItems: 'center', gap: 1 }, planDateNumber: { color: c.text, fontSize: 16, fontWeight: '700' }, rowMuted: { opacity: 0.6 }, rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, twoActions: { flexDirection: 'row', gap: 8 }, sectionHeading: { color: c.muted, fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 0.8 }, chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 2 }, rangePills: { flexDirection: 'row', gap: 5, padding: 4, borderRadius: 14, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }, filterChip: { minHeight: 40, paddingHorizontal: 13, borderRadius: 13, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' }, filterChipSelected: { backgroundColor: c.selected, borderColor: c.limeDark }, filterChipText: { color: c.muted, fontSize: 13, fontWeight: '600' }, filterChipTextSelected: { color: c.text }, searchField: { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, paddingHorizontal: 14, color: c.text, fontSize: 15 }, inlineAction: { minWidth: 50, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, switchTrack: { width: 49, height: 30, padding: 3, borderRadius: 16, backgroundColor: c.raised, justifyContent: 'center' }, switchTrackOn: { backgroundColor: c.lime }, switchThumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.text }, switchThumbOn: { alignSelf: 'flex-end', backgroundColor: '#172015' },
  emptyState: { flexGrow: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, gap: 13 }, emptyIcon: { width: 72, height: 72, borderRadius: 22, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }, emptyIconText: { color: c.limeDark, fontSize: 32 }, emptyTitle: { color: c.text, fontSize: 22, lineHeight: 28, fontWeight: '700', textAlign: 'center' }, emptyBody: { color: c.muted, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320 }, statusBadge: { minHeight: 38, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.redBg, alignSelf: 'flex-start', justifyContent: 'center' }, offlineBanner: { minHeight: 70, padding: 13, borderRadius: 15, borderWidth: 1, borderColor: '#806137', backgroundColor: '#282318', flexDirection: 'row', alignItems: 'center', gap: 12 }, offlineIcon: { color: '#F3C77E', fontSize: 24 }, lockCard: { borderRadius: 18, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, padding: 18, alignItems: 'center', gap: 12 }, dangerText: { color: c.red, fontSize: 15, fontWeight: '700' },
  metricWide: { padding: 14, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, gap: 12 }, consistencyDots: { flexDirection: 'row', justifyContent: 'space-between' }, consistencyDay: { alignItems: 'center', gap: 5 }, consistencyCircle: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }, consistencyDone: { backgroundColor: c.lime, borderColor: c.lime }, consistencyMark: { color: '#172015', fontSize: 15, fontWeight: '800' }, chartBars: { minHeight: 126, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.border }, chartColumn: { minWidth: 26, alignItems: 'center', justifyContent: 'flex-end', gap: 6 }, chartBar: { width: 24, borderRadius: 7, backgroundColor: c.lime }, chartValue: { color: c.muted, fontSize: 11, fontWeight: '700' },
  accountHero: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 13 }, avatar: { width: 60, height: 60, borderRadius: 30, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, alignItems: 'center', justifyContent: 'center' }, avatarMark: { color: c.limeDark, fontSize: 30 }, meRow: { minHeight: 70, paddingHorizontal: 15, paddingVertical: 11, borderRadius: 15, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 }, meRowCopy: { flex: 1, gap: 3 }, meRowTitle: { color: c.text, fontSize: 16, lineHeight: 21, fontWeight: '600' }, meRowDetail: { color: c.muted, fontSize: 13, lineHeight: 18 }, meRowChevron: { color: c.dim, fontSize: 24 }, meIdentity: { minHeight: 88, padding: 15, borderRadius: 17, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 3 }, meAvatar: { width: 54, height: 54, borderRadius: 27, backgroundColor: c.selected, borderWidth: 1, borderColor: c.limeDark, alignItems: 'center', justifyContent: 'center' }, meInitials: { color: c.limeDark, fontSize: 18, fontWeight: '700' }, meIdentityCopy: { flex: 1, gap: 3 }, meName: { color: c.text, fontSize: 18, lineHeight: 23, fontWeight: '700' }, meCheck: { color: c.limeDark, fontSize: 19, fontWeight: '800' }, mePlanCard: { padding: 16, borderRadius: 17, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, gap: 7, marginTop: 4, marginBottom: 4 }, mePlanTitle: { color: c.text, fontSize: 20, lineHeight: 26, fontWeight: '700' }, mePlanDivider: { height: 1, backgroundColor: c.border, marginVertical: 4 }, trialCard: { padding: 15, borderRadius: 16, borderWidth: 1, borderColor: c.limeDark, backgroundColor: c.selected, gap: 9 }, trialSegments: { flexDirection: 'row', gap: 5 }, trialSegment: { flex: 1, height: 5, borderRadius: 3, backgroundColor: c.border }, trialSegmentOn: { backgroundColor: c.lime }, bulletList: { gap: 12, paddingHorizontal: 5 }, bulletText: { color: c.text, fontSize: 14, lineHeight: 21 }, planChoice: { minHeight: 70, padding: 13, borderRadius: 15, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 10 }, planChoiceSelected: { borderColor: c.limeDark, backgroundColor: c.selected },
  spacerFill: { height: 12 }, spacerSmall: { height: 12 }, skeletonBar: { height: 20, width: '48%', borderRadius: 10, backgroundColor: c.surface, marginTop: 18 }, skeletonTitle: { height: 36, width: '68%', borderRadius: 10, backgroundColor: c.surface }, skeletonCard: { height: 122, borderRadius: 17, backgroundColor: c.surface },
}); }
