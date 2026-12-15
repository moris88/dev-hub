---

name: verify
description: Run the full pre-commit verification (lint, format, types, tests with coverage, build, audit) and propose a Conventional Commit message. Use before proposing any commit or when asked to verify the project.
---

# Verify

Run these steps in order and report each result (pass/fail with the relevant output):

1. `pnpm lint --write --unsafe`
2. `pnpm exec tsc --noEmit`
3. `pnpm exec vitest --run --coverage` (thresholds 80%: never lower them)
4. `pnpm build`
5. `pnpm audit --audit-level=critical`
   - `critical` with a non-breaking fix: apply it, then re-run steps 1-5.
   - No fix or breaking fix: run `gh issue list` to avoid duplicates, then propose an issue (title, body, labels) and wait for confirmation; fall back to `BUGS.md` if `gh` is unavailable.

If a step fails because of pre-existing problems unrelated to the current change, say so explicitly instead of fixing them.

When everything passes:

- Check the current branch: never commit on `main` (branch naming `feature/issue-123-short-description` or `fix/...`).
- Propose a Conventional Commit message based on `git diff --staged` (or `git diff`) and wait for explicit confirmation. Never run `git push`.
