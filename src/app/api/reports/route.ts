import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { findQuestion } from "@/lib/questions-source";
import { saveQuestionReport } from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp } from "@/lib/security";
import { reportQuestionSchema } from "@/lib/validation";

const REPORT_LIMIT_PER_HOUR = 15;

export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`report:${ipHash}`, REPORT_LIMIT_PER_HOUR, 3600);

  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited", message: "تم إرسال بلاغات كثيرة مؤخراً. حاول لاحقاً." },
      { status: 429, headers: rateLimitHeaders(limit, REPORT_LIMIT_PER_HOUR) }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = reportQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const question = await findQuestion(parsed.data.questionId);
  if (!question) {
    return NextResponse.json({ error: "question_not_found" }, { status: 404 });
  }

  const reportId = crypto.randomUUID();
  const reporterHash = ipHash.slice(0, 10);

  const stored = await saveQuestionReport({
    id: reportId,
    questionId: question.id,
    reason: parsed.data.reason,
    note: parsed.data.note,
    reporterHash,
  });

  // We intentionally avoid logging raw IP addresses or PII.
  console.info(
    JSON.stringify({
      event: "question_report_received",
      reportId,
      questionId: question.id,
      reason: parsed.data.reason,
      hasNote: Boolean(parsed.data.note),
      reporterHash,
      stored,
    })
  );

  return NextResponse.json(
    {
      ok: true,
      reportId,
      stored: stored === "database",
      message: "شكراً لك! تم استلام البلاغ وسيتم مراجعته.",
    },
    {
      status: 201,
      headers: {
        ...rateLimitHeaders(limit, REPORT_LIMIT_PER_HOUR),
        "Cache-Control": "no-store",
      },
    }
  );
}
