import { NextResponse } from "next/server";
import {
  ADMIN_RECOVERY_CODE_TTL_MS,
  generateAdminRecoveryCode,
  hashAdminRecoveryCode,
} from "@/lib/admin-auth";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { findAdminById, setAdminRecoveryCode } from "@/lib/db";

/** Owner-only: creates a new one-time recovery code for an admin account. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeAdmin(request, "accounts:recovery-code", {
    ownerOnly: true,
    limitPerMinute: 20,
  });
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const target = await findAdminById(id);
  if (!target) {
    return NextResponse.json(
      { error: "not_found", message: "حساب الإدارة غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }
  if (!target.active) {
    return NextResponse.json(
      { error: "account_inactive", message: "الحساب معطّل. فعّله أولاً قبل إنشاء كود استرجاع." },
      { status: 400, headers: auth.headers }
    );
  }

  const code = generateAdminRecoveryCode();
  const codeHash = await hashAdminRecoveryCode(code);
  const expiresAt = new Date(Date.now() + ADMIN_RECOVERY_CODE_TTL_MS).toISOString();
  const result = await setAdminRecoveryCode({ adminId: target.id, codeHash, expiresAt });

  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر إنشاء كود الاسترجاع.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر إنشاء كود الاسترجاع." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "admin.recovery_code_create",
      entityType: "admin",
      entityId: target.id,
      details: { email: target.email, expiresAt },
    });
  }

  return NextResponse.json({ ok: true, code, expiresAt }, { status: 200, headers: auth.headers });
}
