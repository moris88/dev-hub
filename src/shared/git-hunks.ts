/**
 * Blocchi («hunk») di un diff unificato di un solo file: l'intestazione del file (`diff --git`, `---`, `+++`)
 * e, per ogni blocco, la riga `@@` con le sue righe. Puro: niente Node, usabile dal renderer e dai test.
 */
export interface PatchHunks {
  header: string
  hunks: string[]
}

export function splitHunks(patch: string): PatchHunks {
  const body = patch.endsWith('\n') ? patch.slice(0, -1) : patch
  const lines = body.split('\n')
  const first = lines.findIndex((line) => line.startsWith('@@'))
  if (first === -1) return { header: '', hunks: [] }
  const header = `${lines.slice(0, first).join('\n')}\n`
  const hunks: string[] = []
  let current: string[] = []
  for (const line of lines.slice(first)) {
    if (line.startsWith('@@') && current.length > 0) {
      hunks.push(`${current.join('\n')}\n`)
      current = []
    }
    current.push(line)
  }
  if (current.length > 0) hunks.push(`${current.join('\n')}\n`)
  return { header, hunks }
}

/** Patch completo di un solo blocco (intestazione del file + blocco), pronto per `git apply`. */
export function hunkPatch(patch: string, index: number): string | null {
  const { header, hunks } = splitHunks(patch)
  const hunk = hunks[index]
  return hunk === undefined ? null : `${header}${hunk}`
}
