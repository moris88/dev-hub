---

name: commit
description: Split all current git changes (staged, unstaged and untracked) into logical Conventional Commits, propose them for confirmation, then create them. Use when the user asks to commit the current diff or work in progress.
---

# Commit

## 1. Check the state

- Run `git branch --show-current`. If it is `main`, stop: propose a branch name (`feature/issue-123-short-description` or `fix/...`) and wait for confirmation before creating it.
- Run `git status --short` and `git diff HEAD --stat`, then read the diffs (`git diff HEAD`, plus untracked files). If there is nothing to commit, say so and stop.
- Ignore line-ending-only changes (check with `git diff --ignore-cr-at-eol`): they are not real changes.
- Never stage secrets (`.env*`, `.npmrc`, `*.pem`, `*.key`) or generated files (`app/`, `dist/`, `coverage/`, root `*.html`). If any are modified, warn the user.

## 2. Group the changes

Split the changes into the smallest set of logical commits: each commit does one thing and leaves the project working. Typical groups: a feature with its tests, a fix, dependency updates (`package.json` + `pnpm-lock.yaml` together), docs, tooling/config.

If a file contains changes belonging to different groups, put it in the commit it mostly belongs to and say so (no interactive `git add -p`).

## 3. Propose the plan and wait

Show a numbered plan, in Italian, one entry per commit:

```text
1. feat(pages): add OfferteClienti page
   - src/pages/OfferteClienti.tsx
   - tests/pages/OfferteClienti.test.tsx
   - widget.config.json
```

Message rules (enforced by commitlint, see `commitlint.config.mjs`):

- Conventional Commits, English, imperative, lower-case subject, max 100 characters.
- Scope from the `scope-enum` list in `commitlint.config.mjs`.
- Add `Refs #<n>` in the body when the branch name contains an issue number.
- Add a short bullet body only when the commit touches several areas.
- Flag breaking changes with `!` and a `BREAKING CHANGE:` footer.

Then **stop and wait for explicit confirmation**. Apply any change the user asks for to the plan before proceeding.

## 4. Create the commits

For each confirmed commit, in order:

1. `git add <files>` (only the listed files).
2. `git commit -m "<subject>" -m "<body>"`.
3. If the pre-commit hook fails (lint-staged, secretlint, tests, commitlint), show the error, fix only what is caused by the committed changes, and retry. If the fix is not obvious or out of scope, stop and ask. Never use `--no-verify`.

## 5. Report

Show `git log --oneline -<n>` and `git status --short`. Never run `git push`, never amend or rewrite existing commits.
