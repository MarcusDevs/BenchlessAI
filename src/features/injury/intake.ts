import type { BodyArea, InjuryRecord, InjurySafetyAnswer, OnboardingProfile, Side, UserId } from '../../domain/models';
import { lowerBackRedFlagQuestions, redFlagQuestions, supportedBodyAreas } from '../../onboarding/content';

function recordId() {
  const part = () => Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `${part()}-${part().slice(0, 4)}-4${part().slice(0, 3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${part().slice(0, 3)}-${part()}${part().slice(0, 4)}`;
}

export { recordId as createInjuryRecordId };

export function createOnboardingInjuryRecords(
  userId: UserId,
  profile: OnboardingProfile,
  createdAt = new Date().toISOString(),
): InjuryRecord[] {
  const selected = (profile.areas.length ? profile.areas : [{ area: profile.area, side: profile.side }]).filter((item) => supportedBodyAreas.includes(item.area));
  const questions = [...redFlagQuestions, ...(selected.some((item) => item.area === 'Lower back') ? lowerBackRedFlagQuestions : [])];
  const answers: InjurySafetyAnswer[] = questions.map((question, index) => {
    const answer = profile.redFlags[index];
    return { question, answeredYes: typeof answer === 'boolean' ? answer : null };
  });
  const outcome = answers.some((item) => item.answeredYes === true) || answers.some((item) => item.answeredYes === null) ? 'stop' as const : 'clear' as const;
  return selected.map((item, index) => {
    const isPrimary = item.area === profile.area && item.side === profile.side;
    const initialPain = isPrimary && profile.painAnswered ? profile.pain : null;
    return {
      id: recordId(), userId, area: item.area as BodyArea, side: item.side as Side,
      onsetLabel: isPrimary && profile.onsetAnswered ? profile.onset : null,
      onsetDate: null,
      status: 'active',
      safetyOutcome: outcome,
      redFlagAnswers: answers,
      initialPain,
      checkIns: initialPain === null ? [] : [{
        id: `${recordId()}-intake`, createdAt, pain: initialPain, answers, outcome, note: null, source: 'onboarding',
      }],
      phaseProgress: null,
      createdAt,
      updatedAt: createdAt,
    };
  });
}
