import { filterRepos, type GitRepo, tagCounts } from '@shared/git'
import { Pencil, Search, ShieldOff } from 'lucide-react'
import { useState } from 'react'
import { Badge, chip, Empty, field, iconBtn, ListRow, listBox } from '../../components/ui'

/** Elenco delle repo salvate a tutta larghezza: ricerca, filtro per tag, apri, modifica, togli. */
export function RepoList({
  repos,
  activeId,
  onOpen,
  onEdit,
  onRemove,
}: {
  repos: GitRepo[] | null
  activeId: string | null
  onOpen: (repo: GitRepo) => void
  onEdit: (repo: GitRepo) => void
  onRemove: (repo: GitRepo) => void
}) {
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  if (!repos) return <p className="text-slate-500 text-sm">Leggo le repo…</p>
  if (repos.length === 0)
    return <Empty>Nessuna repo: crea o clona la prima con «Nuova repo», oppure «Aggiungi repository».</Empty>

  const tags = tagCounts(repos)
  const shown = filterRepos(repos, query, tagFilter)
  const same = (t: string) => tagFilter?.toLowerCase() === t.toLowerCase()

  return (
    <div className="min-h-0 space-y-3 overflow-y-auto pb-10">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <Search
            size={14}
            className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-2 text-slate-500"
          />
          <input
            type="search"
            aria-label="Cerca repository"
            placeholder="Cerca per nome, percorso, descrizione, tag…"
            className={`${field} pl-7`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {tags.length > 0 && (
          <ul aria-label="Filtra per tag" className="flex flex-wrap gap-1">
            {tags.map(({ tag, count }) => (
              <li key={tag}>
                <button
                  type="button"
                  aria-pressed={same(tag)}
                  className={chip(same(tag), true)}
                  onClick={() => setTagFilter(same(tag) ? null : tag)}
                >
                  {tag} <span className="text-slate-500">{count}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <span className="ml-auto text-slate-500 text-xs">
          {shown.length === repos.length ? `${repos.length} repo` : `${shown.length} di ${repos.length} repo`}
        </span>
      </div>
      {shown.length === 0 ? (
        <Empty>Nessuna repo corrisponde ai filtri.</Empty>
      ) : (
        <ul aria-label="Repository" className={listBox}>
          {shown.map((repo) => (
            <ListRow
              key={repo.id}
              active={repo.id === activeId}
              title={
                <span className="flex items-center gap-2">
                  <span className="truncate font-medium">{repo.name}</span>
                  {repo.aiBlocked && (
                    <span title="Non inviata all'AI" role="img" aria-label="Non inviata all'AI">
                      <ShieldOff size={13} className="text-amber-300" />
                    </span>
                  )}
                  {repo.tags.map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </span>
              }
              subtitle={
                <>
                  <span className="block truncate font-mono" title={repo.path}>
                    {repo.path}
                  </span>
                  {repo.description && (
                    <span className="mt-0.5 line-clamp-2 block whitespace-normal text-slate-400">
                      {repo.description}
                    </span>
                  )}
                </>
              }
              onSelect={() => onOpen(repo)}
              actions={
                <button
                  type="button"
                  className={iconBtn}
                  title="Descrizione e tag"
                  aria-label={`Descrizione e tag di ${repo.name}`}
                  onClick={() => onEdit(repo)}
                >
                  <Pencil size={14} />
                </button>
              }
              onDelete={() => onRemove(repo)}
              deleteLabel={`Rimuovi ${repo.name} dall'elenco`}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
