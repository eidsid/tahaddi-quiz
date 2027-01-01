import { getCloudflareContext } from "@opennextjs/cloudflare";
import { sanitizeSiteSettings, type SiteSettings } from "./site-settings";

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
