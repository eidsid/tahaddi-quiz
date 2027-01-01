import { NextResponse } from "next/server";
import { getCategoryCountsFrom } from "@/data/helpers";
import { deactivateQuestion, upsertQuestion } from "@/lib/db";
import {
  getQuestionsSnapshot,
  invalidateQuestionsCache,
} from "@/lib/questions-source";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp, verifyAdminBearerToken } from "@/lib/security";
import { adminQuestionSchema } from "@/lib/validation";

const ADMIN_LIMIT_PER_MIN = 60;
const QUESTION_ID_PATTERN = /^[a-z0-9_-]+$/i;

function unauthorizedOrNotConfigured(
  request: Request,
  headers: Record<string, string>
) {
  if (!process.env.ADMIN_API_TOKEN?.trim()) {
    return NextResponse.json(
      { error: "admin_not_configured", message: "رمز الإدارة ADMIN_API_TOKEN غير مضبوط على الخادم." },
      { status: 503, headers }
    );
  }
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json(
      {
        error: "unauthorized",
        message: "يلزم تمرير رمز الإدارة الصحيح في ترويسة Authorization.",
      },
      { status: 401, headers }
    );
  }
  return null;
}

async function authorize(request: Request, action: string) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`admin:questions:${action}:${ipHash}`, ADMIN_LIMIT_PER_MIN, 60);
  if (!limit.allowed) {
    return {
      response: NextResponse.json(
        { error: "rate_limited" },
        { status: 429, headers: rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN) }
      ),
      headers: rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN),
    };
  }
  const headers: Record<string, string> = {
    ...rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN),
    "Cache-Control": "no-store",
  };
  const authError = unauthorizedOrNotConfigured(request, headers);
  if (authError) return { response: authError, headers };
  return { response: null, headers };
}

export async function GET(request: Request) {
  const auth = await authorize(request, "get");
  if (auth.response) return auth.response;

  const { questions, source } = await getQuestionsSnapshot();

  return NextResponse.json(
    {
      total: questions.length,
      source,
      categoryCounts: getCategoryCountsFrom(questions),
      questions,
    },
    { status: 200, headers: auth.headers }
  );
}

export async function POST(request: Request) {
  const auth = await authorize(request, "post");
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: auth.headers });
  }

  const parsed = adminQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400, headers: auth.headers }
    );
  }

  const stored = await upsertQuestion(parsed.data);
  if (stored === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حفظ السؤال.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (stored === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حفظ السؤال في قاعدة البيانات." },
      { status: 500, headers: auth.headers }
    );
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    {
      ok: true,
      mode: "database",
      question: parsed.data,
    },
    { status: 200, headers: auth.headers }
  );
}

export async function DELETE(request: Request) {
  const auth = await authorize(request, "delete");
  if (auth.response) return auth.response;

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "missing_id" }, { status: 400, headers: auth.headers });
  }
  if (!QUESTION_ID_PATTERN.test(id) || id.length > 40) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400, headers: auth.headers });
  }

  const result = await deactivateQuestion(id);
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حذف السؤال.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حذف السؤال من قاعدة البيانات." },
      { status: 500, headers: auth.headers }
    );
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    { ok: true, id },
    { status: 200, headers: auth.headers }
  );
}
