import { NextResponse } from "next/server";
import { getCategoryCounts } from "@/data/helpers";
import { QUESTIONS } from "@/data/questions";
import { verifyAdminBearerToken } from "@/lib/security";
import { adminQuestionSchema } from "@/lib/validation";

export async function GET(request: Request) {
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json(
      {
        error: "unauthorized",
        message: "يلزم تمرير رمز الإدارة الصحيح في ترويسة Authorization.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      total: QUESTIONS.length,
      categoryCounts: getCategoryCounts(),
      questions: QUESTIONS,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = adminQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  // Validates the payload strictly; persistent writes occur once PostgreSQL is connected.
  return NextResponse.json(
    {
      ok: true,
      mode: "validation_only_until_db_connected",
      question: parsed.data,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
