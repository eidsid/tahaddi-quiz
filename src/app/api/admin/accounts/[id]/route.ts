import { NextResponse } from "next/server";
import { hashAdminPassword } from "@/lib/admin-auth";
import { authorizeAdmin, recordAdminAction } from "@/lib/admin-guard";
import {
  countActiveOwners,
  deleteAdmin,
  deleteAdminRecoveryCode,
  deleteAdminSessionsForAdmin,
  findAdminById,
  updateAdmin,
} from "@/lib/db";
import { adminUpdateSchema } from "@/lib/validation";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeAdmin(request, "accounts:patch", { ownerOnly: true });
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const target = await findAdminById(id);
  if (!target) {
    return NextResponse.json(
      { error: "not_found", message: "حساب الإدارة غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: auth.headers });
  }

  const parsed = adminUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "validation_error",
        message: parsed.error.issues[0]?.message || "بيانات غير صحيحة.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: auth.headers }
    );
  }

  const patch = parsed.data;

  if (patch.active === false && auth.actor?.adminId === id) {
    return NextResponse.json(
      { error: "cannot_deactivate_self", message: "لا يمكنك تعطيل حسابك الحالي." },
      { status: 400, headers: auth.headers }
    );
  }

  const removesActiveOwner =
    target.role === "owner" &&
    target.active &&
    (patch.active === false || patch.role === "admin");
  if (removesActiveOwner) {
    const owners = await countActiveOwners();
    if (owners !== null && owners <= 1) {
      return NextResponse.json(
        {
          error: "last_owner",
          message: "لا يمكن تعطيل أو تخفيض آخر حساب مالك نشط.",
        },
        { status: 400, headers: auth.headers }
      );
    }
  }

  const passwordHash = patch.password ? await hashAdminPassword(patch.password) : undefined;
  const result = await updateAdmin(id, {
    name: patch.name,
    role: patch.role,
    active: patch.active,
    passwordHash,
  });

  if (result === "not_found") {
    return NextResponse.json(
      { error: "not_found", message: "حساب الإدارة غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر تحديث الحساب.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر تحديث حساب الإدارة." },
      { status: 500, headers: auth.headers }
    );
  }

  if (patch.password || patch.active === false) {
    await deleteAdminSessionsForAdmin(id);
  }
  if (patch.password) {
    await deleteAdminRecoveryCode(id);
  }

  const updated = await findAdminById(id);
  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "admin.update",
      entityType: "admin",
      entityId: id,
      details: {
        nameChanged: patch.name !== undefined,
        roleChanged: patch.role !== undefined,
        active: patch.active,
        passwordChanged: Boolean(patch.password),
      },
    });
  }

  return NextResponse.json(
    {
      ok: true,
      admin: updated
        ? {
            id: updated.id,
            email: updated.email,
            name: updated.name,
            role: updated.role,
            active: updated.active,
            createdAt: updated.createdAt,
            updatedAt: updated.updatedAt,
          }
        : null,
    },
    { status: 200, headers: auth.headers }
  );
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorizeAdmin(request, "accounts:delete", { ownerOnly: true });
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const target = await findAdminById(id);
  if (!target) {
    return NextResponse.json(
      { error: "not_found", message: "حساب الإدارة غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }

  if (auth.actor?.adminId === id) {
    return NextResponse.json(
      { error: "cannot_delete_self", message: "لا يمكنك حذف حسابك الحالي." },
      { status: 400, headers: auth.headers }
    );
  }

  if (target.role === "owner" && target.active) {
    const owners = await countActiveOwners();
    if (owners !== null && owners <= 1) {
      return NextResponse.json(
        { error: "last_owner", message: "لا يمكن حذف آخر حساب مالك نشط." },
        { status: 400, headers: auth.headers }
      );
    }
  }

  const result = await deleteAdmin(id);
  if (result === "not_found") {
    return NextResponse.json(
      { error: "not_found", message: "حساب الإدارة غير موجود." },
      { status: 404, headers: auth.headers }
    );
  }
  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً، تعذر حذف الحساب.",
      },
      { status: 503, headers: auth.headers }
    );
  }
  if (result !== "database") {
    return NextResponse.json(
      { error: "database_error", message: "تعذر حذف حساب الإدارة." },
      { status: 500, headers: auth.headers }
    );
  }

  if (auth.actor) {
    await recordAdminAction(request, auth.actor, {
      action: "admin.delete",
      entityType: "admin",
      entityId: id,
      details: { email: target.email, role: target.role },
    });
  }

  return NextResponse.json({ ok: true, id }, { status: 200, headers: auth.headers });
}
