import { NextResponse } from "next/server";
import { getBearerToken, hashAdminSessionToken } from "@/lib/admin-auth";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { deleteAdminSession } from "@/lib/db";

export async function POST(request: Request) {
  const auth = await authorizeAdmin(request, "auth:logout");
  if (auth.response) return auth.response;

  const bearer = getBearerToken(request);
  if (bearer && auth.actor?.source === "session") {
    await deleteAdminSession(await hashAdminSessionToken(bearer));
  }
  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "admin.logout",
      entityType: "admin",
      entityId: auth.actor.adminId ?? "env_token",
    });
  }

  return NextResponse.json({ ok: true }, { status: 200, headers: auth.headers });
}
