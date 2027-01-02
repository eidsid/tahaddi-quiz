import { NextResponse } from "next/server";
import { z } from "zod";
import { bulkUpsertQuestions } from "@/lib/db";
import { invalidateQuestionsCache } from "@/lib/questions-source";
import { verifyAdminBearerToken } from "@/lib/security";
import { adminQuestionSchema } from "@/lib/validation";

const bulkImportSchema = z.object({
  questions: z.array(adminQuestionSchema).min(1).max(500),
});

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

  const parsed = bulkImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { result, count } = await bulkUpsertQuestions(parsed.data.questions);
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (result === "error") {
    return NextResponse.json(
      { error: "write_failed", message: "تعذر حفظ دفعة الأسئلة في قاعدة البيانات." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  invalidateQuestionsCache();
  return NextResponse.json(
    {
      ok: true,
      imported: count,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
