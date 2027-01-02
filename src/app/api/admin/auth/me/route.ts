import { NextResponse } from "next/server";
import { authorizeAdmin } from "@/lib/admin-guard";

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "auth:me");
  if (auth.response) return auth.response;

  return NextResponse.json(
    {
      actor: {
        email: auth.actor?.email ?? "",
        name: auth.actor?.name ?? "",
        role: auth.actor?.role ?? "admin",
        source: auth.actor?.source ?? "session",
      },
    },
    { status: 200, headers: auth.headers }
  );
}
