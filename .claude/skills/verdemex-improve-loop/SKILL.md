---
name: verdemex-improve-loop
description: Runs the Verdemex multi-agent improvement loop — implementer + 4 reviewer personas (code, client, hacker, a11y/perf) per phase, iterating until every reviewer passes. Use when the user asks to run/resume the improvement loop or "the loop with different agents".
---

# Verdemex improvement loop

The script is `.claude/workflows/verdemex-improve.js`. Run it with the Workflow tool
(`scriptPath: .claude/workflows/verdemex-improve.js`). To resume, use `resumeFromRunId`.
To run a subset, pass `args: { only: ["P2", "P3"] }`.

## How it works
For each phase, in order:
1. **Implementer** agent: makes the phase's changes. It loads `verdemex-db-safety` plus the phase's skills,
   runs lint/build/tests, and reports the files it changed and any manual steps for the owner.
2. **Four reviewers** run in parallel and read only (rubric: `verdemex-review-personas`):
   code reviewer, client/end-user (admin, operador, conductor and vendedor on their devices),
   hacker (`verdemex-security` checklist plus a data-loss check), and accessibility/performance auditor.
3. If any reviewer reports a blocker or major finding, the implementer fixes it and all four review again.
   This repeats up to `MAX_ITER` rounds per phase. Anything still unresolved is carried into the final report.
4. When a phase passes, the next phase's implementer runs `git add -A` first. That staging is the checkpoint:
   reviewers always review `git diff` (unstaged), which is just the current phase's changes. **There are no commits.**
   The owner commits.

A final phase reviews the whole change set (`git diff HEAD`) with all personas and fixes what they find.
Then the main session runs `/code-review` and `/security-review`.

## Phases
| ID | Phase |
|---|---|
| P0 | Security hardening (admin-only registration, JWT secret, helmet, rate limit, upload signer, limits) |
| P1 | Cleanup (zero lint errors, jsx-a11y, dead files, shared API client) |
| P2 | Performance (lazy routes, dynamic xlsx, chunking, under 250 kB entry) |
| P3 | Design system (AA tokens, focus, motion, icons instead of emojis, favicon/meta/noindex) |
| P4 | Mobile-first layout (no forced 1440 viewport, drawer nav, responsive tables, Login and driver portal) |
| P5 | Accessibility (modals, labels, skip link, Spanish accents in visible copy only) |
| P6a–d | Page-by-page polish (dashboards, vehicles, fuel/inventory/maintenance, drivers/routes/users) |
| P7 | Tests (vitest for frontend utils, node:test for backend pure modules) |
| FINAL | Whole-change review by every persona |

## Hard rules for every agent
- Never touch the DB (`verdemex-db-safety`). The `db-guard` hook enforces this.
- Never commit, push, stash, reset, clean or checkout files.
- Never remove an existing feature, field, route or piece of data shown to users.
