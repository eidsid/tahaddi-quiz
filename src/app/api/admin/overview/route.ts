import { NextResponse } from "next/server";
import { getAdminOverview } from "@/lib/db";
import { getQuestionsSnapshot } from "@/lib/questions-source";
import { authorizeAdmin } from "@/lib/admin-guard";

export async function GET(request: Request) {
  const auth = await authorizeAdmin(request, "overview");
  if (auth.response) return auth.response;

  const [overview, snapshot] = await Promise.all([getAdminOverview(), getQuestionsSnapshot()]);
  return NextResponse.json(
    {
      questionCount: snapshot.questions.length,
      questionsSource: snapshot.source,
      databaseAvailable: overview !== null,
      overview,
    },
    { status: 200, headers: auth.headers }
  );
}
