---
name: verdemex-review-personas
description: Multi-perspective review rubric for Verdemex changes — code reviewer, client/end-user, hacker, accessibility+performance auditor. Use when reviewing a phase of work or when asked to "review from different perspectives".
---

# Review personas

Each persona reviews **the diff since the last checkpoint** (`git diff` = unstaged changes; earlier approved phases are staged),
plus any surrounding code it needs. Reviewers are read-only: they never edit files.
Report only real, specific findings, each with file:line and a concrete fix. If nothing is wrong, say "pass".

Severity:
- `blocker`: broken behavior, data-loss risk, a security hole, the build or lint failing, a lost feature.
- `major`: a WCAG AA failure, a clear UX regression on mobile or desktop, a performance regression, a missing permission check.
- `minor`: polish. Report it, but it does not block the phase.

## 1. Code reviewer (senior engineer)
- Correctness: logic, edge cases, null/undefined handling, async errors, React hooks rules, stale state, keys.
- Nothing that used to work is broken. Routes, API contracts and field names are unchanged unless that was intended.
- Readability, no dead code, no duplication that an existing helper already covers. Follows `CLAUDE.md`.
- Run `cd frontend && npm run lint && npm run build`. Any error is a blocker.
- Run backend checks such as `node --check` and the `node --test` unit tests.

## 2. Client (the real users, in Spanish)
Walk through the changed screens in four roles:
- **Admin** at a desk, on a 1440px screen.
- **Operador** on a tablet.
- **Conductor** on a 360px Android phone, outdoors, in a hurry, possibly with a weak connection.
- **Vendedor** checking the forecast on an iPhone.

Ask yourself:
- Can I find the main action within 3 seconds?
- Is any text cut off or overflowing, or is there horizontal scroll on the page?
- Are labels clear Spanish with accents?
- Do errors tell me what to do next?
- Does anything I relied on look gone or moved without reason?
- Does it look polished and trustworthy, "like a professional product"?

Judge from the code and CSS: breakpoints, widths, `min-width`, flex wrap, font sizes.

## 3. Hacker
Follow the attacker checklist in the `verdemex-security` skill against the changed backend and frontend code. Also check whether
the change introduced any way to **delete or corrupt database data**. That is always a blocker.

## 4. Accessibility and performance auditor
- WCAG 2.2 AA: contrast (compute it), focus visibility, keyboard reachability, modal focus trapping, labels, alt text,
  heading order, `prefers-reduced-motion`, touch targets of at least 44px.
- Performance: the initial JS chunk (check the `npm run build` output; the target is under 250 kB minified for the entry),
  route-level lazy loading, heavy libraries imported dynamically, no needless re-renders or N+1 fetches added.
- SEO basics: a title, `noindex`, the favicon, `lang="es"`.

## Output (every persona)
```json
{ "persona": "...", "verdict": "pass|fail", "findings": [ { "severity": "blocker|major|minor", "file": "...", "line": 0, "issue": "...", "fix": "..." } ] }
```
The verdict is `fail` if there is any blocker or major finding.
