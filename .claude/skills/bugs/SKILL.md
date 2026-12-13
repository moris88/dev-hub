---

name: bugs
description: Hunt for possible bugs and write them to BUGS.md in the repo root, ordered by priority (URGENTE, ALTA, MEDIA, BASSA) with title, description, file path, code snippet and proposed fix. Use when asked to look for bugs, risks or runtime errors. Analyses the git diff by default, or the whole src/ when the user says "all" or names a path.
---

# Bugs

## Scope

- Default: files changed in `git diff main...HEAD` plus uncommitted changes.
- `all`: the whole `src/` (plus `scripts/` and config files).
- A path: only that file or folder.

## What to look for

Real defects that can fail at runtime or corrupt data, not style:

- Unhandled async errors, missing `await`, unhandled promise rejections
- Missing null/undefined checks on Zoho or API responses
- Code that assumes `window.ZOHO` exists at module load time
- Effects without cleanup, stale closures, wrong dependency arrays, missing or unstable keys
- Unsafe casts or `any` hiding wrong types
- Security: secrets in code, `dangerouslySetInnerHTML`, unvalidated input
- Accessibility blockers (see `.claude/rules/style.md`)
- Broken config: routes in `widget.config.json` pointing to missing pages, wrong paths in scripts

Read the surrounding code to confirm each finding. Drop anything you cannot confirm; mark plausible but unproven ones with "(da verificare)" in the title.

## Priority

- **URGENTE**: crash, data loss or security hole in a normal flow
- **ALTA**: wrong behaviour in a realistic case, or an accessibility blocker
- **MEDIA**: edge cases, missing error handling with limited impact
- **BASSA**: latent risks, fragile code likely to break later

## Output

Write `BUGS.md` in the repo root, in Italian. If it already exists, keep the entries that are still valid and update or remove the fixed ones. Order entries by priority, then by file:

````markdown
# Bugs

- **Data:** <YYYY-MM-DD>
- **Ambito:** <diff | all | path>

| Priorità | Totale |
| -------- | ------ |
| URGENTE  | n      |
| ALTA     | n      |
| MEDIA    | n      |
| BASSA    | n      |

## [URGENTE] <titolo>

- **Tipo:** bug | code refactoring | report/notice
- **File:** `path/to/file.ts:42`
- **Descrizione:** cosa succede, quando, con quale impatto.

```ts
// codice attuale
```

**Soluzione proposta:**

```ts
// codice corretto
```
````

Do not fix the bugs: only report them. Reply with the totals per priority and link `BUGS.md`. If the user asks, propose GitHub issues for the URGENTE/ALTA entries (`gh issue list` first to avoid duplicates, wait for confirmation before `gh issue create`).
