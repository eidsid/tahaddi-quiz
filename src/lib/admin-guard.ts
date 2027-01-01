import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitHeaders } from "./rate-limit";
import { extractClientIp, hashClientIp, verifyAdminBearerToken } from "./security";
import { getBearerToken, hashAdminSessionToken } from "./admin-auth";
import {
  countActiveAdmins,
  findAdminSession,
  insertAuditLog,
  type AdminRole,
} from "./db";

export interface AdminActor {
  /** Null when the legacy ADMIN_API_TOKEN is used. */
  adminId: string | null;
  email: string;
  name: string;
  role: AdminRole;
  source: "token" | "session";
  sessionId: string | null;
}

export interface AdminAuthResult {
  response: NextResponse | null;
  actor: AdminActor | null;
  headers: Record<string, string>;
}

/** Accepts either a valid admin session token or the legacy ADMIN_API_TOKEN. */
export async function resolveAdminActor(request: Request): Promise<AdminActor | null> {
  if (verifyAdminBearerToken(request)) {
    return {
      adminId: null,
      email: "ADMIN_API_TOKEN",
      name: "رمز الإدارة",
      role: "owner",
      source: "token",
      sessionId: null,
    };
  }
  const bearer = getBearerToken(request);
  if (!bearer) return null;
  const tokenHash = await hashAdminSessionToken(bearer);
  const session = await findAdminSession(tokenHash);
  if (!session) return null;
  return {
    adminId: session.adminId,
    email: session.email,
    name: session.name,
    role: session.role,
    source: "session",
    sessionId: session.sessionId,
  };
}

export async function authorizeAdmin(
  request: Request,
  action: string,
  options: { ownerOnly?: boolean; limitPerMinute?: number } = {}
): Promise<AdminAuthResult> {
  const ipHash = hashClientIp(extractClientIp(request));
  const limitPerMinute = options.limitPerMinute ?? 60;
  const limit = await checkRateLimit(`admin:${action}:${ipHash}`, limitPerMinute, 60);
  const headers: Record<string, string> = {
    ...rateLimitHeaders(limit, limitPerMinute),
    "Cache-Control": "no-store",
  };

  if (!limit.allowed) {
    return {
      response: NextResponse.json({ error: "rate_limited" }, { status: 429, headers }),
      actor: null,
      headers,
    };
  }

  const actor = await resolveAdminActor(request);
  if (!actor) {
    const configured = Boolean(process.env.ADMIN_API_TOKEN?.trim());
    const activeAdmins = configured ? 1 : await countActiveAdmins();
    if (!configured && !activeAdmins) {
      return {
        response: NextResponse.json(
          {
            error: "admin_not_configured",
            message: "لا يوجد حساب إدارة ولا رمز ADMIN_API_TOKEN مضبوط على الخادم.",
          },
          { status: 503, headers }
        ),
        actor: null,
        headers,
      };
    }
    return {
      response: NextResponse.json(
        { error: "unauthorized", message: "يلزم تسجيل الدخول بحساب إدارة أو تمرير رمز الإدارة الصحيح." },
        { status: 401, headers }
      ),
      actor: null,
      headers,
    };
  }

  if (options.ownerOnly && actor.role !== "owner") {
    return {
      response: NextResponse.json(
        { error: "forbidden", message: "هذه العملية متاحة لمالك الحساب فقط." },
        { status: 403, headers }
      ),
      actor: null,
      headers,
    };
  }

  return { response: null, actor, headers };
}

/** Writes an entry to the admin audit log. Never throws. */
export async function recordAdminAction(
  request: Request,
  actor: AdminActor,
  entry: {
    action: string;
    entityType?: string;
    entityId?: string;
    details?: Record<string, unknown> | string;
  }
): Promise<void> {
  const ipHash = hashClientIp(extractClientIp(request));
  const details =
    typeof entry.details === "string"
      ? entry.details
      : entry.details
        ? JSON.stringify(entry.details)
        : null;
  const result = await insertAuditLog({
    id: crypto.randomUUID(),
    adminId: actor.adminId,
    actor: actor.email,
    action: entry.action,
    entityType: entry.entityType ?? null,
    entityId: entry.entityId ?? null,
    details,
    ipHash,
  });
  if (result === "error") {
    console.error(JSON.stringify({ event: "audit_log_write_failed", action: entry.action }));
  }
}
