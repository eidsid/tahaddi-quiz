import { getCloudflareContext } from "@opennextjs/cloudflare";

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown>;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS question_reports (
    id TEXT PRIMARY KEY,
    question_id TEXT NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('wrong_answer', 'typo', 'unclear', 'duplicate', 'other')),
    note TEXT,
    reporter_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reports_open ON question_reports (status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS game_sessions (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL CHECK (mode IN ('timed', 'practice', 'survival', 'daily', 'mistakes', 'challenge')),
    question_ids TEXT NOT NULL,
    correct_count INTEGER NOT NULL CHECK (correct_count >= 0),
    total_count INTEGER NOT NULL CHECK (total_count BETWEEN 1 AND 20),
    score_pct INTEGER NOT NULL CHECK (score_pct BETWEEN 0 AND 100),
    suspicious_flag INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    completed_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_recent ON game_sessions (completed_at DESC)`,
];

let schemaReady: Promise<D1DatabaseLike | null> | null = null;

async function getDb(): Promise<D1DatabaseLike | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    const db = (env as unknown as { DB?: D1DatabaseLike }).DB;
    return db ?? null;
  } catch {
    // Not running on Cloudflare (for example next dev or unit tests).
    return null;
  }
}

async function prepareSchema(): Promise<D1DatabaseLike | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    await db.batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
    return db;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "database_schema_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

async function getDatabase(): Promise<D1DatabaseLike | null> {
  if (!schemaReady) {
    schemaReady = prepareSchema();
  }
  const db = await schemaReady;
  if (!db) {
    schemaReady = null;
  }
  return db;
}

export type DatabaseWriteResult = "database" | "log";

export interface QuestionReportInput {
  id: string;
  questionId: string;
  reason: string;
  note?: string;
  reporterHash: string;
}

export async function saveQuestionReport(input: QuestionReportInput): Promise<DatabaseWriteResult> {
  const db = await getDatabase();
  if (!db) return "log";

  try {
    await db
      .prepare(
        `INSERT INTO question_reports (id, question_id, reason, note, reporter_hash)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(input.id, input.questionId, input.reason, input.note ?? null, input.reporterHash)
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "question_report_insert_failed",
        reportId: input.id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "log";
  }
}

export interface GameSessionInput {
  id: string;
  mode: string;
  questionIds: string[];
  correctCount: number;
  totalCount: number;
  scorePct: number;
  suspicious: boolean;
  startedAt: number;
}

export async function saveGameSession(input: GameSessionInput): Promise<DatabaseWriteResult> {
  const db = await getDatabase();
  if (!db) return "log";

  try {
    const now = new Date().toISOString();
    const startedAt = new Date(input.startedAt).toISOString();
    await db
      .prepare(
        `INSERT OR IGNORE INTO game_sessions
           (id, mode, question_ids, correct_count, total_count, score_pct, suspicious_flag, started_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        input.id,
        input.mode,
        JSON.stringify(input.questionIds),
        input.correctCount,
        input.totalCount,
        input.scorePct,
        input.suspicious ? 1 : 0,
        startedAt,
        now
      )
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "game_session_insert_failed",
        sessionId: input.id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "log";
  }
}

export async function getDatabaseStatus(): Promise<"connected" | "unavailable"> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    const result = await db.prepare("SELECT 1 AS ok").all<{ ok: number }>();
    return result.results?.[0]?.ok === 1 ? "connected" : "unavailable";
  } catch {
    return "unavailable";
  }
}
