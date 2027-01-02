import { getCloudflareContext } from "@opennextjs/cloudflare";
import { QUESTIONS } from "@/data/questions";
import { sanitizeSiteSettings, type SiteSettings } from "./site-settings";
import type { Question } from "./types";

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
  `CREATE TABLE IF NOT EXISTS site_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS questions (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    text TEXT NOT NULL,
    options TEXT NOT NULL,
    correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
    explanation TEXT NOT NULL,
    hint TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_questions_active ON questions (active, category)`,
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

export type SiteSettingsWriteResult = "database" | "unavailable" | "error";

/** Returns the stored settings JSON, or null when nothing is stored / DB is unavailable. */
export async function loadSiteSettings(): Promise<SiteSettings | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare("SELECT value FROM site_settings WHERE key = ?")
      .bind("site")
      .all<{ value?: string }>();
    const raw = result.results?.[0]?.value;
    if (!raw) return null;
    return sanitizeSiteSettings(JSON.parse(raw));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "site_settings_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function storeSiteSettings(settings: SiteSettings): Promise<SiteSettingsWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db
      .prepare(
        `INSERT INTO site_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind("site", JSON.stringify(settings), new Date().toISOString())
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "site_settings_write_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

export interface AdminReportRow {
  id: string;
  question_id: string;
  reason: string;
  note: string | null;
  status: string;
  created_at: string;
}

export interface AdminOverview {
  reports: AdminReportRow[];
  openReports: number;
  totalReports: number;
  totalSessions: number;
  suspiciousSessions: number;
  dailySessions: number;
}

/** Aggregated stats and the latest reports for the admin dashboard. */
export async function getAdminOverview(): Promise<AdminOverview | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const reports = await db
      .prepare(
        `SELECT id, question_id, reason, note, status, created_at
         FROM question_reports
         ORDER BY created_at DESC
         LIMIT 50`
      )
      .all<AdminReportRow>();
    const reportCounts = await db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open
         FROM question_reports`
      )
      .all<{ total?: number; open?: number }>();
    const sessions = await db
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN suspicious_flag = 1 THEN 1 ELSE 0 END) AS suspicious,
                SUM(CASE WHEN mode = 'daily' THEN 1 ELSE 0 END) AS daily
         FROM game_sessions`
      )
      .all<{ total?: number; suspicious?: number; daily?: number }>();

    const reportRow = reportCounts.results?.[0];
    const sessionRow = sessions.results?.[0];
    return {
      reports: reports.results ?? [],
      totalReports: Number(reportRow?.total ?? 0),
      openReports: Number(reportRow?.open ?? 0),
      totalSessions: Number(sessionRow?.total ?? 0),
      suspiciousSessions: Number(sessionRow?.suspicious ?? 0),
      dailySessions: Number(sessionRow?.daily ?? 0),
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_overview_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

interface QuestionRow {
  id: string;
  category: string;
  difficulty: string;
  text: string;
  options: string;
  correct_index: number;
  explanation: string;
  hint: string | null;
}

function parseQuestionRow(row: QuestionRow): Question | null {
  try {
    const options = JSON.parse(row.options) as unknown;
    if (
      !Array.isArray(options) ||
      options.length !== 4 ||
      options.some((option) => typeof option !== "string")
    ) {
      return null;
    }
    if (!Number.isInteger(row.correct_index) || row.correct_index < 0 || row.correct_index > 3) {
      return null;
    }
    return {
      id: row.id,
      category: row.category as Question["category"],
      difficulty: row.difficulty as Question["difficulty"],
      text: row.text,
      options: options as [string, string, string, string],
      correctIndex: row.correct_index as Question["correctIndex"],
      explanation: row.explanation,
      ...(row.hint ? { hint: row.hint } : {}),
    };
  } catch {
    return null;
  }
}

const QUESTION_INSERT_SQL = `INSERT OR IGNORE INTO questions
    (id, category, difficulty, text, options, correct_index, explanation, hint)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

const SEED_CHUNK_SIZE = 40;

async function seedQuestionsIfNeeded(db: D1DatabaseLike): Promise<boolean> {
  const countResult = await db
    .prepare("SELECT COUNT(*) AS total FROM questions")
    .all<{ total?: number }>();
  const total = Number(countResult.results?.[0]?.total ?? 0);
  if (total > 0) return true;

  for (let i = 0; i < QUESTIONS.length; i += SEED_CHUNK_SIZE) {
    const chunk = QUESTIONS.slice(i, i + SEED_CHUNK_SIZE);
    await db.batch(
      chunk.map((q) =>
        db
          .prepare(QUESTION_INSERT_SQL)
          .bind(
            q.id,
            q.category,
            q.difficulty,
            q.text,
            JSON.stringify(q.options),
            q.correctIndex,
            q.explanation,
            q.hint ?? null
          )
      )
    );
  }
  console.info(JSON.stringify({ event: "questions_seeded", count: QUESTIONS.length }));
  return true;
}

let questionsSeedPromise: Promise<boolean> | null = null;

