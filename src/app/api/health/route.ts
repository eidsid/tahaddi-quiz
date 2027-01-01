import { NextResponse } from "next/server";
import { CATEGORIES } from "@/lib/categories";
import { getDatabaseStatus } from "@/lib/db";
import { getQuestionsSnapshot } from "@/lib/questions-source";

export async function GET() {
  const [database, snapshot] = await Promise.all([
    getDatabaseStatus(),
    getQuestionsSnapshot(),
  ]);
  return NextResponse.json(
    {
      status: "ok",
      service: "tahaddi-quiz",
      timestamp: new Date().toISOString(),
      questionCount: snapshot.questions.length,
      questionsSource: snapshot.source,
      categoryCount: CATEGORIES.length,
      database,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
