import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-guard";
import { listAuditLogs } from "@/lib/db";

const ACTION_PATTERN = /^[a-z0-9_.:-]{1,60}$/i;
const ACTOR_PATTERN = /^[^\s]{1,120}$/;
const CURSOR_ID_PATTERN = /^[a-z0-9-]{8,64}$/i;

function parseCursor(raw: string): { createdAt: string; id: string } | null {
  const sep = raw.indexOf("|");
  if (sep <= 0) return null;
  const createdAt = raw.slice(0, sep);
  const id = raw.slice(sep + 1);
  if (!CURSOR_ID_PATTERN.test(id)) return null;
  if (Number.isNaN(Date.parse(createdAt))) return null;
  return { createdAt, id };
}

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "audit:get");
  if (auth.response) return auth.response;

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit") ?? "50");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100) : 50;
  const actionParam = url.searchParams.get("action")?.trim() || "";
  const action = ACTION_PATTERN.test(actionParam) ? actionParam : undefined;
  const actorParam = url.searchParams.get("actor")?.trim() || "";
  const actor = ACTOR_PATTERN.test(actorParam) ? actorParam : undefined;

  const cursorParam = url.searchParams.get("cursor")?.trim() || "";
  let cursor: { createdAt: string; id: string } | undefined;
  if (cursorParam) {
    const parsed = parseCursor(cursorParam);
    if (!parsed) {
      return NextResponse.json(
        { error: "invalid_cursor", message: "مؤشر التحميل غير صحيح." },
        { status: 400, headers: auth.headers }
      );
    }
    cursor = parsed;
  }

  const page = await listAuditLogs({ limit, action, actor, cursor });
  if (!page) {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحميل سجل التغييرات.",
      },
      { status: 503, headers: auth.headers }
    );
  }

  const last = page.logs[page.logs.length - 1];
  const nextCursor = page.hasMore && last ? `${last.created_at}|${last.id}` : null;

  return NextResponse.json(
    { logs: page.logs, hasMore: page.hasMore, nextCursor },
    { status: 200, headers: auth.headers }
  );
}
