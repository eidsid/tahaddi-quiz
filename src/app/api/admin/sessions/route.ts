import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-guard";
import {
  deleteExpiredAdminSessions,
  listActiveAdminSessions,
  listFailedAdminLogins,
} from "@/lib/db";

const FAILED_LOGIN_LIMIT = 50;

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "sessions:get", { ownerOnly: true });
  if (auth.response) return auth.response;

  await deleteExpiredAdminSessions();
  const [sessions, failedLogins] = await Promise.all([
    listActiveAdminSessions(),
    listFailedAdminLogins(FAILED_LOGIN_LIMIT),
  ]);
  if (!sessions || !failedLogins) {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحميل الجلسات.",
      },
      { status: 503, headers: auth.headers }
    );
  }

  return NextResponse.json(
    {
      sessions,
      failedLogins,
      currentSessionId: auth.actor?.sessionId ?? null,
      now: new Date().toISOString(),
    },
    { status: 200, headers: auth.headers }
  );
}
