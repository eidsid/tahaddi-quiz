import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-guard";
import { listAuditLogs } from "@/lib/db";

const ACTION_PATTERN = /^[a-z0-9_.:-]{1,60}$/i;

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "audit:get");
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 50;
  const actionParam = url.searchParams.get("action")?.trim() || "";
  const action = ACTION_PATTERN.test(actionParam) ? actionParam : undefined;

  const logs = await listAuditLogs({ limit, action });
  if (!logs) {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحميل سجل التغييرات.",
      },
      { status: 503, headers: auth.headers }
    );
  }

  return NextResponse.json({ logs }, { status: 200, headers: auth.headers });
}
