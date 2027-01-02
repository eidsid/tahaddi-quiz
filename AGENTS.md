<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:tahaddi-roadmap-gate -->

## Mandatory Sequential Development Gate (`TODO.md`)

- **Strict Order Rule:** Every developer and AI agent working in this repository MUST follow `TODO.md` in strict sequential order (`STEP-00` -> `STEP-01` -> ... -> `STEP-12`).
- **No Skipping:** NEVER implement, check off, or unlock `STEP-(N+1)` until ALL tasks and Definition of Done requirements in `STEP-N` are 100% completed, verified, and marked `DONE`.
- **Before Coding:** Run `npm run roadmap:status` to inspect the single `IN_PROGRESS` step and list any missing Owner Requirements / environment keys. If required external credentials are missing, ask the project owner before proceeding past what can be safely built locally.
- **Before Completing Work:** Run `npm run check:roadmap` (in addition to `lint`, `typecheck`, `validate:questions`, `test`, and `build`).

<!-- END:tahaddi-roadmap-gate -->

