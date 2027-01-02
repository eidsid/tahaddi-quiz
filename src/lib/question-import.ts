import type { Question } from "./types.ts";
import { adminQuestionSchema } from "./validation.ts";

export interface BulkImportError {
  row: number;
  reason: string;
}

export interface BulkImportParseResult {
  format: "json" | "csv";
  validQuestions: Question[];
  errors: BulkImportError[];
}

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i += 1;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim().length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function validateCandidate(
  candidate: unknown,
  rowNum: number,
  seenIds: Set<string>,
  seenTexts: Set<string>,
  errors: BulkImportError[]
): Question | null {
  const parsed = adminQuestionSchema.safeParse(candidate);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    errors.push({
      row: rowNum,
      reason: firstIssue
        ? `${firstIssue.path.join(".") || "row"}: ${firstIssue.message}`
        : "بيانات السؤال غير صالحة.",
    });
    return null;
  }

  const q = parsed.data;
  const uniqueOpts = new Set(q.options.map((o) => o.trim()));
  if (uniqueOpts.size !== 4) {
    errors.push({ row: rowNum, reason: "توجد اختيارات مكررة داخل نفس السؤال." });
    return null;
  }

  const normalizedId = q.id.toLowerCase();
  if (seenIds.has(normalizedId)) {
    errors.push({ row: rowNum, reason: `معرف مكرر (${q.id}).` });
    return null;
  }

  const normalizedText = q.text.replace(/\s+/g, " ").trim();
  if (seenTexts.has(normalizedText)) {
    errors.push({ row: rowNum, reason: "نص السؤال مكرر." });
    return null;
  }

  seenIds.add(normalizedId);
  seenTexts.add(normalizedText);

  return {
    id: q.id,
    category: q.category,
    difficulty: q.difficulty,
    text: q.text,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    ...(q.hint ? { hint: q.hint } : {}),
  };
}

export function parseBulkQuestions(
  rawInput: string,
  existingIds: ReadonlySet<string> = new Set(),
  existingTexts: ReadonlySet<string> = new Set()
): BulkImportParseResult {
  const trimmed = rawInput.trim();
  const errors: BulkImportError[] = [];
  const validQuestions: Question[] = [];
  const seenIds = new Set(Array.from(existingIds, (id) => id.toLowerCase()));
  const seenTexts = new Set(
    Array.from(existingTexts, (t) => t.replace(/\s+/g, " ").trim())
  );

  if (!trimmed) {
    return { format: "json", validQuestions, errors: [{ row: 1, reason: "النص فارغ." }] };
  }

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      return {
        format: "json",
        validQuestions,
        errors: [{ row: 1, reason: "صيغة JSON غير صالحة." }],
      };
    }

    const items = Array.isArray(parsedJson) ? parsedJson : [parsedJson];
    items.forEach((item, idx) => {
      const valid = validateCandidate(item, idx + 1, seenIds, seenTexts, errors);
      if (valid) validQuestions.push(valid);
    });
    return { format: "json", validQuestions, errors };
  }

  const rows = parseCsvRows(trimmed);
  if (rows.length === 0) {
    return { format: "csv", validQuestions, errors: [{ row: 1, reason: "ملف CSV فارغ." }] };
  }

  const firstRowLower = rows[0].map((c) => c.trim().toLowerCase());
  const hasHeader =
    firstRowLower.includes("category") &&
    (firstRowLower.includes("text") || firstRowLower.includes("body"));

  const startIdx = hasHeader ? 1 : 0;
  for (let i = startIdx; i < rows.length; i += 1) {
    const cols = rows[i].map((c) => c.trim());
    const rowNum = i + 1;
    if (cols.length < 10) {
      errors.push({
        row: rowNum,
        reason:
          "عدد الأعمدة أقل من 10 (المطلوب: id,category,difficulty,text,opt1,opt2,opt3,opt4,correctIndex,explanation[,hint]).",
      });
      continue;
    }

    const candidate = {
      id: cols[0],
      category: cols[1],
      difficulty: cols[2],
      text: cols[3],
      options: [cols[4], cols[5], cols[6], cols[7]],
      correctIndex: Number.parseInt(cols[8], 10),
      explanation: cols[9],
      hint: cols[10] ? cols[10] : undefined,
    };

    const valid = validateCandidate(candidate, rowNum, seenIds, seenTexts, errors);
    if (valid) validQuestions.push(valid);
  }

  return { format: "csv", validQuestions, errors };
}
