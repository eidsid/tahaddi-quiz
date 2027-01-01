import { NextResponse } from "next/server";
import { updateQuestionReportStatus } from "@/lib/db";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { adminReportUpdateSchema } from "@/lib/validation";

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
