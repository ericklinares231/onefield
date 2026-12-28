---
name: ship-feature
description: Run OneField's review routine on the current feature branch (CLAUDE.md "Review routine") and prepare the merge, stopping before the merge to ask the owner. Use when a feature is built and the owner says to ship it, review it, or get it ready to merge.
---

# Ship a feature (stops before the merge)

The routine is CLAUDE.md's "Review routine"; this runs it in order and never skips a
step silently. If a step can't run, say so and why, and put that in the merge message.

1. **Done definition.** Restate the plan's "done" (screens, tests, screenshots). Set the
   feature's finish line with /goal if this Claude Code has it.
2. **Prove it.**
   - `npm run typecheck`, `npm run lint`, `npm test`: show the result lines.
   - Every new migration: its tests/db SQL file in a rolled-back trial on the database
     (never applied live without the owner's words "apply the … migration").
   - The whole browser suite on a local build (`npm run build`, `npx next start`, then
     `npm run e2e`) against the database with test accounts (@example.test only): every
     test passes, including every-button.spec.mjs (every page and button, each role, computer
     and phone). Show the result line. Screenshot every new or changed screen into
     ~/Documents/OneField-reports/screenshots/<feature>/.
3. **Edge cases.** New field screens against docs/launch/edge-case-tests.md; add the
   unit-testable ones to tests/checks/what-users-try.test.ts.
4. **/code-review** on main...<branch>. Fix each finding, or write one line on why not.
5. **/security-review** (required for migrations, RLS, routes, sign-in, uploads, AI
   prompts). Fix every finding. The spec-checker and security-checker agents may help.
6. **Speed.** New field screens on throttled slow 4G: a response within 0.5 s.
7. **Docs.** docs/structure.md, docs/decisions.md, and an entry at the top of
   docs/handoff/from-terminal.md.
8. **Stop.** Show the owner: what was built, each check and its result, the commits,
   any migration waiting for their yes, and the proposed merge message (the checks that
   ran and what they found). Ask "merge?" and wait. Never merge or push without it.

Proof before done: never say a step passed without showing its output.
