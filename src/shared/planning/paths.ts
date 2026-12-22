/** Dove stanno i file di un planning (puro). */
import type { DocName } from './types'

/** Cartella dei planning: dentro `.devhub`, quindi fuori da git (`info/exclude`). */
export const PLANNING_ROOT = '.devhub/plans'
/** Planning creati prima dello spostamento sotto `.devhub`. */
const LEGACY_ROOT = 'planning'
export const ATTACH_DIR = 'allegati'
export const RECAP_FILE = 'RECAP.md'
/** Il contesto del progetto scritto dall'app nel passo Contesto (diverso da RECAP.md, che viene dai PDF). */
export const CONTEXT_FILE = 'CONTEXT.md'
export const MAX_CONTEXT_CHARS = 60_000
export const MAX_ATTACHMENTS = 10
export const MAX_ATTACH_BYTES = 20 * 1024 * 1024
/** Testo dei PDF mandato all'AI per scrivere RECAP.md. */
export const MAX_RECAP_SOURCE_CHARS = 150_000

const DIR_NAME = /^[a-z0-9][a-z0-9-]{0,79}$/

/** `.devhub/plans/<nome>` (o il vecchio `planning/<nome>`) con nome semplice: niente percorsi né caratteri strani. */
export function isPlanDir(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const root = [PLANNING_ROOT, LEGACY_ROOT].find((r) => v.startsWith(`${r}/`))
  return !!root && DIR_NAME.test(v.slice(root.length + 1))
}

/** CLAUDE.md e README.md sono del progetto; gli altri documenti stanno nella cartella del planning. */
export function docRel(dir: string, name: DocName): string {
  return dir && name !== 'CLAUDE' && name !== 'README' ? `${dir}/${name}.md` : `${name}.md`
}

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '')

/** Nome della cartella: data e titolo (dalla prima riga dei requisiti), altrimenti un pezzo dell'id. */
export function planDirName(now: Date, title: string, id: string): string {
  const day = now.toISOString().slice(0, 10)
  return `${PLANNING_ROOT}/${day}-${
    slug(title) ||
    id
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 8)
  }`
}

/** Nome sicuro per un PDF allegato. */
export function attachmentName(original: string): string | null {
  const base = original.replace(/^.*[\\/]/, '')
  if (!/\.pdf$/i.test(base)) return null
  const clean = base
    .slice(0, -4)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 80)
  return clean ? `${clean}.pdf` : null
}