/** Loads active questions from D1 (seeding the table from the bundled bank once). */
export async function loadQuestions(): Promise<Question[] | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    if (!questionsSeedPromise) {
      questionsSeedPromise = seedQuestionsIfNeeded(db).catch((error) => {
        console.error(
          JSON.stringify({
            event: "questions_seed_failed",
            message: error instanceof Error ? error.message : "unknown_error",
          })
        );
        return false;
      });
    }
    const seeded = await questionsSeedPromise;
    if (!seeded) {
      questionsSeedPromise = null;
      return null;
    }
    const result = await db
      .prepare(
        `SELECT id, category, difficulty, text, options, correct_index, explanation, hint
         FROM questions
         WHERE active = 1
         ORDER BY rowid ASC`
      )
      .all<QuestionRow>();
    const rows = result.results ?? [];
    return rows.map(parseQuestionRow).filter((q): q is Question => q !== null);
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "questions_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function upsertQuestion(question: Question): Promise<SiteSettingsWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db
      .prepare(
        `INSERT INTO questions
           (id, category, difficulty, text, options, correct_index, explanation, hint, active, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
         ON CONFLICT(id) DO UPDATE SET
           category = excluded.category,
           difficulty = excluded.difficulty,
           text = excluded.text,
           options = excluded.options,
           correct_index = excluded.correct_index,
           explanation = excluded.explanation,
           hint = excluded.hint,
           active = 1,
           updated_at = excluded.updated_at`
      )
      .bind(
        question.id,
        question.category,
        question.difficulty,
        question.text,
        JSON.stringify(question.options),
        question.correctIndex,
        question.explanation,
        question.hint ?? null,
        new Date().toISOString()
      )
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "question_write_failed",
        questionId: question.id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

export async function bulkUpsertQuestions(
  questions: Question[]
): Promise<{ result: SiteSettingsWriteResult; count: number }> {
  const db = await getDatabase();
  if (!db) return { result: "unavailable", count: 0 };
  if (questions.length === 0) return { result: "database", count: 0 };

  const now = new Date().toISOString();
  const UPSERT_SQL = `INSERT INTO questions
     (id, category, difficulty, text, options, correct_index, explanation, hint, active, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
   ON CONFLICT(id) DO UPDATE SET
     category = excluded.category,
     difficulty = excluded.difficulty,
     text = excluded.text,
     options = excluded.options,
     correct_index = excluded.correct_index,
     explanation = excluded.explanation,
     hint = excluded.hint,
     active = 1,
     updated_at = excluded.updated_at`;

  try {
    for (let i = 0; i < questions.length; i += SEED_CHUNK_SIZE) {
      const chunk = questions.slice(i, i + SEED_CHUNK_SIZE);
      await db.batch(
        chunk.map((q) =>
          db
            .prepare(UPSERT_SQL)
            .bind(
              q.id,
              q.category,
              q.difficulty,
              q.text,
              JSON.stringify(q.options),
              q.correctIndex,
              q.explanation,
              q.hint ?? null,
              now
            )
        )
      );
    }
    return { result: "database", count: questions.length };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "bulk_question_write_failed",
        count: questions.length,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return { result: "error", count: 0 };
  }
}

export async function deactivateQuestion(id: string): Promise<SiteSettingsWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db
      .prepare("UPDATE questions SET active = 0, updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), id)
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "question_deactivate_failed",
        questionId: id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

export type ReportStatus = "open" | "resolved" | "dismissed";

export interface AdminReportsListResult {
  reports: AdminReportRow[];
  counts: {
    all: number;
    open: number;
    resolved: number;
    dismissed: number;
  };
}

export async function listAdminReports(
  statusFilter?: ReportStatus | "all"
): Promise<AdminReportsListResult | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const useFilter = statusFilter && statusFilter !== "all";
    const listStmt = useFilter
      ? db
          .prepare(
            `SELECT id, question_id, reason, note, status, created_at
             FROM question_reports
             WHERE status = ?
             ORDER BY created_at DESC
             LIMIT 100`
          )
          .bind(statusFilter)
      : db.prepare(
          `SELECT id, question_id, reason, note, status, created_at
           FROM question_reports
           ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created_at DESC
           LIMIT 100`
        );

    const [rows, countsRows] = await Promise.all([
      listStmt.all<AdminReportRow>(),
      db
        .prepare(
          `SELECT
             COUNT(*) AS total,
             SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,
             SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
             SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) AS dismissed
           FROM question_reports`
        )
        .all<{ total?: number; open?: number; resolved?: number; dismissed?: number }>(),
    ]);

    const c = countsRows.results?.[0];
    return {
      reports: rows.results ?? [],
      counts: {
        all: Number(c?.total ?? 0),
        open: Number(c?.open ?? 0),
        resolved: Number(c?.resolved ?? 0),
        dismissed: Number(c?.dismissed ?? 0),
      },
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_reports_list_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function updateQuestionReportStatus(
  id: string,
  status: ReportStatus
): Promise<{ result: SiteSettingsWriteResult; updated: boolean }> {
  const db = await getDatabase();
  if (!db) return { result: "unavailable", updated: false };
  try {
    const res = await db
      .prepare("UPDATE question_reports SET status = ? WHERE id = ?")
      .bind(status, id)
      .run();
    const changes = Number(res.meta?.changes ?? 0);
    return { result: "database", updated: changes > 0 };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_report_update_failed",
        reportId: id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return { result: "error", updated: false };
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
