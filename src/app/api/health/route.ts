import { NextResponse } from "next/server";
import { CATEGORIES } from "@/lib/categories";
import { getDatabaseStatus } from "@/lib/db";
import { getQuestionsSnapshot } from "@/lib/questions-source";
import { checkRedisHealth } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  const [database, snapshot, redis] = await Promise.all([
    getDatabaseStatus(),
    getQuestionsSnapshot(),
    checkRedisHealth(),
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
      redis,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
