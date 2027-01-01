import { NextResponse } from "next/server";
import { getCategoryCountsFrom } from "@/data/helpers";
import { deactivateQuestion, upsertQuestion } from "@/lib/db";
import {
  getQuestionsSnapshot,
  invalidateQuestionsCache,
} from "@/lib/questions-source";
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

  const { questions, source } = await getQuestionsSnapshot();

  return NextResponse.json(
    {
      total: questions.length,
      source,
      categoryCounts: getCategoryCountsFrom(questions),
      questions,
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

  const stored = await upsertQuestion(parsed.data);
  if (stored === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حفظ السؤال.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (stored === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حفظ السؤال في قاعدة البيانات." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    {
      ok: true,
      mode: "database",
      question: parsed.data,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(request: Request) {
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const id = new URL(request.url).searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "missing_id" }, { status: 400 });
  }

  const result = await deactivateQuestion(id);
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حذف السؤال.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (result === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حذف السؤال من قاعدة البيانات." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    { ok: true, id },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
