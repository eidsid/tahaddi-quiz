import { z } from "zod";

export const categoryIdSchema = z.enum([
  "general",
  "geography",
  "science",
  "history",
  "animals",
  "sports",
  "literature",
  "islamic",
  "technology",
]);

export const difficultySchema = z.enum(["easy", "medium", "hard"]);

export const gameModeSchema = z.enum([
  "timed",
  "practice",
  "survival",
  "daily",
  "mistakes",
  "challenge",
]);

export const startSessionSchema = z.object({
  category: z.union([categoryIdSchema, z.literal("all")]).default("all"),
  difficulty: z.union([difficultySchema, z.literal("mixed")]).default("mixed"),
  count: z.number().int().min(1).max(20).default(10),
  mode: gameModeSchema.default("timed"),
  questionIds: z.array(z.string().min(2).max(40)).max(20).optional(),
});

export const verifySessionSchema = z.object({
  token: z.string().min(20).max(4000),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(2).max(40),
        selectedIndex: z.number().int().min(0).max(3).nullable(),
        elapsedMs: z.number().int().min(0).max(120_000),
      })
    )
    .min(1)
    .max(20),
});

export const reportQuestionSchema = z.object({
  questionId: z.string().min(2).max(40),
  reason: z.enum(["wrong_answer", "typo", "unclear", "duplicate", "other"]),
  note: z.string().trim().max(400).optional(),
});

export const adminQuestionSchema = z.object({
  id: z.string().min(2).max(40).regex(/^[a-z0-9_-]+$/i),
  category: categoryIdSchema,
  difficulty: difficultySchema,
  text: z.string().trim().min(6).max(260),
  options: z.tuple([
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
    z.string().trim().min(1).max(120),
  ]),
  correctIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  explanation: z.string().trim().min(6).max(320),
  hint: z.string().trim().max(160).optional(),
});

export const adminReportUpdateSchema = z.object({
  id: z.string().trim().min(4).max(80),
  status: z.enum(["open", "resolved", "dismissed"]),
});

