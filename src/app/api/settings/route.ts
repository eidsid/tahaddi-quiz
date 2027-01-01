import { NextResponse } from "next/server";
import { loadSiteSettings } from "@/lib/db";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp } from "@/lib/security";
import { DEFAULT_SITE_SETTINGS } from "@/lib/site-settings";

const SETTINGS_LIMIT_PER_MIN = 120;

export async function GET(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`settings:get:${ipHash}`, SETTINGS_LIMIT_PER_MIN, 60);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited" },
      { status: 429, headers: rateLimitHeaders(limit, SETTINGS_LIMIT_PER_MIN) }
    );
  }

  const stored = await loadSiteSettings();
  return NextResponse.json(
    {
      settings: stored ?? DEFAULT_SITE_SETTINGS,
      source: stored ? "database" : "default",
    },
    {
      status: 200,
      headers: {
        ...rateLimitHeaders(limit, SETTINGS_LIMIT_PER_MIN),
        "Cache-Control": "no-store",
      },
    }
  );
}
