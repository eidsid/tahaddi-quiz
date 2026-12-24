import { getLevelInfo } from "./economy.ts";
import type { BadgeDef, UserProgress } from "./types";

export const BADGES: BadgeDef[] = [
  {
    id: "first_game",
    title: "البداية",
    description: "أكملت أول جولة لعب",
    icon: "Sparkles",
  },
  {
    id: "streak_3",
    title: "مواظب",
    description: "لعبت 3 أيام متتالية",
    icon: "Flame",
  },
  {
    id: "games_10",
    title: "متحدٍّ نشيط",
    description: "أكملت 10 جولات كاملة",
    icon: "Award",
  },
  {
    id: "perfect_round",
    title: "العلامة الكاملة",
    description: "حصلت على 100% في جولة",
    icon: "Crown",
  },
  {
    id: "level_3",
    title: "نجم صاعد",
    description: "وصلت إلى المستوى 3",
    icon: "Star",
  },
  {
    id: "correct_50",
    title: "موسوعة متحركة",
    description: "أجبت 50 سؤالاً بشكل صحيح",
    icon: "Brain",
  },
];

export function evaluateNewBadges(
  progress: UserProgress,
  roundScorePct: number
): string[] {
  const existing = new Set(progress.unlockedBadges);
  const newlyUnlocked: string[] = [];
  const level = getLevelInfo(progress.xp).level;

  const check = (id: string, condition: boolean) => {
    if (condition && !existing.has(id)) {
      existing.add(id);
      newlyUnlocked.push(id);
    }
  };

  check("first_game", progress.gamesPlayed >= 1);
  check("streak_3", progress.streak >= 3);
  check("games_10", progress.gamesPlayed >= 10);
  check("perfect_round", roundScorePct === 100);
  check("level_3", level >= 3);
  check("correct_50", progress.totalCorrect >= 50);

  return newlyUnlocked;
}
