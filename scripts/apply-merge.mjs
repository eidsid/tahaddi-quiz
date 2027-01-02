// One-off script used by .github/workflows/merge-branches.yml to resolve the
// merge between main and develop while keeping features from both branches.
// It runs inside a repository where `git merge --allow-unrelated-histories --no-commit`
// is in progress. It writes the chosen/merged content for each conflicted path.
import { execFileSync } from "node:child_process";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8" });

function show(ref, path) {
  return run("git", ["show", `${ref}:${path}`]);
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function patch(path, oldStr, newStr) {
  const content = readFileSync(path, "utf8");
  const count = content.split(oldStr).length - 1;
  if (count !== 1) {
    throw new Error(`Patch target not found exactly once in ${path} (found ${count})`);
  }
  writeFileSync(path, content.replace(oldStr, newStr));
}

const DEVELOP_WINS = [
  ".env.example",
  ".github/workflows/ci.yml",
  "docs/ARCHITECTURE.md",
  "package.json",
  "package-lock.json",
  "public/sw.js",
  "next.config.ts",
  "src/app/api/admin/overview/route.ts",
  "src/app/api/admin/questions/route.ts",
  "src/app/api/admin/reports/route.ts",
  "src/app/api/admin/settings/route.ts",
  "src/app/api/daily/route.ts",
  "src/app/api/health/route.ts",
  "src/app/api/packs/[category]/route.ts",
  "src/app/layout.tsx",
  "src/components/QuizApp.tsx",
  "src/components/StoreSheet.tsx",
  "src/components/admin/AdminApp.tsx",
  "src/components/admin/AdminOverviewPanel.tsx",
  "src/components/admin/AdminQuestions.tsx",
  "src/lib/db.ts",
  "src/lib/questions-source.ts",
  "src/lib/rate-limit.ts",
  "src/lib/validation.ts",
  "tests/core.test.mts",
];

const MAIN_WINS = [
  "AGENTS.md",
  "TODO.md",
  "scripts/check-roadmap.mts",
  "src/app/ads.txt/route.ts",
  "src/app/api/admin/questions/bulk/route.ts",
  "src/components/AdBanner.tsx",
  "src/components/admin/AdminReportsPanel.tsx",
  "src/lib/ads.ts",
  "src/lib/question-import.ts",
  "src/lib/roadmap.ts",
  "src/lib/site-settings.ts",
  "tests/infra.test.mts",
  "tests/roadmap.test.mts",
];

for (const path of DEVELOP_WINS) write(path, show("origin/develop", path));
for (const path of MAIN_WINS) write(path, show("origin/main", path));

// ---------- package.json: roadmap scripts ----------
patch(
  "package.json",
  `    "validate:questions": "node --experimental-strip-types scripts/validate-questions.mts"`,
  `    "validate:questions": "node --experimental-strip-types scripts/validate-questions.mts",\n    "check:roadmap": "node --experimental-strip-types scripts/check-roadmap.mts",\n    "roadmap:status": "node --experimental-strip-types scripts/check-roadmap.mts --status"`
);

// ---------- CI: roadmap gate ----------
patch(
  ".github/workflows/ci.yml",
  `      - name: Typecheck\n        run: npm run typecheck\n\n      - name: Validate question bank integrity`,
  `      - name: Typecheck\n        run: npm run typecheck\n\n      - name: Check sequential roadmap gate (TODO.md)\n        run: npm run check:roadmap\n\n      - name: Validate question bank integrity`
);

// ---------- .env.example: AdSense vars ----------
patch(
  ".env.example",
  `# Optional salt used to hash IP addresses for rate limiting / reports (never store raw IPs)\nIP_HASH_SALT=replace-with-random-salt`,
  `# Optional salt used to hash IP addresses for rate limiting / reports (never store raw IPs)\nIP_HASH_SALT=replace-with-random-salt\n\n# --- Google AdSense & Rewarded Ads (optional) ---\n# Set to "true" to enable real ads once your AdSense account & domain are approved.\nNEXT_PUBLIC_ADS_ENABLED=false\n# Your Google AdSense publisher client ID (e.g. ca-pub-1234567890123456).\n# Also used automatically by /ads.txt.\nNEXT_PUBLIC_ADSENSE_CLIENT_ID=\n# Display banner ad slot ID shown on the result screen.\nNEXT_PUBLIC_ADSENSE_RESULT_SLOT_ID=\n# Optional rewarded / store ad unit slot ID shown in the lifelines store.\nNEXT_PUBLIC_ADSENSE_REWARDED_SLOT_ID=\n`
);

// ---------- next.config.ts: ad CSP hosts ----------
patch(
  "next.config.ts",
  `const isDev = process.env.NODE_ENV !== "production";\nconst allowedDevOrigins = process.env.NEXT_DEV_ALLOWED_ORIGINS\n  ?.split(",")\n  .map((origin) => origin.trim())\n  .filter(Boolean);\n\nconst cspDirectives = [\n  "default-src 'self'",\n  \`script-src 'self' 'unsafe-inline'\${isDev ? " 'unsafe-eval'" : ""}\`,\n  "style-src 'self' 'unsafe-inline'",\n  "font-src 'self' data:",\n  "img-src 'self' data: blob:",\n  "connect-src 'self'",`,
  `const isDev = process.env.NODE_ENV !== "production";\nconst adsEnabled = process.env.NEXT_PUBLIC_ADS_ENABLED?.trim().toLowerCase() === "true";\nconst allowedDevOrigins = process.env.NEXT_DEV_ALLOWED_ORIGINS\n  ?.split(",")\n  .map((origin) => origin.trim())\n  .filter(Boolean);\n\nconst adScriptHosts = adsEnabled\n  ? " https://pagead2.googlesyndication.com https://adservice.google.com https://www.googletagservices.com https://tpc.googlesyndication.com"\n  : "";\nconst adFrameHosts = adsEnabled\n  ? " https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com"\n  : "";\nconst adConnectHosts = adsEnabled\n  ? " https://pagead2.googlesyndication.com https://adservice.google.com https://googleads.g.doubleclick.net https://ep1.adtrafficquality.google https://ep2.adtrafficquality.google"\n  : "";\nconst adImgHosts = adsEnabled\n  ? " https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com"\n  : "";\n\nconst cspDirectives = [\n  "default-src 'self'",\n  \`script-src 'self' 'unsafe-inline'\${isDev ? " 'unsafe-eval'" : ""}\${adScriptHosts}\`,\n  "style-src 'self' 'unsafe-inline'",\n  "font-src 'self' data:",\n  \`img-src 'self' data: blob:\${adImgHosts}\`,\n  \`connect-src 'self'\${adConnectHosts}\`,\n  ...(adsEnabled ? [\`frame-src 'self'\${adFrameHosts}\`] : []),`
);

// ---------- layout.tsx: AdSense script ----------
patch(
  "src/app/layout.tsx",
  `import Link from "next/link";\nimport { SiteSettingsProvider } from "@/components/SiteSettingsProvider";`,
  `import Link from "next/link";\nimport Script from "next/script";\nimport { SiteSettingsProvider } from "@/components/SiteSettingsProvider";\nimport { getAdsConfig } from "@/lib/ads";`
);
patch(
  "src/app/layout.tsx",
  `}>) {\n  return (\n    <html lang="ar" dir="rtl" suppressHydrationWarning>\n      <head>\n        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />\n      </head>\n      <body>\n        <div className="app-shell">`,
  `}>) {\n  const ads = getAdsConfig();\n  return (\n    <html lang="ar" dir="rtl" suppressHydrationWarning>\n      <head>\n        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />\n      </head>\n      <body>\n        {ads.enabled && (\n          <Script\n            id="google-adsense"\n            async\n            strategy="afterInteractive"\n            crossOrigin="anonymous"\n            src={\`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=\${encodeURIComponent(ads.clientId)}\`}\n          />\n        )}\n        <div className="app-shell">`
);

// ---------- QuizApp.tsx: result AdSense banner ----------
patch(
  "src/components/QuizApp.tsx",
  `import { QUESTIONS } from "@/data/questions";`,
  `import { QUESTIONS } from "@/data/questions";\nimport { AdBanner } from "@/components/AdBanner";\nimport { isResultBannerEnabled } from "@/lib/ads";`
);
patch(
  "src/components/QuizApp.tsx",
  `            {adsSettings.slotEnabled && (\n              <div className="safe-ad-slot" aria-label="مساحة إعلانية">\n                {adsSettings.slotUrl ? (\n                  <a\n                    href={adsSettings.slotUrl}\n                    target="_blank"\n                    rel="noopener noreferrer sponsored"\n                    className="safe-ad-link"\n                  >\n                    {adsSettings.slotText || "مساحة إعلانية"}\n                  </a>\n                ) : (\n                  <span>{adsSettings.slotText || "مساحة إعلانية"}</span>\n                )}\n              </div>\n            )}`,
  `            {adsSettings.slotEnabled &&\n              (isResultBannerEnabled() ? (\n                <AdBanner ariaLabel="مساحة إعلانية" />\n              ) : (\n                <div className="safe-ad-slot" aria-label="مساحة إعلانية">\n                  {adsSettings.slotUrl ? (\n                    <a\n                      href={adsSettings.slotUrl}\n                      target="_blank"\n                      rel="noopener noreferrer sponsored"\n                      className="safe-ad-link"\n                    >\n                      {adsSettings.slotText || "مساحة إعلانية"}\n                    </a>\n                  ) : (\n                    <span>{adsSettings.slotText || "مساحة إعلانية"}</span>\n                  )}\n                </div>\n              ))}`
);

// ---------- StoreSheet.tsx: rewarded AdSense banner ----------
patch(
  "src/components/StoreSheet.tsx",
  `import { LIFELINES } from "@/lib/economy";`,
  `import { LIFELINES } from "@/lib/economy";\nimport { getAdsConfig, isRewardedAdEnabled } from "@/lib/ads";\nimport { AdBanner } from "@/components/AdBanner";`
);
patch(
  "src/components/StoreSheet.tsx",
  `                  {adCountdown !== null ? \`\${adCountdown}ث\` : "شاهد"}\n                </button>\n              </div>\n            )}\n          </>`,
  `                  {adCountdown !== null ? \`\${adCountdown}ث\` : "شاهد"}\n                </button>\n              </div>\n            )}\n            {adsEnabled && adCountdown !== null && isRewardedAdEnabled() && (\n              <AdBanner\n                slotId={getAdsConfig().rewardedSlotId}\n                format="rectangle"\n                ariaLabel="إعلان المكافأة"\n              />\n            )}\n          </>`
);

// ---------- health route: Redis health ----------
patch(
  "src/app/api/health/route.ts",
  `import { getQuestionsSnapshot } from "@/lib/questions-source";\n\nexport async function GET() {\n  const [database, snapshot] = await Promise.all([\n    getDatabaseStatus(),\n    getQuestionsSnapshot(),\n  ]);`,
  `import { getQuestionsSnapshot } from "@/lib/questions-source";\nimport { checkRedisHealth } from "@/lib/rate-limit";\n\nexport const dynamic = "force-dynamic";\n\nexport async function GET() {\n  const [database, snapshot, redis] = await Promise.all([\n    getDatabaseStatus(),\n    getQuestionsSnapshot(),\n    checkRedisHealth(),\n  ]);`
);
patch(
  "src/app/api/health/route.ts",
  `      categoryCount: CATEGORIES.length,\n      database,\n    },`,
  `      categoryCount: CATEGORIES.length,\n      database,\n      redis,\n    },`
);

// ---------- rate-limit.ts: Redis config + health ----------
patch(
  "src/lib/rate-limit.ts",
  `export interface RateLimitResult {\n  allowed: boolean;\n  remaining: number;\n  resetAt: number;\n  source: "upstash" | "memory";\n}`,
  `export interface RateLimitResult {\n  allowed: boolean;\n  remaining: number;\n  resetAt: number;\n  source: "upstash" | "memory";\n}\n\nfunction getUpstashCredentials(): { url: string; token: string } | null {\n  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();\n  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();\n  if (!url || !token) return null;\n  return { url, token };\n}\n\nexport function isRedisConfigured(): boolean {\n  return getUpstashCredentials() !== null;\n}\n\nexport async function checkRedisHealth(): Promise<{\n  configured: boolean;\n  connected: boolean;\n  mode: "upstash" | "memory_fallback";\n  latencyMs: number | null;\n  error?: string;\n}> {\n  const creds = getUpstashCredentials();\n  if (!creds) {\n    return {\n      configured: false,\n      connected: false,\n      mode: "memory_fallback",\n      latencyMs: null,\n    };\n  }\n\n  const startedAt = Date.now();\n  try {\n    const res = await fetch(\`\${creds.url}/ping\`, {\n      headers: { Authorization: \`Bearer \${creds.token}\` },\n      cache: "no-store",\n    });\n    if (!res.ok) {\n      return {\n        configured: true,\n        connected: false,\n        mode: "memory_fallback",\n        latencyMs: Date.now() - startedAt,\n        error: \`http_\${res.status}\`,\n      };\n    }\n    return {\n      configured: true,\n      connected: true,\n      mode: "upstash",\n      latencyMs: Date.now() - startedAt,\n    };\n  } catch {\n    return {\n      configured: true,\n      connected: false,\n      mode: "memory_fallback",\n      latencyMs: Date.now() - startedAt,\n      error: "request_failed",\n    };\n  }\n}`
);

// ---------- db.ts: bulk import + reports list ----------
patch(
  "src/lib/db.ts",
  `export type ReportStatus = "open" | "resolved" | "dismissed";\n\nexport type ReportStatusWriteResult = SiteSettingsWriteResult | "not_found";`,
  `export async function bulkUpsertQuestions(\n  questions: Question[]\n): Promise<{ result: SiteSettingsWriteResult; count: number }> {\n  const db = await getDatabase();\n  if (!db) return { result: "unavailable", count: 0 };\n  if (questions.length === 0) return { result: "database", count: 0 };\n\n  const now = new Date().toISOString();\n  const UPSERT_SQL = \`INSERT INTO questions\n     (id, category, difficulty, text, options, correct_index, explanation, hint, active, updated_at)\n   VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)\n   ON CONFLICT(id) DO UPDATE SET\n     category = excluded.category,\n     difficulty = excluded.difficulty,\n     text = excluded.text,\n     options = excluded.options,\n     correct_index = excluded.correct_index,\n     explanation = excluded.explanation,\n     hint = excluded.hint,\n     active = 1,\n     updated_at = excluded.updated_at\`;\n\n  try {\n    for (let i = 0; i < questions.length; i += SEED_CHUNK_SIZE) {\n      const chunk = questions.slice(i, i + SEED_CHUNK_SIZE);\n      await db.batch(\n        chunk.map((q) =>\n          db\n            .prepare(UPSERT_SQL)\n            .bind(\n              q.id,\n              q.category,\n              q.difficulty,\n              q.text,\n              JSON.stringify(q.options),\n              q.correctIndex,\n              q.explanation,\n              q.hint ?? null,\n              now\n            )\n        )\n      );\n    }\n    await bumpQuestionBankVersion(db);\n    return { result: "database", count: questions.length };\n  } catch (error) {\n    console.error(\n      JSON.stringify({\n        event: "bulk_question_write_failed",\n        count: questions.length,\n        message: error instanceof Error ? error.message : "unknown_error",\n      })\n    );\n    return { result: "error", count: 0 };\n  }\n}\n\nexport interface AdminReportsListResult {\n  reports: AdminReportRow[];\n  counts: {\n    all: number;\n    open: number;\n    resolved: number;\n    dismissed: number;\n  };\n}\n\n/** Lists question reports with optional status filter plus counts per status. */\nexport async function listAdminReports(\n  statusFilter?: ReportStatus | "all"\n): Promise<AdminReportsListResult | null> {\n  const db = await getDatabase();\n  if (!db) return null;\n  try {\n    const useFilter = statusFilter && statusFilter !== "all";\n    const listStmt = useFilter\n      ? db\n          .prepare(\n            \`SELECT id, question_id, reason, note, status, created_at\n             FROM question_reports\n             WHERE status = ?\n             ORDER BY created_at DESC\n             LIMIT 100\`\n          )\n          .bind(statusFilter)\n      : db.prepare(\n          \`SELECT id, question_id, reason, note, status, created_at\n           FROM question_reports\n           ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, created_at DESC\n           LIMIT 100\`\n        );\n\n    const [rows, countsRows] = await Promise.all([\n      listStmt.all<AdminReportRow>(),\n      db\n        .prepare(\n          \`SELECT\n             COUNT(*) AS total,\n             SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS open,\n             SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved,\n             SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) AS dismissed\n           FROM question_reports\`\n        )\n        .all<{ total?: number; open?: number; resolved?: number; dismissed?: number }>(),\n    ]);\n\n    const c = countsRows.results?.[0];\n    return {\n      reports: rows.results ?? [],\n      counts: {\n        all: Number(c?.total ?? 0),\n        open: Number(c?.open ?? 0),\n        resolved: Number(c?.resolved ?? 0),\n        dismissed: Number(c?.dismissed ?? 0),\n      },\n    };\n  } catch (error) {\n    console.error(\n      JSON.stringify({\n        event: "admin_reports_list_failed",\n        message: error instanceof Error ? error.message : "unknown_error",\n      })\n    );\n    return null;\n  }\n}\n\nexport type ReportStatus = "open" | "resolved" | "dismissed";\n\nexport type ReportStatusWriteResult = SiteSettingsWriteResult | "not_found";`
);

// ---------- audit panel label ----------
patch(
  "src/components/admin/AdminAuditPanel.tsx",
  `  "question.delete": "حذف سؤال",`,
  `  "question.delete": "حذف سؤال",\n  "question.bulk_import": "استيراد أسئلة",`
);

// ---------- AdminApp.tsx: reports + bulk import tabs ----------
patch(
  "src/components/admin/AdminApp.tsx",
  `  KeyRound,\n  LogOut,\n  Megaphone,\n  Palette,\n  Save,\n  ShieldAlert,\n  Users,\n} from "lucide-react";`,
  `  KeyRound,\n  LogOut,\n  Megaphone,\n  MessageSquareWarning,\n  Palette,\n  Save,\n  ShieldAlert,\n  Upload,\n  Users,\n} from "lucide-react";`
);
patch(
  "src/components/admin/AdminApp.tsx",
  `import { AdminQuestions } from "./AdminQuestions";\nimport { AdminSessionsPanel } from "./AdminSessionsPanel";`,
  `import { AdminQuestions } from "./AdminQuestions";\nimport { AdminReportsPanel } from "./AdminReportsPanel";\nimport { AdminBulkImportPanel } from "./AdminBulkImportPanel";\nimport { AdminSessionsPanel } from "./AdminSessionsPanel";`
);
patch(
  "src/components/admin/AdminApp.tsx",
  `type TabId = "overview" | "themes" | "ads" | "questions" | "audit" | "sessions" | "accounts";`,
  `type TabId =\n  | "overview"\n  | "themes"\n  | "ads"\n  | "questions"\n  | "reports"\n  | "bulk"\n  | "audit"\n  | "sessions"\n  | "accounts";`
);
patch(
  "src/components/admin/AdminApp.tsx",
  `  { id: "questions", label: "الأسئلة", icon: <HelpCircle size={17} /> },\n  { id: "audit", label: "سجل التغييرات", icon: <History size={17} /> },`,
  `  { id: "questions", label: "الأسئلة", icon: <HelpCircle size={17} /> },\n  { id: "reports", label: "البلاغات", icon: <MessageSquareWarning size={17} /> },\n  { id: "bulk", label: "استيراد أسئلة", icon: <Upload size={17} /> },\n  { id: "audit", label: "سجل التغييرات", icon: <History size={17} /> },`
);
patch(
  "src/components/admin/AdminApp.tsx",
  `        {tab === "questions" && <AdminQuestions token={token} initialSearch={questionSearch} />}\n        {tab === "audit" && <AdminAuditPanel token={token} />}`,
  `        {tab === "questions" && <AdminQuestions token={token} initialSearch={questionSearch} />}\n        {tab === "reports" && (\n          <AdminReportsPanel token={token} onReportUpdated={() => void fetchOverview(token)} />\n        )}\n        {tab === "bulk" && <AdminBulkImportPanel token={token} />}\n        {tab === "audit" && <AdminAuditPanel token={token} />}`
);

// ---------- reports route: GET list + keep PATCH ----------
write(
  "src/app/api/admin/reports/route.ts",
  `import { NextResponse } from "next/server";
import { listAdminReports, updateQuestionReportStatus, type ReportStatus } from "@/lib/db";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { adminReportUpdateSchema } from "@/lib/validation";

const VALID_FILTERS = new Set<string>(["all", "open", "resolved", "dismissed"]);

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "reports:get");
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const rawStatus = url.searchParams.get("status")?.trim() || "all";
  const statusFilter: ReportStatus | "all" = VALID_FILTERS.has(rawStatus)
    ? (rawStatus as ReportStatus | "all")
    : "all";

  const data = await listAdminReports(statusFilter);
  if (!data) {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحميل البلاغات.",
      },
      { status: 503, headers: auth.headers }
    );
  }

  return NextResponse.json(
    {
      connected: true,
      reports: data.reports,
      counts: data.counts,
    },
    { status: 200, headers: auth.headers }
  );
}

export async function PATCH(request: Request) {
  const auth = await authorizeAdmin(request, "reports:patch");
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: auth.headers });
  }

  const parsed = adminReportUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", message: "بيانات البلاغ غير صحيحة." },
      { status: 400, headers: auth.headers }
    );
  }

  const { id, status } = parsed.data;
  const result = await updateQuestionReportStatus(id, status);
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحديث البلاغ.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result === "not_found") {
    return NextResponse.json(
      { error: "not_found", message: "البلاغ غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }
  if (result === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر تحديث حالة البلاغ." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "report.update",
      entityType: "report",
      entityId: id,
      details: { status },
    });
  }

  return NextResponse.json({ ok: true, id, status }, { status: 200, headers: auth.headers });
}
`
);

// ---------- bulk import route: admin guard + audit ----------
write(
  "src/app/api/admin/questions/bulk/route.ts",
  `import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { bulkUpsertQuestions } from "@/lib/db";
import { invalidateQuestionsCache } from "@/lib/questions-source";
import { adminQuestionSchema } from "@/lib/validation";

const bulkImportSchema = z.object({
  questions: z.array(adminQuestionSchema).min(1).max(500),
});

export async function POST(request: Request) {
  const auth = await authorizeAdmin(request, "questions:bulk");
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: auth.headers });
  }

  const parsed = bulkImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400, headers: auth.headers }
    );
  }

  const { result, count } = await bulkUpsertQuestions(parsed.data.questions);
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حفظ الأسئلة.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حفظ دفعة الأسئلة في قاعدة البيانات." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "question.bulk_import",
      entityType: "question",
      entityId: "bulk",
      details: { count },
    });
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    {
      ok: true,
      imported: count,
    },
    { status: 201, headers: auth.headers }
  );
}
`
);

// ---------- bulk import panel ----------
write(
  "src/components/admin/AdminBulkImportPanel.tsx",
  `"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Upload } from "lucide-react";
import type { Question } from "@/lib/types";
import { parseBulkQuestions, type BulkImportParseResult } from "@/lib/question-import";

export function AdminBulkImportPanel({ token }: { token: string }) {
  const [items, setItems] = useState<Question[]>([]);
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<BulkImportParseResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackKind, setFeedbackKind] = useState<"ok" | "error">("ok");

  const loadQuestions = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch("/api/admin/questions", {
        headers: { Authorization: \`Bearer \${token}\` },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { questions?: Question[] };
        if (Array.isArray(data?.questions)) setItems(data.questions);
      }
    } catch {
      // Existing questions are optional for duplicate detection.
    }
  }, [token]);

  useEffect(() => {
    queueMicrotask(() => void loadQuestions());
  }, [loadQuestions]);

  const existingIds = useMemo(() => new Set(items.map((q) => q.id.toLowerCase())), [items]);
  const existingTexts = useMemo(
    () => new Set(items.map((q) => q.text.replace(/\\s+/g, " ").trim())),
    [items]
  );

  const handlePreview = () => {
    setFeedback(null);
    setPreview(parseBulkQuestions(raw, existingIds, existingTexts));
  };

  const handleImport = async () => {
    if (!preview || preview.validQuestions.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/questions/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: \`Bearer \${token}\`,
        },
        body: JSON.stringify({ questions: preview.validQuestions }),
      });
      const data = (await res.json().catch(() => null)) as {
        imported?: number;
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedbackKind("error");
        setFeedback(data?.message || "تعذر حفظ الأسئلة في قاعدة البيانات.");
        return;
      }
      setFeedbackKind("ok");
      setFeedback(
        \`تم استيراد وحفظ \${data?.imported ?? preview.validQuestions.length} سؤالاً بنجاح وأصبحت ظاهرة في الموقع.\`
      );
      setRaw("");
      setPreview(null);
      await loadQuestions();
    } catch {
      setFeedbackKind("error");
      setFeedback("تعذر الاتصال بالخادم. جرّب مرة أخرى.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="admin-panel" aria-label="استيراد أسئلة">
      <div className="section-heading" style={{ flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 className="admin-panel-title" style={{ margin: 0 }}>
            استيراد أسئلة
          </h2>
          <span>
            الصق أسئلة بصيغة JSON أو CSV، راجع المعاينة، ثم احفظها دفعة واحدة في قاعدة البيانات.
          </span>
        </div>
      </div>

      <p className="admin-note" style={{ marginTop: 12 }}>
        صيغة CSV: <code dir="ltr">id,category,difficulty,text,opt1,opt2,opt3,opt4,correctIndex,explanation[,hint]</code>
      </p>

      <textarea
        id="bulk-import-input"
        className="form-input"
        rows={8}
        dir="ltr"
        placeholder='[{"id":"gen-99","category":"general",...}] أو صفوف CSV'
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          setPreview(null);
        }}
        style={{ width: "100%", marginTop: 10, fontFamily: "monospace" }}
      />

      <div className="btn-row" style={{ marginTop: 10 }}>
        <button
          type="button"
          id="bulk-import-preview"
          className="btn btn-secondary btn-sm"
          onClick={handlePreview}
          disabled={saving || raw.trim().length === 0}
        >
          معاينة
        </button>
        <button
          type="button"
          id="bulk-import-save"
          className="btn btn-primary btn-sm"
          onClick={() => void handleImport()}
          disabled={saving || !preview || preview.validQuestions.length === 0}
        >
          <Upload size={16} />
          {saving
            ? "جاري الحفظ..."
            : \`حفظ \${preview?.validQuestions.length ?? 0} سؤال في قاعدة البيانات\`}
        </button>
      </div>

      {feedback && (
        <p
          style={{
            margin: "12px 0",
            fontWeight: 700,
            color: feedbackKind === "ok" ? "var(--primary)" : "var(--danger)",
          }}
        >
          {feedback}
        </p>
      )}

      {preview && (
        <div id="bulk-import-preview-result" style={{ marginTop: 12 }}>
          <p className="admin-note">
            المعاينة ({preview.format.toUpperCase()}): صالح للحفظ: {preview.validQuestions.length} • أخطاء:{" "}
            {preview.errors.length}
          </p>
          {preview.errors.slice(0, 8).map((err, idx) => (
            <p key={idx} style={{ margin: "4px 0", color: "var(--danger)", fontSize: "0.84rem" }}>
              صف {err.row}: {err.reason}
            </p>
          ))}
          {preview.errors.length > 8 && (
            <p className="admin-note">...و {preview.errors.length - 8} أخطاء أخرى</p>
          )}
        </div>
      )}
    </section>
  );
}
`
);

console.log("Merge resolution applied.");
