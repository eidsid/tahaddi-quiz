import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_TTL_MS,
  generateAdminSessionToken,
  hashAdminPassword,
  hashAdminSessionToken,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import {
  createAdminSession,
  deleteExpiredAdminSessions,
  findAdminByEmail,
  insertAuditLog,
} from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp } from "@/lib/security";
import { adminLoginSchema } from "@/lib/validation";

const LOGIN_LIMIT_PER_MIN = 10;

// Verifies against a dummy hash when the email is unknown, so response time
// does not reveal which emails have accounts.
const dummyPasswordHash = hashAdminPassword("not-a-real-admin-password");

export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`admin:login:${ipHash}`, LOGIN_LIMIT_PER_MIN, 60);
  const headers: Record<string, string> = {
    ...rateLimitHeaders(limit, LOGIN_LIMIT_PER_MIN),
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

  const parsed = adminLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_error",
        message: "اكتب بريداً إلكترونياً صحيحاً وكلمة السر.",
      },
      { status: 400, headers }
    );
  }

  const { email, password } = parsed.data;
  const admin = await findAdminByEmail(email);
  const storedHash = admin?.passwordHash ?? (await dummyPasswordHash);
  const passwordOk = await verifyAdminPassword(password, storedHash);

  if (!admin || !admin.active || !passwordOk) {
    await insertAuditLog({
      id: crypto.randomUUID(),
      adminId: admin?.id ?? null,
      actor: email,
      action: "admin.login_failed",
      entityType: "admin",
      entityId: admin?.id ?? null,
      ipHash,
    });
    return NextResponse.json(
      { error: "invalid_credentials", message: "البريد الإلكتروني أو كلمة السر غير صحيحة." },
      { status: 401, headers }
    );
  }

  const token = generateAdminSessionToken();
  const tokenHash = await hashAdminSessionToken(token);
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS).toISOString();
  const created = await createAdminSession({
    id: crypto.randomUUID(),
    adminId: admin.id,
    tokenHash,
    expiresAt,
    ipHash,
  });
  if (created !== "database") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تسجيل الدخول.",
      },
      { status: 503, headers }
    );
  }

  await deleteExpiredAdminSessions();
  await insertAuditLog({
    id: crypto.randomUUID(),
    adminId: admin.id,
    actor: admin.email,
    action: "admin.login",
    entityType: "admin",
    entityId: admin.id,
    ipHash,
  });

  return NextResponse.json(
    {
      ok: true,
      token,
      expiresAt,
      admin: { id: admin.id, email: admin.email, name: admin.name, role: admin.role },
    },
    { status: 200, headers }
  );
}
