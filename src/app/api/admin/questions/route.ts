import { NextResponse } from "next/server";
import { getCategoryCountsFrom } from "@/data/helpers";
import { deactivateQuestion, upsertQuestion } from "@/lib/db";
import {
  findQuestion,
  getQuestionsSnapshot,
  invalidateQuestionsCache,
} from "@/lib/questions-source";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { adminQuestionSchema } from "@/lib/validation";

const QUESTION_ID_PATTERN = /^[a-z0-9_-]+$/i;

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "questions:get");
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
  const auth = await authorizeAdmin(request, "questions:post");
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

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "question.create",
      entityType: "question",
      entityId: parsed.data.id,
      details: {
        category: parsed.data.category,
        difficulty: parsed.data.difficulty,
      },
    });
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

export async function PUT(request: Request) {
  const auth = await authorizeAdmin(request, "questions:put");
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

  const existing = await findQuestion(parsed.data.id);
  if (!existing) {
    return NextResponse.json(
      { error: "not_found", message: "السؤال غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }

  const stored = await upsertQuestion(parsed.data);
  if (stored === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حفظ التعديل.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (stored === "error") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حفظ التعديل في قاعدة البيانات." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    const changed: string[] = [];
    if (existing.text !== parsed.data.text) changed.push("text");
    if (JSON.stringify(existing.options) !== JSON.stringify(parsed.data.options)) changed.push("options");
    if (existing.correctIndex !== parsed.data.correctIndex) changed.push("correctIndex");
    if (existing.explanation !== parsed.data.explanation) changed.push("explanation");
    if ((existing.hint ?? "") !== (parsed.data.hint ?? "")) changed.push("hint");
    if (existing.category !== parsed.data.category) changed.push("category");
    if (existing.difficulty !== parsed.data.difficulty) changed.push("difficulty");
    await recordAdminAction(request, auth.actor, {
      action: "question.update",
      entityType: "question",
      entityId: parsed.data.id,
      details: {
        category: parsed.data.category,
        difficulty: parsed.data.difficulty,
        changed,
      },
    });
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
  const auth = await authorizeAdmin(request, "questions:delete");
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

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "question.delete",
      entityType: "question",
      entityId: id,
    });
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    { ok: true, id },
    { status: 200, headers: auth.headers }
  );
}
