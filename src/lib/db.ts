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
  `CREATE TABLE IF NOT EXISTS question_bank_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('owner', 'admin')),
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    ip_hash TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON admin_sessions (token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions (admin_id)`,
  `CREATE TABLE IF NOT EXISTS admin_password_resets (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_admin_password_resets_token ON admin_password_resets (token_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_admin_password_resets_admin ON admin_password_resets (admin_id)`,
  `CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    admin_id TEXT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT,
    entity_id TEXT,
    details TEXT,
    ip_hash TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log (action, created_at DESC)`,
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
  await bumpQuestionBankVersion(db);
  return true;
}

/**
 * Advances the shared question bank version so every worker isolate drops its
 * in-memory snapshot on the next request. Best effort; readers also have a
 * safety TTL.
 */
async function bumpQuestionBankVersion(db: D1DatabaseLike): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO question_bank_meta (key, value, updated_at)
         VALUES ('version', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(`${Date.now()}-${crypto.randomUUID()}`, new Date().toISOString())
      .run();
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "question_bank_version_bump_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
  }
}

/** Returns the shared question bank version, "0" before the first bump, or null when D1 is unavailable. */
export async function getQuestionBankVersion(): Promise<string | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare("SELECT value FROM question_bank_meta WHERE key = 'version'")
      .all<{ value?: string }>();
    return result.results?.[0]?.value ?? "0";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "question_bank_version_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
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
    await bumpQuestionBankVersion(db);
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
    await bumpQuestionBankVersion(db);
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

export interface AdminReportsListResult {
  reports: AdminReportRow[];
  counts: {
    all: number;
    open: number;
    resolved: number;
    dismissed: number;
  };
}

/** Lists question reports with optional status filter plus counts per status. */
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

export type ReportStatus = "open" | "resolved" | "dismissed";

export type ReportStatusWriteResult = SiteSettingsWriteResult | "not_found";

export async function updateQuestionReportStatus(
  id: string,
  status: ReportStatus
): Promise<ReportStatusWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    const result = await db
      .prepare("UPDATE question_reports SET status = ? WHERE id = ?")
      .bind(status, id)
      .run();
    if (Number(result.meta?.changes ?? 0) === 0) return "not_found";
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "question_report_status_update_failed",
        reportId: id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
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
    await bumpQuestionBankVersion(db);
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

export type AdminRole = "owner" | "admin";

