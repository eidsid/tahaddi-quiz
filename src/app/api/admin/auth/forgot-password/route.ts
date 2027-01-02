import { NextResponse } from "next/server";
import {
  ADMIN_PASSWORD_RESET_TTL_MS,
  generateAdminPasswordResetToken,
  hashAdminPasswordResetToken,
  hashAdminSessionToken,
} from "@/lib/admin-auth";
import {
  createAdminPasswordReset,
  deleteAdminPasswordResetsForAdmin,
  deleteExpiredAdminPasswordResets,
  findAdminByEmail,
  insertAuditLog,
} from "@/lib/db";
import { isEmailDeliveryConfigured, sendOwnerPasswordResetEmail } from "@/lib/email";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp } from "@/lib/security";
import { adminForgotPasswordSchema } from "@/lib/validation";

const FORGOT_LIMIT_PER_15_MIN = 5;
const FORGOT_EMAIL_LIMIT_PER_15_MIN = 3;

function resolveSiteOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  try {
    return new URL(request.url).origin;
  } catch {
    return "https://tahaddi.freebuff.site";
  }
}

/** Sends a one-time password reset link to an active owner account by email. */
export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const ipLimit = await checkRateLimit(
    `admin:forgot:${ipHash}`,
    FORGOT_LIMIT_PER_15_MIN,
    15 * 60
  );
  const headers: Record<string, string> = {
    ...rateLimitHeaders(ipLimit, FORGOT_LIMIT_PER_15_MIN),
    "Cache-Control": "no-store",
  };

  if (!ipLimit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers });
  }

  const parsed = adminForgotPasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", message: "اكتب بريداً إلكترونياً صحيحاً." },
      { status: 400, headers }
    );
  }

  const { email } = parsed.data;
  const emailKey = await hashAdminSessionToken(email);
  const emailLimit = await checkRateLimit(
    `admin:forgot:email:${emailKey}`,
    FORGOT_EMAIL_LIMIT_PER_15_MIN,
    15 * 60
  );
  if (!emailLimit.allowed) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers });
  }

  if (!isEmailDeliveryConfigured()) {
    return NextResponse.json(
      {
        error: "email_not_configured",
        message: "خدمة إيميل الاسترجاع غير مفعّلة حالياً. لازم يتم ضبط مفاتيح خدمة الإيميل أولاً.",
      },
      { status: 503, headers }
    );
  }

  // Always answer the same way so the endpoint does not reveal which emails exist.
  const genericMessage =
    "لو البريد ده لحساب مالك نشط، هيوصلك رابط لإعادة تعيين كلمة السر خلال دقائق. راجع صندوق الوارد والسبام.";

  const admin = await findAdminByEmail(email);
  if (!admin || !admin.active || admin.role !== "owner") {
    return NextResponse.json({ ok: true, message: genericMessage }, { status: 200, headers });
  }

  const token = generateAdminPasswordResetToken();
  const tokenHash = await hashAdminPasswordResetToken(token);
  const expiresAt = new Date(Date.now() + ADMIN_PASSWORD_RESET_TTL_MS).toISOString();

  await deleteAdminPasswordResetsForAdmin(admin.id);
  await deleteExpiredAdminPasswordResets();
  const saved = await createAdminPasswordReset({
    id: crypto.randomUUID(),
    adminId: admin.id,
    tokenHash,
    expiresAt,
  });
  if (saved !== "database") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تجهيز رابط الاسترجاع.",
      },
      { status: 503, headers }
    );
  }

  const resetUrl = `${resolveSiteOrigin(request)}/admin/reset-password?token=${encodeURIComponent(token)}`;
  const sendResult = await sendOwnerPasswordResetEmail({
    to: admin.email,
    resetUrl,
    expiresAt,
  });

  await insertAuditLog({
    id: crypto.randomUUID(),
    adminId: admin.id,
    actor: admin.email,
    action: "admin.password_reset_request",
    entityType: "admin",
    entityId: admin.id,
    details: sendResult === "sent" ? "email_sent" : `email_${sendResult}`,
    ipHash,
  });

  // Stay generic even when the provider fails, so the response never reveals the account.
  return NextResponse.json({ ok: true, message: genericMessage }, { status: 200, headers });
}
