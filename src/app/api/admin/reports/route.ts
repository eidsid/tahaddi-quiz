import { NextResponse } from "next/server";
import {
  listAdminReports,
  updateQuestionReportStatus,
  type ReportStatus,
} from "@/lib/db";
import { verifyAdminBearerToken } from "@/lib/security";
import { adminReportUpdateSchema } from "@/lib/validation";

const VALID_FILTERS = new Set<string>(["all", "open", "resolved", "dismissed"]);

export async function GET(request: Request) {
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json(
      {
        error: "unauthorized",
        message: "يلزم تمرير رمز الإدارة الصحيح في ترويسة Authorization.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const url = new URL(request.url);
  const rawStatus = url.searchParams.get("status")?.trim() || "all";
  const statusFilter: ReportStatus | "all" = VALID_FILTERS.has(rawStatus)
    ? (rawStatus as ReportStatus | "all")
    : "all";

  const data = await listAdminReports(statusFilter);
  if (!data) {
    return NextResponse.json(
      {
        connected: false,
        reports: [],
        counts: { all: 0, open: 0, resolved: 0, dismissed: 0 },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      connected: true,
      ...data,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  if (!verifyAdminBearerToken(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = adminReportUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const { result, updated } = await updateQuestionReportStatus(
    parsed.data.id,
    parsed.data.status
  );

  if (result === "unavailable") {
    return NextResponse.json(
      {
        error: "database_unavailable",
        message: "قاعدة البيانات غير متصلة حالياً.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (result === "error") {
    return NextResponse.json(
      { error: "update_failed", message: "تعذر تحديث حالة البلاغ." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!updated) {
    return NextResponse.json(
      { error: "report_not_found", message: "لم يتم العثور على البلاغ المطلوب." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      id: parsed.data.id,
      status: parsed.data.status,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
