import { NextResponse } from "next/server";
import { getAdminOverview } from "@/lib/db";
import { getQuestionsSnapshot } from "@/lib/questions-source";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp, verifyAdminBearerToken } from "@/lib/security";

const ADMIN_LIMIT_PER_MIN = 60;

export async function GET(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`admin:overview:${ipHash}`, ADMIN_LIMIT_PER_MIN, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN) }
    );
  }

  if (!process.env.ADMIN_API_TOKEN?.trim()) {
    return NextResponse.json(
      { error: "admin_not_configured", message: "رمز الإدارة ADMIN_API_TOKEN غير مضبوط على الخادم." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json(
      { error: "unauthorized", message: "رمز الإدارة غير صحيح." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const [overview, snapshot] = await Promise.all([getAdminOverview(), getQuestionsSnapshot()]);
  return NextResponse.json(
    {
      questionCount: snapshot.questions.length,
      questionsSource: snapshot.source,
      databaseAvailable: overview !== null,
      overview,
    },
    {
      status: 200,
      headers: {
        ...rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN),
        "Cache-Control": "no-store",
      },
    }
  );
}
