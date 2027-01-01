import { NextResponse } from "next/server";
import { getQuestionsSnapshot } from "@/lib/questions-source";
import { saveGameSession } from "@/lib/db";
import { coinsForCorrect, XP_PER_CORRECT } from "@/lib/economy";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { extractClientIp, hashClientIp, verifySessionToken } from "@/lib/security";
import { verifySessionSchema } from "@/lib/validation";

const VERIFY_LIMIT_PER_MIN = 30;
const MIN_HUMAN_ANSWER_MS = 250;

export async function POST(request: Request) {
  const ipHash = hashClientIp(extractClientIp(request));
  const limit = await checkRateLimit(`session:verify:${ipHash}`, VERIFY_LIMIT_PER_MIN, 60);

  if (!limit.allowed) {
    return NextResponse.json(
      { error: "rate_limited", message: "تم تجاوز الحد المسموح به مؤقتاً." },
      { status: 429, headers: rateLimitHeaders(limit, VERIFY_LIMIT_PER_MIN) }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = verifySessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation_error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const verified = verifySessionToken(parsed.data.token);
  if (!verified.valid) {
    return NextResponse.json(
      { error: "invalid_session", reason: verified.reason },
      { status: 401 }
    );
  }

  const allowedIds = new Set(verified.payload.qids);
  const seenInSubmission = new Set<string>();
  for (const entry of parsed.data.answers) {
    if (!allowedIds.has(entry.questionId) || seenInSubmission.has(entry.questionId)) {
      return NextResponse.json(
        { error: "invalid_answers", message: "يجب تقديم إجابة واحدة لكل سؤال في الجلسة فقط." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    seenInSubmission.add(entry.questionId);
  }
  if (
    verified.payload.mode !== "survival" &&
    seenInSubmission.size !== allowedIds.size
  ) {
    return NextResponse.json(
      { error: "incomplete_session", message: "يجب تقديم الإجابات لجميع أسئلة الجلسة." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  seenInSubmission.clear();
  let correctCount = 0;
  let flaggedFastAnswers = 0;

  const { questions } = await getQuestionsSnapshot();
  const questionsById = new Map(questions.map((q) => [q.id, q]));

  const breakdown = parsed.data.answers.map((entry) => {
    if (!allowedIds.has(entry.questionId) || seenInSubmission.has(entry.questionId)) {
      return {
        questionId: entry.questionId,
        accepted: false,
        isCorrect: false,
      };
    }
    seenInSubmission.add(entry.questionId);

    const question = questionsById.get(entry.questionId);
    if (!question) {
      return {
        questionId: entry.questionId,
        accepted: false,
        isCorrect: false,
      };
    }

    if (entry.selectedIndex !== null && entry.elapsedMs < MIN_HUMAN_ANSWER_MS) {
      flaggedFastAnswers += 1;
    }

    const isCorrect = entry.selectedIndex === question.correctIndex;
    if (isCorrect) correctCount += 1;

    return {
      questionId: question.id,
      accepted: true,
      isCorrect,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
    };
  });

  const total = verified.payload.qids.length;
  const scorePct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const suspiciousTiming = flaggedFastAnswers >= Math.max(2, Math.ceil(total / 2));

  const stored = await saveGameSession({
    id: verified.payload.sid,
    mode: verified.payload.mode,
    questionIds: verified.payload.qids,
    correctCount,
    totalCount: total,
    scorePct,
    suspicious: suspiciousTiming,
    startedAt: verified.payload.iat,
  });

  return NextResponse.json(
    {
      sessionId: verified.payload.sid,
      verified: true,
      mode: verified.payload.mode,
      total,
      correctCount,
      wrongCount: Math.max(0, total - correctCount),
      scorePct,
      coinsEarned: correctCount * coinsForCorrect(verified.payload.mode),
      xpEarned: correctCount * XP_PER_CORRECT,
      suspiciousTiming,
      persisted: stored === "database",
      breakdown,
    },
    {
      status: 200,
      headers: {
        ...rateLimitHeaders(limit, VERIFY_LIMIT_PER_MIN),
        "Cache-Control": "no-store",
      },
    }
  );
}
