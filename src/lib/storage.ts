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
    const merged: UserProgress = {
      ...defaults,
      ...parsed,
      lifelines: {
        ...defaults.lifelines,
        ...(parsed.lifelines ?? {}),
      },
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
      },
      mistakeIds: Array.isArray(parsed.mistakeIds) ? parsed.mistakeIds.slice(-200) : [],
      seenQuestionIds: Array.isArray(parsed.seenQuestionIds)
        ? parsed.seenQuestionIds.slice(-500)
        : [],
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
    };
    return applyDailyRenewals(merged);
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
