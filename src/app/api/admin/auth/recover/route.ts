import { NextResponse } from "next/server";
import {
  hashAdminPassword,
  hashAdminRecoveryCode,
  normalizeAdminRecoveryCode,
} from "@/lib/admin-auth";
import {
  deleteAdminRecoveryCode,
  deleteAdminSessionsForAdmin,
  findAdminByEmail,
  findAdminRecoveryCode,
  insertAuditLog,
  updateAdmin,
} from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { constantTimeEqual, extractClientIp, hashClientIp } from "@/lib/security";
import { adminRecoverSchema } from "@/lib/validation";

const RECOVER_LIMIT_PER_MIN = 10;

/** Resets an admin password with a valid one-time recovery code. */
export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`admin:recover:${ipHash}`, RECOVER_LIMIT_PER_MIN, 60);
  const headers: Record<string, string> = {
    ...rateLimitHeaders(limit, RECOVER_LIMIT_PER_MIN),
    "Cache-Control": "no-store",
  };

  if (!limit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers });
  }

  const parsed = adminRecoverSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_error",
        message: "اكتب بريداً صحيحاً وكود الاسترجاع وكلمة سر جديدة (10 أحرف على الأقل).",
      },
      { status: 400, headers }
    );
  }

  const { email, code, password } = parsed.data;
  const admin = await findAdminByEmail(email);
  const recovery = admin && admin.active ? await findAdminRecoveryCode(admin.id) : null;
  const submittedHash = await hashAdminRecoveryCode(normalizeAdminRecoveryCode(code));
  const codeOk =
    Boolean(recovery) &&
    Boolean(recovery && recovery.expiresAt > new Date().toISOString()) &&
    constantTimeEqual(submittedHash, recovery?.codeHash ?? "");

  if (!admin || !admin.active || !recovery || !codeOk) {
    await insertAuditLog({
      id: crypto.randomUUID(),
      adminId: admin?.id ?? null,
      actor: email,
      action: "admin.password_recover_failed",
      entityType: "admin",
      entityId: admin?.id ?? null,
      ipHash,
    });
    return NextResponse.json(
      {
        error: "invalid_recovery",
        message: "البريد الإلكتروني أو كود الاسترجاع غير صحيح أو منتهي.",
      },
      { status: 400, headers }
    );
  }

  const passwordHash = await hashAdminPassword(password);
  const result = await updateAdmin(admin.id, { passwordHash });
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر استرجاع كلمة السر.",
      },
      { status: 503, headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر استرجاع كلمة السر." },
      { status: 500, headers }
    );
  }

  await deleteAdminSessionsForAdmin(admin.id);
  await deleteAdminRecoveryCode(admin.id);
  await insertAuditLog({
    id: crypto.randomUUID(),
    adminId: admin.id,
    actor: admin.email,
    action: "admin.password_recovered",
    entityType: "admin",
    entityId: admin.id,
    ipHash,
  });

  return NextResponse.json(
    { ok: true, message: "تم تغيير كلمة السر. ادخل بكلمة السر الجديدة." },
    { status: 200, headers }
  );
}
