import { NextResponse } from "next/server";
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
