import { QUESTIONS } from "./questions";
import { getTodayKey } from "../lib/economy";
import type { CategoryId, Difficulty, PublicQuestion, Question } from "../lib/types";

export function toPublicQuestion(q: Question): PublicQuestion {
  return {
    id: q.id,
    category: q.category,
    difficulty: q.difficulty,
    text: q.text,
    options: q.options,
    ...(q.hint ? { hint: q.hint } : {}),
  };
}

export function getQuestionById(id: string): Question | undefined {
  return QUESTIONS.find((q) => q.id === id);
}

export function getQuestionsByIdsFrom(
  questions: readonly Question[],
  ids: string[]
): Question[] {
  const byId = new Map(questions.map((q) => [q.id, q]));
  return ids.map((id) => byId.get(id)).filter((q): q is Question => Boolean(q));
}

export function getQuestionsByIds(ids: string[]): Question[] {
  return getQuestionsByIdsFrom(QUESTIONS, ids);
}

export function getCategoryCountsFrom(
  questions: readonly Question[]
): Record<CategoryId, number> {
  const counts: Record<CategoryId, number> = {
    general: 0,
    geography: 0,
    science: 0,
    history: 0,
    animals: 0,
    sports: 0,
    literature: 0,
    islamic: 0,
    technology: 0,
  };
  for (const q of questions) {
    counts[q.category] += 1;
  }
  return counts;
}

export function getCategoryCounts(): Record<CategoryId, number> {
  return getCategoryCountsFrom(QUESTIONS);
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Deterministic daily question based on UTC date key */
export function getDailyQuestionFrom(
  questions: readonly Question[],
  dateKey = getTodayKey()
): Question {
  const pool = questions.length > 0 ? questions : QUESTIONS;
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}

export function getDailyQuestion(dateKey = getTodayKey()): Question {
  return getDailyQuestionFrom(QUESTIONS, dateKey);
}

export function selectRoundQuestionsFrom(
  questions: readonly Question[],
  params: {
    category: CategoryId | "all";
    difficulty: Difficulty | "mixed";
    count: number;
    seenIds?: string[];
    questionIds?: string[];
  }
): Question[] {
  const pool0 = questions.length > 0 ? questions : QUESTIONS;

  if (params.questionIds && params.questionIds.length > 0) {
    const matched = getQuestionsByIdsFrom(pool0, params.questionIds);
    if (matched.length > 0) {
      return matched.slice(0, params.count);
    }
  }

  let pool = pool0.filter((q) => {
    const matchCat = params.category === "all" || q.category === params.category;
    const matchDiff = params.difficulty === "mixed" || q.difficulty === params.difficulty;
    return matchCat && matchDiff;
  });

  if (pool.length === 0) {
    pool = pool0.filter(
      (q) => params.category === "all" || q.category === params.category
    );
  }
  if (pool.length === 0) {
    pool = [...pool0];
  }

  const seenSet = new Set(params.seenIds ?? []);
  const unseen = pool.filter((q) => !seenSet.has(q.id));
  const seen = pool.filter((q) => seenSet.has(q.id));

  const prioritized = [...shuffleArray(unseen), ...shuffleArray(seen)];
  return prioritized.slice(0, Math.min(params.count, prioritized.length));
}

export function selectRoundQuestions(params: {
  category: CategoryId | "all";
  difficulty: Difficulty | "mixed";
  count: number;
  seenIds?: string[];
  questionIds?: string[];
}): Question[] {
  return selectRoundQuestionsFrom(QUESTIONS, params);
}

export function encodeChallengeToken(payload: {
  title: string;
  questionIds: string[];
  creatorScorePct?: number;
}): string {
  const compact = JSON.stringify({
    t: payload.title.slice(0, 60),
    q: payload.questionIds.slice(0, 20),
    s: typeof payload.creatorScorePct === "number" ? payload.creatorScorePct : undefined,
  });
  if (typeof window !== "undefined") {
    const bytes = new TextEncoder().encode(compact);
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }
  return Buffer.from(compact, "utf8").toString("base64url");
}

export function decodeChallengeToken(token: string): {
  title: string;
  questionIds: string[];
  creatorScorePct?: number;
} | null {
  try {
    let jsonStr = "";
    if (typeof window !== "undefined") {
      const padded = token.replaceAll("-", "+").replaceAll("_", "/");
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      jsonStr = new TextDecoder().decode(bytes);
    } else {
      jsonStr = Buffer.from(token, "base64url").toString("utf8");
    }
    const parsed = JSON.parse(jsonStr) as { t?: unknown; q?: unknown; s?: unknown };
    if (!Array.isArray(parsed.q)) return null;
    const validIds = parsed.q.filter((id): id is string => typeof id === "string" && Boolean(getQuestionById(id)));
    if (validIds.length === 0) return null;
    return {
      title: typeof parsed.t === "string" ? parsed.t.slice(0, 60) : "تحدي صديق",
      questionIds: validIds.slice(0, 20),
      creatorScorePct:
        typeof parsed.s === "number" && parsed.s >= 0 && parsed.s <= 100
          ? Math.round(parsed.s)
          : undefined,
    };
  } catch {
    return null;
  }
}
