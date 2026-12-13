/** Applicazione di un file di patch alla repo: tipi e controlli puri (niente Node, usabili dal renderer). */

/** Dimensione massima del file di patch letto dal disco. */
export const MAX_PATCH_BYTES = 2 * 1024 * 1024

export interface PatchFile {
  path: string
  /** Righe aggiunte; null per i file binari. */
  added: number | null
  /** Righe tolte; null per i file binari. */
  deleted: number | null
}

export interface PatchPreview {
  files: PatchFile[]
  /** Vero se la patch si applica senza conflitti alla repo così com’è. */
  applies: boolean
  /** Perché non si applica (vuoto se si applica). */
  problem: string
}

/** Un file di diff unificato contiene almeno una di queste righe (anche in fondo a un’email di patch). */
export function looksLikePatch(text: string): boolean {
  return /^(diff --git |--- |@@ |GIT binary patch|Binary files )/m.test(text)
}

/** Righe di `git apply --numstat`: «aggiunte<TAB>tolte<TAB>percorso»; «-» per i binari. */
export function parseApplyNumstat(text: string): PatchFile[] {
  const files: PatchFile[] = []
  for (const line of text.split('\n')) {
    const parts = line.split('\t')
    if (parts.length < 3) continue
    const [added, deleted] = parts
    const path = parts.slice(2).join('\t')
    if (!path) continue
    const binary = added === '-' || deleted === '-'
    files.push({
      path,
      added: binary ? null : Number(added),
      deleted: binary ? null : Number(deleted),
    })
  }
  return files
}
