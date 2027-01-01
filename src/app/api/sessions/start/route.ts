import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { selectRoundQuestionsFromSource } from "@/lib/questions-source";
import { toPublicQuestion } from "@/data/helpers";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp, signSessionToken } from "@/lib/security";
import { startSessionSchema } from "@/lib/validation";

const SESSION_LIMIT_PER_MIN = 30;
const SESSION_TTL_MS = 20 * 60 * 1000;

export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`session:start:${ipHash}`, SESSION_LIMIT_PER_MIN, 60);

  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited", message: "تم تجاوز عدد المحاولات المسموح به مؤقتاً." },
      { status: 429, headers: rateLimitHeaders(limit, SESSION_LIMIT_PER_MIN) }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = startSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const selected = await selectRoundQuestionsFromSource({
    category: parsed.data.category,
    difficulty: parsed.data.difficulty,
    count: parsed.data.count,
    questionIds: parsed.data.questionIds,
  });

  const now = Date.now();
  const token = signSessionToken({
    sid: crypto.randomUUID(),
    qids: selected.map((q) => q.id),
    mode: parsed.data.mode,
    iat: now,
    exp: now + SESSION_TTL_MS,
  });

  return NextResponse.json(
    {
      token,
      expiresAt: now + SESSION_TTL_MS,
      questions: selected.map(toPublicQuestion),
    },
    {
      status: 200,
      headers: {
        ...rateLimitHeaders(limit, SESSION_LIMIT_PER_MIN),
        "Cache-Control": "no-store",
      },
    }
  );
}
