import { applyDailyRenewals, createDailyLifelines, getTodayKey } from "./economy.ts";
import type { UserProgress, UserSettings } from "./types";

const STORAGE_KEY = "tahaddi_progress_v1";

export const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  theme: "auto",
  largeText: false,
  ttsEnabled: false,
  ttsVoiceName: "",
  ttsRate: "normal",
  ttsReadMode: "question",
  timerSeconds: 10,
};

function finiteNonNegativeInt(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : fallback;
}

function nullableDateKey(value: unknown): string | null {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function stringArray(value: unknown, limit: number): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string" && item.length > 0)
        .slice(-limit)
    : [];
}

export function sanitizeProgress(parsed: Partial<UserProgress>): UserProgress {
  const defaults = createDefaultProgress();
  const lifelines = parsed.lifelines && typeof parsed.lifelines === "object"
    ? parsed.lifelines
    : defaults.lifelines;
  const settings = parsed.settings && typeof parsed.settings === "object"
    ? parsed.settings
    : defaults.settings;
  const timerSeconds =
    typeof settings.timerSeconds === "number" &&
    Number.isFinite(settings.timerSeconds) &&
    settings.timerSeconds >= 5 &&
    settings.timerSeconds <= 60
      ? Math.floor(settings.timerSeconds)
      : defaults.settings.timerSeconds;

  return applyDailyRenewals({
    ...defaults,
    coins: finiteNonNegativeInt(parsed.coins, defaults.coins),
    xp: finiteNonNegativeInt(parsed.xp, defaults.xp),
    gamesPlayed: finiteNonNegativeInt(parsed.gamesPlayed, defaults.gamesPlayed),
    totalCorrect: finiteNonNegativeInt(parsed.totalCorrect, defaults.totalCorrect),
    totalAnswered: finiteNonNegativeInt(parsed.totalAnswered, defaults.totalAnswered),
    bestScorePct: Math.min(
      100,
      finiteNonNegativeInt(parsed.bestScorePct, defaults.bestScorePct)
    ),
    streak: finiteNonNegativeInt(parsed.streak, defaults.streak),
    lastPlayedDate: nullableDateKey(parsed.lastPlayedDate),
    lifelines: {
      fifty: finiteNonNegativeInt(lifelines.fifty, defaults.lifelines.fifty),
      extraTime: finiteNonNegativeInt(lifelines.extraTime, defaults.lifelines.extraTime),
      hint: finiteNonNegativeInt(lifelines.hint, defaults.lifelines.hint),
      skip: finiteNonNegativeInt(lifelines.skip, defaults.lifelines.skip),
      secondChance: finiteNonNegativeInt(
        lifelines.secondChance,
        defaults.lifelines.secondChance
      ),
    },
    lastLifelineResetDate: nullableDateKey(parsed.lastLifelineResetDate),
    dailyQuestionDate: nullableDateKey(parsed.dailyQuestionDate),
    dailyQuestionCorrect:
      typeof parsed.dailyQuestionCorrect === "boolean" ? parsed.dailyQuestionCorrect : null,
    lastWheelSpinDate: nullableDateKey(parsed.lastWheelSpinDate),
    adsWatchedToday: finiteNonNegativeInt(parsed.adsWatchedToday, defaults.adsWatchedToday),
    lastAdResetDate: nullableDateKey(parsed.lastAdResetDate),
    mistakeIds: stringArray(parsed.mistakeIds, 200),
    seenQuestionIds: stringArray(parsed.seenQuestionIds, 500),
    unlockedBadges: stringArray(parsed.unlockedBadges, 100),
    settings: {
      soundEnabled:
        typeof settings.soundEnabled === "boolean" ? settings.soundEnabled : defaults.settings.soundEnabled,
      theme:
        settings.theme === "light" || settings.theme === "dark" || settings.theme === "auto"
          ? settings.theme
          : defaults.settings.theme,
      largeText:
        typeof settings.largeText === "boolean" ? settings.largeText : defaults.settings.largeText,
      ttsEnabled:
        typeof settings.ttsEnabled === "boolean" ? settings.ttsEnabled : defaults.settings.ttsEnabled,
      ttsVoiceName:
        typeof settings.ttsVoiceName === "string" ? settings.ttsVoiceName : defaults.settings.ttsVoiceName,
      ttsRate:
        settings.ttsRate === "slow" || settings.ttsRate === "fast" || settings.ttsRate === "normal"
          ? settings.ttsRate
          : defaults.settings.ttsRate,
      ttsReadMode:
        settings.ttsReadMode === "questionAndOptions" || settings.ttsReadMode === "question"
          ? settings.ttsReadMode
          : defaults.settings.ttsReadMode,
      timerSeconds,
    },
  });
}

export function createDefaultProgress(todayKey = getTodayKey()): UserProgress {
  return {
    coins: 20,
    xp: 0,
    gamesPlayed: 0,
    totalCorrect: 0,
    totalAnswered: 0,
    bestScorePct: 0,
    streak: 0,
    lastPlayedDate: null,
    lifelines: createDailyLifelines(),
    lastLifelineResetDate: todayKey,
    dailyQuestionDate: null,
    dailyQuestionCorrect: null,
    lastWheelSpinDate: null,
    adsWatchedToday: 0,
    lastAdResetDate: todayKey,
    mistakeIds: [],
    seenQuestionIds: [],
    unlockedBadges: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadProgress(): UserProgress {
  const defaults = createDefaultProgress();
  if (typeof window === "undefined") return defaults;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return sanitizeProgress(parsed);
  } catch {
    return defaults;
  }
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetProgress(): UserProgress {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}