export interface AdminRecord {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  active: boolean;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface PublicAdmin {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AdminRow {
  id: string;
  email: string;
  name: string;
  role: string;
  active: number;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

function rowToAdmin(row: AdminRow): AdminRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role === "owner" ? "owner" : "admin",
    active: Number(row.active) === 1,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toPublicAdmin(admin: AdminRecord): PublicAdmin {
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
    active: admin.active,
    createdAt: admin.createdAt,
    updatedAt: admin.updatedAt,
  };
}

const ADMIN_COLUMNS =
  "id, email, name, role, active, password_hash, created_at, updated_at";

export type AdminWriteResult = "database" | "unavailable" | "error" | "email_exists";

export async function createAdmin(input: {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: AdminRole;
}): Promise<AdminWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    const now = new Date().toISOString();
    await db
      .prepare(
        `INSERT INTO admins (id, email, name, password_hash, role, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .bind(input.id, input.email, input.name, input.passwordHash, input.role, now, now)
      .run();
    return "database";
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    if (/unique/i.test(message)) return "email_exists";
    console.error(JSON.stringify({ event: "admin_create_failed", message }));
    return "error";
  }
}

export async function findAdminByEmail(email: string): Promise<AdminRecord | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare(`SELECT ${ADMIN_COLUMNS} FROM admins WHERE email = ?`)
      .bind(email)
      .all<AdminRow>();
    const row = result.results?.[0];
    return row ? rowToAdmin(row) : null;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function findAdminById(id: string): Promise<AdminRecord | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare(`SELECT ${ADMIN_COLUMNS} FROM admins WHERE id = ?`)
      .bind(id)
      .all<AdminRow>();
    const row = result.results?.[0];
    return row ? rowToAdmin(row) : null;
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function listAdmins(): Promise<PublicAdmin[] | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare(`SELECT ${ADMIN_COLUMNS} FROM admins ORDER BY created_at ASC`)
      .all<AdminRow>();
    return (result.results ?? []).map((row) => toPublicAdmin(rowToAdmin(row)));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admins_list_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function countActiveAdmins(): Promise<number | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare("SELECT COUNT(*) AS total FROM admins WHERE active = 1")
      .all<{ total?: number }>();
    return Number(result.results?.[0]?.total ?? 0);
  } catch {
    return null;
  }
}

export async function countActiveOwners(): Promise<number | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare("SELECT COUNT(*) AS total FROM admins WHERE active = 1 AND role = 'owner'")
      .all<{ total?: number }>();
    return Number(result.results?.[0]?.total ?? 0);
  } catch {
    return null;
  }
}

export async function updateAdmin(
  id: string,
  patch: { name?: string; role?: AdminRole; active?: boolean; passwordHash?: string }
): Promise<AdminWriteResult | "not_found"> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    values.push(patch.name);
  }
  if (patch.role !== undefined) {
    sets.push("role = ?");
    values.push(patch.role);
  }
  if (patch.active !== undefined) {
    sets.push("active = ?");
    values.push(patch.active ? 1 : 0);
  }
  if (patch.passwordHash !== undefined) {
    sets.push("password_hash = ?");
    values.push(patch.passwordHash);
  }
  if (sets.length === 0) return "database";
  sets.push("updated_at = ?");
  values.push(new Date().toISOString());
  values.push(id);
  try {
    const result = await db
      .prepare(`UPDATE admins SET ${sets.join(", ")} WHERE id = ?`)
      .bind(...values)
      .run();
    if (Number(result.meta?.changes ?? 0) === 0) return "not_found";
    return "database";
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    if (/unique/i.test(message)) return "email_exists";
    console.error(JSON.stringify({ event: "admin_update_failed", adminId: id, message }));
    return "error";
  }
}

export type AdminDeleteResult = "database" | "unavailable" | "error" | "not_found";

export async function deleteAdmin(id: string): Promise<AdminDeleteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").bind(id).run();
    const result = await db.prepare("DELETE FROM admins WHERE id = ?").bind(id).run();
    if (Number(result.meta?.changes ?? 0) === 0) return "not_found";
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_delete_failed",
        adminId: id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

export interface AdminSessionRecord {
  sessionId: string;
  adminId: string;
  email: string;
  name: string;
  role: AdminRole;
  expiresAt: string;
}

interface AdminSessionRow {
  session_id: string;
  admin_id: string;
  email: string;
  name: string;
  role: string;
  expires_at: string;
}

export async function createAdminSession(input: {
  id: string;
  adminId: string;
  tokenHash: string;
  expiresAt: string;
  ipHash: string | null;
}): Promise<AdminWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db
      .prepare(
        `INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, ip_hash)
         VALUES (?, ?, ?, ?, ?)`
      )
      .bind(input.id, input.adminId, input.tokenHash, input.expiresAt, input.ipHash)
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_create_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

/** Returns the active admin session for a token hash, or null when missing/expired. */
export async function findAdminSession(tokenHash: string): Promise<AdminSessionRecord | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const now = new Date().toISOString();
    const result = await db
      .prepare(
        `SELECT s.id AS session_id, s.admin_id, s.expires_at, a.email, a.name, a.role
         FROM admin_sessions s
         INNER JOIN admins a ON a.id = s.admin_id
         WHERE s.token_hash = ? AND s.expires_at > ? AND a.active = 1`
      )
      .bind(tokenHash, now)
      .all<AdminSessionRow>();
    const row = result.results?.[0];
    if (!row) return null;
    return {
      sessionId: row.session_id,
      adminId: row.admin_id,
      email: row.email,
      name: row.name,
      role: row.role === "owner" ? "owner" : "admin",
      expiresAt: row.expires_at,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function deleteAdminSession(tokenHash: string): Promise<void> {
  const db = await getDatabase();
  if (!db) return;
  try {
    await db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(tokenHash).run();
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_delete_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
  }
}

export async function deleteAdminSessionsForAdmin(adminId: string): Promise<void> {
  const db = await getDatabase();
  if (!db) return;
  try {
    await db.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").bind(adminId).run();
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_sessions_delete_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
  }
}

export async function deleteExpiredAdminSessions(): Promise<void> {
  const db = await getDatabase();
  if (!db) return;
  try {
    await db
      .prepare("DELETE FROM admin_sessions WHERE expires_at <= ?")
      .bind(new Date().toISOString())
      .run();
  } catch {
    // Best-effort cleanup only.
  }
}

export interface AdminPasswordResetRecord {
  id: string;
  adminId: string;
  expiresAt: string;
}

interface AdminPasswordResetRow {
  id: string;
  admin_id: string;
  expires_at: string;
}

export async function createAdminPasswordReset(input: {
  id: string;
  adminId: string;
  tokenHash: string;
  expiresAt: string;
}): Promise<AdminWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db
      .prepare(
        `INSERT INTO admin_password_resets (id, admin_id, token_hash, expires_at)
         VALUES (?, ?, ?, ?)`
      )
      .bind(input.id, input.adminId, input.tokenHash, input.expiresAt)
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_password_reset_create_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

/** Returns an unexpired reset request for the token hash, or null when missing/expired. */
export async function findAdminPasswordReset(
  tokenHash: string
): Promise<AdminPasswordResetRecord | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const result = await db
      .prepare(
        `SELECT id, admin_id, expires_at
         FROM admin_password_resets
         WHERE token_hash = ? AND expires_at > ?`
      )
      .bind(tokenHash, new Date().toISOString())
      .all<AdminPasswordResetRow>();
    const row = result.results?.[0];
    if (!row) return null;
    return { id: row.id, adminId: row.admin_id, expiresAt: row.expires_at };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_password_reset_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export async function deleteAdminPasswordResetsForAdmin(adminId: string): Promise<void> {
  const db = await getDatabase();
  if (!db) return;
  try {
    await db
      .prepare("DELETE FROM admin_password_resets WHERE admin_id = ?")
      .bind(adminId)
      .run();
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_password_reset_delete_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
  }
}

export async function deleteExpiredAdminPasswordResets(): Promise<void> {
  const db = await getDatabase();
  if (!db) return;
  try {
    await db
      .prepare("DELETE FROM admin_password_resets WHERE expires_at <= ?")
      .bind(new Date().toISOString())
      .run();
  } catch {
    // Best-effort cleanup only.
  }
}

export interface AdminSessionListItem {
  id: string;
  adminId: string;
  email: string;
  name: string;
  role: AdminRole;
  ipHash: string | null;
  createdAt: string;
  expiresAt: string;
}

interface AdminSessionListRow {
  id: string;
  admin_id: string;
  email: string;
  name: string;
  role: string;
  ip_hash: string | null;
  created_at: string;
  expires_at: string;
}

/** Active (unexpired) sessions of active admin accounts, newest first. */
export async function listActiveAdminSessions(): Promise<AdminSessionListItem[] | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const now = new Date().toISOString();
    const result = await db
      .prepare(
        `SELECT s.id, s.admin_id, s.ip_hash, s.created_at, s.expires_at, a.email, a.name, a.role
         FROM admin_sessions s
         INNER JOIN admins a ON a.id = s.admin_id
         WHERE s.expires_at > ? AND a.active = 1
         ORDER BY s.created_at DESC, s.id DESC
         LIMIT 200`
      )
      .bind(now)
      .all<AdminSessionListRow>();
    return (result.results ?? []).map((row) => ({
      id: row.id,
      adminId: row.admin_id,
      email: row.email,
      name: row.name,
      role: row.role === "owner" ? "owner" : "admin",
      ipHash: row.ip_hash ?? null,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    }));
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_sessions_list_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export type AdminSessionDeleteResult = "database" | "unavailable" | "error" | "not_found";

/** Deletes one admin session by its id, revoking its token immediately. */
export async function deleteAdminSessionById(id: string): Promise<AdminSessionDeleteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    const result = await db.prepare("DELETE FROM admin_sessions WHERE id = ?").bind(id).run();
    if (Number(result.meta?.changes ?? 0) === 0) return "not_found";
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_session_delete_by_id_failed",
        sessionId: id,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

export interface FailedAdminLoginRow {
  id: string;
  actor: string;
  ip_hash: string | null;
  created_at: string;
}

/** Recent failed admin login attempts, newest first. */
export async function listFailedAdminLogins(limit: number): Promise<FailedAdminLoginRow[] | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const capped = Math.min(Math.max(limit, 1), 100);
    const result = await db
      .prepare(
        `SELECT id, actor, ip_hash, created_at
         FROM audit_log
         WHERE action = 'admin.login_failed'
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .bind(capped)
      .all<FailedAdminLoginRow>();
    return result.results ?? [];
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "admin_failed_logins_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}

export interface AuditLogInput {
  id: string;
  adminId: string | null;
  actor: string;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  details?: string | null;
  ipHash?: string | null;
}

export interface AuditLogRow {
  id: string;
  admin_id: string | null;
  actor: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: string | null;
  ip_hash: string | null;
  created_at: string;
}

export async function insertAuditLog(input: AuditLogInput): Promise<AdminWriteResult> {
  const db = await getDatabase();
  if (!db) return "unavailable";
  try {
    await db
      .prepare(
        `INSERT INTO audit_log (id, admin_id, actor, action, entity_type, entity_id, details, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        input.id,
        input.adminId,
        input.actor,
        input.action,
        input.entityType ?? null,
        input.entityId ?? null,
        input.details ?? null,
        input.ipHash ?? null
      )
      .run();
    return "database";
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "audit_log_insert_failed",
        action: input.action,
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return "error";
  }
}

export interface AuditLogQuery {
  limit: number;
  action?: string;
  actor?: string;
  cursor?: { createdAt: string; id: string };
}

export interface AuditLogPage {
  logs: AuditLogRow[];
  hasMore: boolean;
}

export async function listAuditLogs(options: AuditLogQuery): Promise<AuditLogPage | null> {
  const db = await getDatabase();
  if (!db) return null;
  try {
    const limit = Math.min(Math.max(options.limit, 1), 100);
    const conditions: string[] = [];
    const bindings: Array<string | number> = [];
    if (options.action) {
      conditions.push("action = ?");
      bindings.push(options.action);
    }
    if (options.actor) {
      const escaped = options.actor.replace(/[\\%_]/g, (char) => `\\${char}`);
      conditions.push("actor LIKE ? ESCAPE '\\'");
      bindings.push(`%${escaped}%`);
    }
    if (options.cursor) {
      conditions.push("(created_at < ? OR (created_at = ? AND id < ?))");
      bindings.push(options.cursor.createdAt, options.cursor.createdAt, options.cursor.id);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const statement = db
      .prepare(
        `SELECT id, admin_id, actor, action, entity_type, entity_id, details, ip_hash, created_at
         FROM audit_log
         ${where}
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .bind(...bindings, limit + 1);
    const result = await statement.all<AuditLogRow>();
    const rows = result.results ?? [];
    return { logs: rows.slice(0, limit), hasMore: rows.length > limit };
  } catch (error) {
    console.error(
      JSON.stringify({
        event: "audit_log_read_failed",
        message: error instanceof Error ? error.message : "unknown_error",
      })
    );
    return null;
  }
}
