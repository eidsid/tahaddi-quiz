import { NextResponse } from "next/server";
import { loadSiteSettings, storeSiteSettings } from "@/lib/db";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import {
  DEFAULT_SITE_SETTINGS,
  siteSettingsSchema,
} from "@/lib/site-settings";

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "settings:get");
  if (auth.response) return auth.response;

  const stored = await loadSiteSettings();
  return NextResponse.json(
    {
      settings: stored ?? DEFAULT_SITE_SETTINGS,
      stored: Boolean(stored),
      databaseAvailable: stored !== null,
    },
    { status: 200, headers: auth.headers }
  );
}

export async function PUT(request: Request) {
  const auth = await authorizeAdmin(request, "settings:put");
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: auth.headers });
  }

  const parsed = siteSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400, headers: auth.headers }
    );
  }

  const result = await storeSiteSettings(parsed.data);
  if (result !== "database") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، لم يتم حفظ الإعدادات.",
      },
      { status: 503, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "settings.update",
      entityType: "settings",
      entityId: "site",
      details: { theme: parsed.data.theme, ads: parsed.data.ads },
    });
  }

  return NextResponse.json(
    { ok: true, settings: parsed.data, stored: true },
    { status: 200, headers: auth.headers }
  );
}
