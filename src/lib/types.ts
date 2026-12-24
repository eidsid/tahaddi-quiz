export type CategoryId =
  | "general"
  | "geography"
  | "science"
  | "history"
  | "animals"
  | "sports"
  | "literature"
  | "islamic"
  | "technology";

export type Difficulty = "easy" | "medium" | "hard";

export type GameMode = "timed" | "practice" | "survival" | "daily" | "mistakes" | "challenge";

export type LifelineId = "fifty" | "extraTime" | "hint" | "skip" | "secondChance";

export type ThemePreference = "auto" | "light" | "dark";

export type TtsRate = "slow" | "normal" | "fast";

export type TtsReadMode = "question" | "questionAndOptions";

export interface Question {
  id: string;
  category: CategoryId;
  difficulty: Difficulty;
  text: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  hint?: string;
}

export interface PublicQuestion {
  id: string;
  category: CategoryId;
  difficulty: Difficulty;
  text: string;
  options: [string, string, string, string];
  hint?: string;
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  icon: string;
  accent: string;
}

export interface UserSettings {
  soundEnabled: boolean;
  theme: ThemePreference;
  largeText: boolean;
  ttsEnabled: boolean;
  ttsVoiceName: string;
  ttsRate: TtsRate;
  ttsReadMode: TtsReadMode;
  timerSeconds: number;
}

export interface UserProgress {
  coins: number;
  xp: number;
  gamesPlayed: number;
  totalCorrect: number;
  totalAnswered: number;
  bestScorePct: number;
  streak: number;
  lastPlayedDate: string | null;
  lifelines: Record<LifelineId, number>;
  lastLifelineResetDate: string | null;
  dailyQuestionDate: string | null;
  dailyQuestionCorrect: boolean | null;
  lastWheelSpinDate: string | null;
  adsWatchedToday: number;
  lastAdResetDate: string | null;
  mistakeIds: string[];
  seenQuestionIds: string[];
  unlockedBadges: string[];
  settings: UserSettings;
}

export interface BadgeDef {
  id: string;
  title: string;
  description: string;
  icon: string;
}

export interface ChallengePayload {
  title: string;
  questionIds: string[];
  creatorScorePct?: number;
  creatorName?: string;
  createdAt: number;
}

export interface RoundAnswerRecord {
  questionId: string;
  selectedIndex: number | null;
  isCorrect: boolean;
  timedOut: boolean;
  skipped: boolean;
  elapsedMs: number;
}

export interface SessionTokenPayload {
  sid: string;
  qids: string[];
  mode: GameMode;
  iat: number;
  exp: number;
}
