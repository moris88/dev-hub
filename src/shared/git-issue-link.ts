// Collegamento tra issue GitHub e ramo di correzione (puro: usato da renderer e main).

const MAX_SLUG = 40

/** Nome del ramo per correggere una issue: `fix/issue-N-titolo-in-slug`. */
export function issueBranchName(number: number, title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG)
    .replace(/-+$/g, '')
  return slug ? `fix/issue-${number}-${slug}` : `fix/issue-${number}`
}

/** Numero della issue dal nome del ramo (null se il ramo non è di una issue). */
export function issueFromBranch(branch: string): number | null {
  const match = /^fix\/issue-(\d+)(?:-|$)/.exec(branch)
  return match ? Number(match[1]) : null
}

/** Aggiunge «Closes #N» al corpo della PR, se il corpo non chiude già la issue. */
export function withClosingKeyword(body: string, number: number): string {
  const closing = new RegExp(`\\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\\s+#${number}\\b`, 'i')
  if (closing.test(body)) return body
  const line = `Closes #${number}`
  return body.trim() ? `${body.trimEnd()}\n\n${line}` : line
}
