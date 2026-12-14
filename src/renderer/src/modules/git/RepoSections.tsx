import { type GitSection, searchSections } from '@shared/git-sections'
import {
  Archive,
  CircleDot,
  EyeOff,
  FilePen,
  GitBranch,
  GitMerge,
  GitPullRequest,
  GitPullRequestArrow,
  History,
  type LucideIcon,
  Package,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
  Variable,
  Workflow,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { field, navItem } from '../../components/ui'

const ICONS: Record<GitSection, LucideIcon> = {
  changes: FilePen,
  history: History,
  branches: GitBranch,
  stash: Archive,
  rebase: GitPullRequestArrow,
  merge: GitMerge,
  review: Sparkles,
  release: Tag,
  pulls: GitPullRequest,
  issues: CircleDot,
  actions: Workflow,
  packages: Package,
  audit: ShieldAlert,
  env: Variable,
  ignore: EyeOff,
}

/**
 * Menu verticale delle sezioni della repo, a gruppi, con ricerca: Invio apre la prima trovata,
 * ↑/↓ scorrono quelle trovate, Esc svuota.
 */
export function RepoSections({
  value,
  onChange,
  changes,
  offline = [],
}: {
  value: GitSection
  onChange: (s: GitSection) => void
  /** File modificati, mostrati accanto a «Modifiche». */
  changes: number
  /** Sezioni che richiedono un remoto: senza, sono disabilitate. */
  offline?: GitSection[]
}) {
  const [query, setQuery] = useState('')
  const nav = useRef<HTMLElement>(null)
  const groups = searchSections(query)
  const found = groups.flatMap((g) => g.sections)
  const searching = query.trim() !== ''

  const move = (step: number) => {
    const at = found.findIndex((s) => s.id === value)
    const next = found[(at + step + found.length) % found.length]
    if (next) onChange(next.id)
  }

  return (
    <nav ref={nav} aria-label="Sezioni della repo" className="flex min-h-0 flex-col gap-2">
      <div className="relative">
        <Search
          size={14}
          className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2 text-slate-500"
        />
        <input
          type="search"
          aria-label="Cerca una sezione"
          placeholder="Cerca sezione…"
          className={`${field} pl-7`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && found[0]) {
              e.preventDefault()
              onChange(found[0].id)
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              move(e.key === 'ArrowDown' ? 1 : -1)
            } else if (e.key === 'Escape' && query) {
              e.preventDefault()
              setQuery('')
            }
          }}
        />
      </div>
      <div className="min-h-0 space-y-3 overflow-y-auto">
        {groups.length === 0 && <p className="px-3 py-2 text-slate-500 text-xs">Nessuna sezione trovata.</p>}
        {groups.map((g) => (
          <div key={g.title}>
            <p className="px-3 pb-1 font-medium text-[11px] text-slate-500 uppercase tracking-wide">
              {g.title}
            </p>
            <ul>
              {g.sections.map((s) => {
                const Icon = ICONS[s.id]
                const active = s.id === value
                const count = s.id === 'changes' && changes > 0 ? changes : 0
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      aria-label={
                        count
                          ? `${s.label}, ${count} ${count === 1 ? 'file modificato' : 'file modificati'}`
                          : undefined
                      }
                      className={navItem(active)}
                      disabled={offline.includes(s.id)}
                      title={offline.includes(s.id) ? 'Richiede un remoto: collega un «origin»' : undefined}
                      onClick={() => onChange(s.id)}
                    >
                      <Icon size={15} aria-hidden className="shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{s.label}</span>
                        {searching && <span className="block truncate text-slate-500 text-xs">{s.hint}</span>}
                      </span>
                      {count > 0 && (
                        <span aria-hidden className="bg-emerald-500/20 px-1.5 text-[11px] text-emerald-200">
                          {count > 99 ? '99+' : count}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  )
}
