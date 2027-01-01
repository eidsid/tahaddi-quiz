import { NextResponse } from "next/server";
import { loadSiteSettings, storeSiteSettings } from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp, verifyAdminBearerToken } from "@/lib/security";
import {
  DEFAULT_SITE_SETTINGS,
  siteSettingsSchema,
} from "@/lib/site-settings";

const ADMIN_LIMIT_PER_MIN = 60;

function unauthorizedOrNotConfigured(request: Request) {
  if (!process.env.ADMIN_API_TOKEN?.trim()) {
    return NextResponse.json(
      { error: "admin_not_configured", message: "رمز الإدارة ADMIN_API_TOKEN غير مضبوط على الخادم." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json(
      { error: "unauthorized", message: "رمز الإدارة غير صحيح." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  return null;
}

export async function GET(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`admin:settings:get:${ipHash}`, ADMIN_LIMIT_PER_MIN, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN) }
    );
  }

  const authError = unauthorizedOrNotConfigured(request);
  if (authError) return authError;

  const stored = await loadSiteSettings();
  return NextResponse.json(
    {
      settings: stored ?? DEFAULT_SITE_SETTINGS,
      stored: Boolean(stored),
      databaseAvailable: stored !== null,
    },
    {
      status: 200,
      headers: {
        ...rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN),
        "Cache-Control": "no-store",
      },
    }
  );
}

export async function PUT(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`admin:settings:put:${ipHash}`, ADMIN_LIMIT_PER_MIN, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN) }
    );
  }

  const authError = unauthorizedOrNotConfigured(request);
  if (authError) return authError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = siteSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = await storeSiteSettings(parsed.data);
  if (result !== "database") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، لم يتم حفظ الإعدادات.",
      },
      {
        status: 503,
        headers: {
          ...rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  return NextResponse.json(
    { ok: true, settings: parsed.data, stored: true },
    {
      status: 200,
      headers: {
        ...rateLimitHeaders(limit, ADMIN_LIMIT_PER_MIN),
        "Cache-Control": "no-store",
      },
    }
  );
}
