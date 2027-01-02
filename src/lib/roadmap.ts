export type RoadmapStatus = "DONE" | "IN_PROGRESS" | "LOCKED";

export interface RoadmapTask {
  id: string;
  text: string;
  completed: boolean;
}

export interface RoadmapStep {
  id: string;
  number: number;
  title: string;
  status: RoadmapStatus | null;
  phase: string;
  requiredEnvKeys: string[];
  ownerRequirements: string[];
  tasks: RoadmapTask[];
}

export interface RoadmapValidationResult {
  valid: boolean;
  steps: RoadmapStep[];
  errors: string[];
  activeStep: RoadmapStep | null;
  nextLockedStep: RoadmapStep | null;
}

const STEP_HEADER_RE = /^###\s+(STEP-(\d+)):\s+(.+?)\s*$/;
const STATUS_RE = /^-\s+\*\*Status:\*\*\s+`([A-Z_]+)`\s*$/;
const PHASE_RE = /^-\s+\*\*Phase:\*\*\s+(.+?)\s*$/;
const ENV_KEYS_RE = /^-\s+\*\*Required Env Keys:\*\*\s+(.+?)\s*$/;
const OWNER_SECTION_RE = /^-\s+\*\*Owner Requirements:\*\*\s*$/;
const TASKS_SECTION_RE = /^-\s+\*\*Tasks:\*\*\s*$/;
const DOD_SECTION_RE = /^-\s+\*\*Definition of Done:\*\*\s*$/;
const TASK_RE = /^\s*-\s+\[([ xX])\]\s+(?:`([A-Z0-9-]+)`\s+)?(.+?)\s*$/;
const BULLET_RE = /^\s*-\s+(.+?)\s*$/;

const VALID_STATUSES = new Set<string>(["DONE", "IN_PROGRESS", "LOCKED"]);

export function parseTodoMarkdown(markdown: string): RoadmapStep[] {
  const lines = markdown.split(/\r?\n/);
  const steps: RoadmapStep[] = [];
  let current: RoadmapStep | null = null;
  let section: "none" | "owner" | "tasks" | "dod" = "none";

  for (const line of lines) {
    const headerMatch = STEP_HEADER_RE.exec(line);
    if (headerMatch) {
      if (current) steps.push(current);
      current = {
        id: headerMatch[1],
        number: Number.parseInt(headerMatch[2], 10),
        title: headerMatch[3],
        status: null,
        phase: "",
        requiredEnvKeys: [],
        ownerRequirements: [],
        tasks: [],
      };
      section = "none";
      continue;
    }

    if (!current) continue;

    const statusMatch = STATUS_RE.exec(line);
    if (statusMatch) {
      const raw = statusMatch[1];
      current.status = VALID_STATUSES.has(raw) ? (raw as RoadmapStatus) : null;
      section = "none";
      continue;
    }

    const phaseMatch = PHASE_RE.exec(line);
    if (phaseMatch) {
      current.phase = phaseMatch[1];
      section = "none";
      continue;
    }

    const envMatch = ENV_KEYS_RE.exec(line);
    if (envMatch) {
      const matches = Array.from(envMatch[1].matchAll(/`([A-Z0-9_]+)`/g));
      current.requiredEnvKeys = matches.map((m) => m[1]);
      section = "none";
      continue;
    }

    if (OWNER_SECTION_RE.test(line)) {
      section = "owner";
      continue;
    }
    if (TASKS_SECTION_RE.test(line)) {
      section = "tasks";
      continue;
    }
    if (DOD_SECTION_RE.test(line)) {
      section = "dod";
      continue;
    }

    if (section === "tasks") {
      const taskMatch = TASK_RE.exec(line);
      if (taskMatch) {
        current.tasks.push({
          id: taskMatch[2] ?? `${current.id}-T${current.tasks.length + 1}`,
          text: taskMatch[3],
          completed: taskMatch[1].toLowerCase() === "x",
        });
      }
      continue;
    }

    if (section === "owner") {
      if (line.startsWith("---")) {
        section = "none";
        continue;
      }
      const bulletMatch = BULLET_RE.exec(line);
      if (bulletMatch) {
        current.ownerRequirements.push(bulletMatch[1]);
      }
    }
  }

  if (current) steps.push(current);
  return steps;
}

export function validateRoadmap(markdown: string): RoadmapValidationResult {
  const steps = parseTodoMarkdown(markdown);
  const errors: string[] = [];

  if (steps.length === 0) {
    errors.push("No STEP-XX entries found in TODO.md.");
    return { valid: false, steps, errors, activeStep: null, nextLockedStep: null };
  }

  const seenNumbers = new Set<number>();
  let inProgressCount = 0;
  let blockedLaterSteps = false;
  let blockingStepId = "";
  let activeStep: RoadmapStep | null = null;
  let nextLockedStep: RoadmapStep | null = null;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];

    if (seenNumbers.has(step.number)) {
      errors.push(`Duplicate step number detected: ${step.id}.`);
    }
    seenNumbers.add(step.number);

    if (step.number !== i) {
      errors.push(
        `Sequential numbering violation: expected STEP-${String(i).padStart(2, "0")} at position ${i + 1}, found ${step.id}.`
      );
    }

    if (!step.status) {
      errors.push(`${step.id} is missing a valid Status (\`DONE\`, \`IN_PROGRESS\`, or \`LOCKED\`).`);
      continue;
    }

    if (step.tasks.length === 0) {
      errors.push(`${step.id} must define at least one checklist task under Tasks.`);
    }

    const completedCount = step.tasks.filter((t) => t.completed).length;

    if (step.status === "DONE" && completedCount !== step.tasks.length) {
      errors.push(
        `${step.id} is marked DONE, but ${step.tasks.length - completedCount} task(s) are still unchecked.`
      );
    }

    if (step.status === "LOCKED" && completedCount > 0) {
      errors.push(
        `${step.id} is LOCKED, so none of its tasks may be checked yet (${completedCount} checked).`
      );
    }

    if (blockedLaterSteps) {
      if (step.status !== "LOCKED" || completedCount > 0) {
        errors.push(
          `Step-order violation: ${step.id} cannot be ${step.status} or have checked tasks while ${blockingStepId} is not DONE.`
        );
      }
    }

    if (step.status === "IN_PROGRESS") {
      inProgressCount += 1;
      if (!activeStep) activeStep = step;
      if (inProgressCount > 1) {
        errors.push(
          `Only one step may be IN_PROGRESS at a time (${step.id} overlaps with ${activeStep?.id}).`
        );
      }
    }

    if (step.status !== "DONE" && !blockedLaterSteps) {
      blockedLaterSteps = true;
      blockingStepId = step.id;
    }

    if (step.status === "LOCKED" && !nextLockedStep) {
      nextLockedStep = step;
    }
  }

  return {
    valid: errors.length === 0,
    steps,
    errors,
    activeStep,
    nextLockedStep,
  };
}
