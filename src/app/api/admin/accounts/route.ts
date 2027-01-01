import { NextResponse } from "next/server";
import { hashAdminPassword } from "@/lib/admin-auth";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import { createAdmin, listAdmins } from "@/lib/db";
import { adminCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "accounts:get");
  if (auth.response) return auth.response;

  const admins = await listAdmins();
  if (!admins) {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحميل الحسابات.",
      },
      { status: 503, headers: auth.headers }
    );
  }

  return NextResponse.json({ admins }, { status: 200, headers: auth.headers });
}

export async function POST(request: Request) {
  const auth = await authorizeAdmin(request, "accounts:post", { ownerOnly: true });
  if (auth.response) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: auth.headers });
  }

  const parsed = adminCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400, headers: auth.headers }
    );
  }

  const passwordHash = await hashAdminPassword(parsed.data.password);
  const id = crypto.randomUUID();
  const result = await createAdmin({
    id,
    email: parsed.data.email,
    name: parsed.data.name,
    passwordHash,
    role: parsed.data.role,
  });

  if (result === "email_exists") {
    return NextResponse.json(
      { error: "email_exists", message: "يوجد حساب إدارة بنفس البريد الإلكتروني." },
      { status: 409, headers: auth.headers }
    );
  }
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر إنشاء الحساب.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر إنشاء حساب الإدارة." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "admin.create",
      entityType: "admin",
      entityId: id,
      details: { email: parsed.data.email, name: parsed.data.name, role: parsed.data.role },
    });
  }

  return NextResponse.json(
    {
      ok: true,
      admin: {
        id,
        email: parsed.data.email,
        name: parsed.data.name,
        role: parsed.data.role,
        active: true,
      },
    },
    { status: 200, headers: auth.headers }
  );
}
