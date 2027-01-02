import { QUESTIONS } from "@/data/questions";
import {
  getQuestionsByIdsFrom,
  selectRoundQuestionsFrom,
} from "@/data/helpers";
import { getQuestionBankVersion, loadQuestions } from "./db";
import type { CategoryId, Difficulty, Question } from "./types";

export type QuestionSource = "database" | "static";

export interface QuestionsSnapshot {
  questions: Question[];
  source: QuestionSource;
}

// Safety net only: every question write bumps the shared version in D1, so
// isolates normally refresh on the very next request.
const DATABASE_TTL_MS = 10 * 60_000;
// When D1 is unavailable, retry the bundled fallback after a short moment.
const STATIC_TTL_MS = 60_000;

let cached: {
  snapshot: QuestionsSnapshot;
  version: string | null;
  expiresAt: number;
} | null = null;

/** Clears the in-memory question cache (called after admin writes). */
export function invalidateQuestionsCache(): void {
  cached = null;
}

/**
 * Returns the question bank from D1 when the database is available,
 * otherwise falls back to the bundled static bank.
 *
 * The parsed bank stays cached in memory. Each call checks only the tiny
 * shared version row, so edits reach every isolate on the next request
 * without re-reading the whole bank.
 */
export async function getQuestionsSnapshot(): Promise<QuestionsSnapshot> {
  const now = Date.now();
  const version = await getQuestionBankVersion();

  if (cached && cached.expiresAt > now) {
    if (version !== null && cached.version === version) {
      return cached.snapshot;
    }
    if (version === null && cached.snapshot.source === "static") {
      return cached.snapshot;
    }
  }

  const dbQuestions = await loadQuestions();
  const snapshot: QuestionsSnapshot =
    dbQuestions && dbQuestions.length > 0
      ? { questions: dbQuestions, source: "database" }
      : { questions: QUESTIONS, source: "static" };
  const ttl = snapshot.source === "database" ? DATABASE_TTL_MS : STATIC_TTL_MS;
  cached = { snapshot, version, expiresAt: now + ttl };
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
