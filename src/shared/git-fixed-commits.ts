/**
 * Commit proposti senza AI: un commit per tipo di file non di codice (documentazione, configurazione,
 * dipendenze, dati e risorse). Codice puro e testato: nessuna chiamata all'AI, messaggi fissi.
 */
import type { CommitSplit } from './git-commit-prompt'

export type FixedKind = 'docs' | 'config' | 'deps' | 'data'

/** Ordine fisso dei commit proposti. */
export const FIXED_ORDER: FixedKind[] = ['docs', 'config', 'deps', 'data']

const TEXT: Record<FixedKind, { message: Record<'it' | 'en', string>; reason: Record<'it' | 'en', string> }> =
  {
    docs: {
      message: { it: 'docs: aggiorna la documentazione', en: 'docs: update documentation' },
      reason: { it: 'File di documentazione (md, txt…)', en: 'Documentation files (md, txt…)' },
    },
    config: {
      message: { it: 'chore: aggiorna la configurazione', en: 'chore: update configuration' },
      reason: {
        it: 'File di configurazione (json, yaml, toml…)',
        en: 'Configuration files (json, yaml, toml…)',
      },
    },
    deps: {
      message: { it: 'chore: aggiorna le dipendenze', en: 'chore: update dependencies' },
      reason: { it: 'Lockfile delle dipendenze', en: 'Dependency lockfiles' },
    },
    data: {
      message: { it: 'chore: aggiorna dati e risorse', en: 'chore: update data and assets' },
      reason: { it: 'Dati, documenti, database e immagini', en: 'Data, documents, databases and images' },
    },
  }

const LOCKFILE = /\.lock$|^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml)$/
const DOCS = /\.(md|mdx|markdown|txt|rst)$/
const CONFIG = /\.(json|jsonc|json5|ya?ml|toml|ini|cfg|conf|xml|properties)$/
const DATA =
  /\.(db|sqlite3?|sql|mdb|accdb|csv|pptx|docx|xlsx|odt|ods|odp|pdf|rtf|png|jpe?g|gif|webp|ico|svg)$/

/**
 * Tipo del file per il commit fisso, o null se non va raggruppato (codice, file `.env` con segreti,
 * tipi sconosciuti). I `.env` non finiscono mai in un commit proposto.
 */
export function fixedKindOf(path: string): FixedKind | null {
  const name = (path.replace(/\\/g, '/').split('/').pop() ?? '').toLowerCase()
  if (/^\.env(\.|$)/.test(name)) return null
  if (LOCKFILE.test(name)) return 'deps'
  if (DOCS.test(name)) return 'docs'
  if (DATA.test(name)) return 'data'
  if (CONFIG.test(name)) return 'config'
  return null
}

/** Un gruppo per tipo, nell'ordine fisso. `left` sono i file che restano senza commit proposto. */
export function fixedCommitGroups(
  paths: string[],
  language: 'it' | 'en',
): { groups: CommitSplit[]; left: string[] } {
  const groups: CommitSplit[] = []
  for (const kind of FIXED_ORDER) {
    const files = paths.filter((p) => fixedKindOf(p) === kind)
    if (files.length === 0) continue
    groups.push({
      files,
      message: TEXT[kind].message[language],
      reason: TEXT[kind].reason[language],
    })
  }
  const left = paths.filter((p) => fixedKindOf(p) === null)
  return { groups, left }
}
