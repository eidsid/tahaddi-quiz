import { NextResponse } from "next/server";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { deleteAdminSessionById } from "@/lib/db";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeAdmin(request, "sessions:delete", { ownerOnly: true });
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const isCurrent = auth.actor?.sessionId === id;
  const result = await deleteAdminSessionById(id);

  if (result === "not_found") {
    return NextResponse.json(
      { error: "not_found", message: "الجلسة غير موجودة أو انتهت بالفعل." },
      { status: 404, headers: auth.headers }
    );
  }
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر إنهاء الجلسة.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر إنهاء الجلسة." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "admin.session_revoke",
      entityType: "admin_session",
      entityId: id,
      details: { current: isCurrent },
    });
  }

  return NextResponse.json({ ok: true, id }, { status: 200, headers: auth.headers });
}
