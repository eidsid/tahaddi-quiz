import type { GameMode, LifelineId, Question, UserProgress } from "./types";

export interface LifelineMeta {
  id: LifelineId;
  name: string;
  shortLabel: string;
  description: string;
  priceCoins: number;
  dailyFreeCount: number;
}

export const LIFELINES: LifelineMeta[] = [
  {
    id: "fifty",
    name: "حذف إجابتين",
    shortLabel: "50:50",
    description: "يخفي إجابتين خطأ فوراً لتقريبك من الحل.",
    priceCoins: 10,
    dailyFreeCount: 1,
  },
  {
    id: "extraTime",
    name: "وقت إضافي",
    shortLabel: "+10 ث",
    description: "يضيف 10 ثوانٍ إضافية للسؤال الحالي.",
    priceCoins: 8,
    dailyFreeCount: 1,
  },
  {
    id: "hint",
    name: "تلميح ذكي",
    shortLabel: "تلميح",
    description: "يعرض أول حرف وعدد كلمات الإجابة الصحيحة.",
    priceCoins: 9,
    dailyFreeCount: 1,
  },
  {
    id: "skip",
    name: "تخطي السؤال",
    shortLabel: "تخطي",
    description: "ينتقل للسؤال التالي بدون خسارة قلب أو نقطة.",
    priceCoins: 12,
    dailyFreeCount: 1,
  },
  {
    id: "secondChance",
    name: "ضعف الفرص",
    shortLabel: "فرصتان",
    description: "لو أخطأت في أول محاولة، تقدر تختار مرة ثانية.",
    priceCoins: 15,
    dailyFreeCount: 1,
  },
];

export const LIFELINE_MAP: Record<LifelineId, LifelineMeta> = LIFELINES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<LifelineId, LifelineMeta>
);

export const COINS_PER_CORRECT = 1;
export const DAILY_COINS_PER_CORRECT = 50;
export const XP_PER_CORRECT = 10;

export function coinsForCorrect(mode: GameMode): number {
  return mode === "daily" ? DAILY_COINS_PER_CORRECT : COINS_PER_CORRECT;
}
export const XP_PER_LEVEL = 100;
export const MAX_ADS_PER_DAY = 3;
export const WHEEL_REWARDS = [5, 10, 15, 20, 25, 30, 40, 50] as const;

export function getTodayKey(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createDailyLifelines(): Record<LifelineId, number> {
  return {
    fifty: LIFELINE_MAP.fifty.dailyFreeCount,
    extraTime: LIFELINE_MAP.extraTime.dailyFreeCount,
    hint: LIFELINE_MAP.hint.dailyFreeCount,
    skip: LIFELINE_MAP.skip.dailyFreeCount,
    secondChance: LIFELINE_MAP.secondChance.dailyFreeCount,
  };
}

export function createChallengeLifelines(): Record<LifelineId, number> {
  return {
    fifty: 1,
    extraTime: 1,
    hint: 1,
    skip: 1,
    secondChance: 1,
  };
}

export function applyDailyRenewals(progress: UserProgress, todayKey = getTodayKey()): UserProgress {
  let next = progress;

  if (progress.lastLifelineResetDate !== todayKey) {
    next = {
      ...next,
      lastLifelineResetDate: todayKey,
      // Renew each lifeline up to at least its daily free allocation (do not wipe purchased extras)
      lifelines: {
        fifty: Math.max(progress.lifelines.fifty, LIFELINE_MAP.fifty.dailyFreeCount),
        extraTime: Math.max(progress.lifelines.extraTime, LIFELINE_MAP.extraTime.dailyFreeCount),
        hint: Math.max(progress.lifelines.hint, LIFELINE_MAP.hint.dailyFreeCount),
        skip: Math.max(progress.lifelines.skip, LIFELINE_MAP.skip.dailyFreeCount),
        secondChance: Math.max(
          progress.lifelines.secondChance,
          LIFELINE_MAP.secondChance.dailyFreeCount
        ),
      },
    };
  }

  if (next.lastAdResetDate !== todayKey) {
    next = {
      ...next,
      lastAdResetDate: todayKey,
      adsWatchedToday: 0,
    };
  }

  return next;
}

export function canPurchaseInMode(mode: GameMode): boolean {
  return mode !== "challenge";
}

export function canStartDailyQuestion(
  progress: UserProgress,
  todayKey = getTodayKey()
): boolean {
  return progress.dailyQuestionDate !== todayKey;
}

export function purchaseLifeline(
  progress: UserProgress,
  lifelineId: LifelineId
): { ok: true; progress: UserProgress } | { ok: false; reason: "insufficient_coins" } {
  const meta = LIFELINE_MAP[lifelineId];
  if (progress.coins < meta.priceCoins) {
    return { ok: false, reason: "insufficient_coins" };
  }

  return {
    ok: true,
    progress: {
      ...progress,
      coins: progress.coins - meta.priceCoins,
      lifelines: {
        ...progress.lifelines,
        [lifelineId]: (progress.lifelines[lifelineId] ?? 0) + 1,
      },
    },
  };
}

export function grantAdReward(
  progress: UserProgress,
  lifelineId: LifelineId,
  todayKey = getTodayKey(),
  maxAdsPerDay: number = MAX_ADS_PER_DAY
): { ok: true; progress: UserProgress } | { ok: false; reason: "daily_limit_reached" } {
  const renewed = applyDailyRenewals(progress, todayKey);
  const dailyCap = Math.max(0, Math.floor(maxAdsPerDay));
  if (renewed.adsWatchedToday >= dailyCap) {
    return { ok: false, reason: "daily_limit_reached" };
  }

  return {
    ok: true,
    progress: {
      ...renewed,
      adsWatchedToday: renewed.adsWatchedToday + 1,
      lifelines: {
        ...renewed.lifelines,
        [lifelineId]: (renewed.lifelines[lifelineId] ?? 0) + 1,
      },
    },
  };
}

export function buildSmartHint(question: Question): string {
  if (question.hint && question.hint.trim().length > 0) {
    return question.hint.trim();
  }
  const answer = question.options[question.correctIndex].trim();
  const words = answer.split(/\s+/).filter(Boolean);
  const firstChar = answer.charAt(0);
  const wordLabel =
    words.length === 1
      ? "كلمة واحدة"
      : words.length === 2
        ? "كلمتين"
        : `${words.length} كلمات`;
  return `الإجابة تبدأ بحرف «${firstChar}» وتتكون من ${wordLabel}.`;
}

export function getLevelInfo(xp: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  pct: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / XP_PER_LEVEL) + 1;
  const currentXp = safeXp % XP_PER_LEVEL;
  return {
    level,
    currentXp,
    nextLevelXp: XP_PER_LEVEL,
    pct: Math.round((currentXp / XP_PER_LEVEL) * 100),
  };
}

export function computeNextStreak(
  lastPlayedDate: string | null,
  currentStreak: number,
  todayKey = getTodayKey()
): number {
  if (lastPlayedDate === todayKey) {
    return Math.max(1, currentStreak);
  }
  if (!lastPlayedDate) return 1;

  const today = new Date(`${todayKey}T00:00:00Z`).getTime();
  const last = new Date(`${lastPlayedDate}T00:00:00Z`).getTime();
  const diffDays = Math.round((today - last) / 86_400_000);
  return diffDays === 1 ? currentStreak + 1 : 1;
}
