import { QUESTIONS } from "@/data/questions";
import {
  getQuestionsByIdsFrom,
  selectRoundQuestionsFrom,
} from "@/data/helpers";
import { loadQuestions } from "./db";
import type { CategoryId, Difficulty, Question } from "./types";

export type QuestionSource = "database" | "static";

export interface QuestionsSnapshot {
  questions: Question[];
  source: QuestionSource;
}

const CACHE_TTL_MS = 60_000;
let cached: { snapshot: QuestionsSnapshot; expiresAt: number } | null = null;

/** Clears the in-memory question cache (called after admin writes). */
export function invalidateQuestionsCache(): void {
  cached = null;
}

/**
 * Returns the question bank from D1 when the database is available,
 * otherwise falls back to the bundled static bank.
 */
export async function getQuestionsSnapshot(): Promise<QuestionsSnapshot> {
  if (cached && cached.expiresAt > Date.now()) {
    return cached.snapshot;
  }
  const dbQuestions = await loadQuestions();
  const snapshot: QuestionsSnapshot =
    dbQuestions && dbQuestions.length > 0
      ? { questions: dbQuestions, source: "database" }
      : { questions: QUESTIONS, source: "static" };
  cached = { snapshot, expiresAt: Date.now() + CACHE_TTL_MS };
  return snapshot;
}

export async function findQuestion(id: string): Promise<Question | undefined> {
  const { questions } = await getQuestionsSnapshot();
  return questions.find((q) => q.id === id);
}

export async function findQuestionsByIds(ids: string[]): Promise<Question[]> {
  const { questions } = await getQuestionsSnapshot();
  return getQuestionsByIdsFrom(questions, ids);
}

export async function getDailyQuestionFromSource(dateKey: string): Promise<Question> {
  const { questions } = await getQuestionsSnapshot();
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return questions[hash % questions.length];
}

export async function selectRoundQuestionsFromSource(params: {
  category: CategoryId | "all";
  difficulty: Difficulty | "mixed";
  count: number;
  seenIds?: string[];
  questionIds?: string[];
}): Promise<Question[]> {
  const { questions } = await getQuestionsSnapshot();
  return selectRoundQuestionsFrom(questions, params);
}
