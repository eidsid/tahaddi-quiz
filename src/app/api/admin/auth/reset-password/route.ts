import { NextResponse } from "next/server";
import {
  hashAdminPassword,
  hashAdminPasswordResetToken,
} from "@/lib/admin-auth";
import {
  deleteAdminPasswordResetsForAdmin,
  deleteAdminSessionsForAdmin,
  findAdminById,
  findAdminPasswordReset,
  insertAuditLog,
  updateAdmin,
} from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp } from "@/lib/security";
import { adminResetPasswordSchema } from "@/lib/validation";

const RESET_LIMIT_PER_15_MIN = 10;

/** Sets a new password for an owner account using a valid email reset token. */
export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(
    `admin:reset-password:${ipHash}`,
    RESET_LIMIT_PER_15_MIN,
    15 * 60
  );
  const headers: Record<string, string> = {
    ...rateLimitHeaders(limit, RESET_LIMIT_PER_15_MIN),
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

  const parsed = adminResetPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_error",
        message: "كلمة السر الجديدة لازم تكون 10 أحرف على الأقل، والرابط لازم يكون صحيح.",
      },
      { status: 400, headers }
    );
  }

  const { token, password } = parsed.data;
  const tokenHash = await hashAdminPasswordResetToken(token);
  const reset = await findAdminPasswordReset(tokenHash);
  const admin = reset ? await findAdminById(reset.adminId) : null;

  if (!reset || !admin || !admin.active || admin.role !== "owner") {
    await insertAuditLog({
      id: crypto.randomUUID(),
      adminId: admin?.id ?? null,
      actor: admin?.email ?? "invalid_reset_token",
      action: "admin.password_reset_failed",
      entityType: "admin",
      entityId: admin?.id ?? null,
      ipHash,
    });
    return NextResponse.json(
      {
        error: "invalid_reset_token",
        message: "رابط الاسترجاع غير صحيح أو منتهي. اطلب رابط جديد من صفحة الدخول.",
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
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تغيير كلمة السر.",
      },
      { status: 503, headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر تغيير كلمة السر." },
      { status: 500, headers }
    );
  }

  await deleteAdminPasswordResetsForAdmin(admin.id);
  await deleteAdminSessionsForAdmin(admin.id);
  await insertAuditLog({
    id: crypto.randomUUID(),
    adminId: admin.id,
    actor: admin.email,
    action: "admin.password_reset",
    entityType: "admin",
    entityId: admin.id,
    ipHash,
  });

  return NextResponse.json(
    { ok: true, message: "تم تغيير كلمة السر. ادخل بكلمة السر الجديدة." },
    { status: 200, headers }
  );
}
