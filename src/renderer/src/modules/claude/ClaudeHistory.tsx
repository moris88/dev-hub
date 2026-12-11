import { type ClaudeProjectInfo, filterProjects, projectLabel } from '@shared/claude-history'
import { Brain, MessagesSquare, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Empty, field, iconBtn, ListRow, listBox, Tabs } from '../../components/ui'
import { MemoryPane } from './MemoryPane'
import { SessionsPane } from './SessionsPane'

/** Memoria e sessioni di Claude Code per progetto, lette da ~/.claude/projects in sola lettura. */
export function ClaudeHistory() {
  const [projects, setProjects] = useState<ClaudeProjectInfo[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [id, setId] = useState('')
  const [tab, setTab] = useState<'sessions' | 'memory'>('sessions')

  const load = useCallback(async () => {
    setError('')
    try {
      const list = await window.desktop.claudeCode.projects()
      setProjects(list)
      setId((cur) => (list.some((p) => p.id === cur) ? cur : (list[0]?.id ?? '')))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setProjects([])
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  if (!projects) return <p className="text-slate-500 text-sm">Leggo i progetti…</p>
  const shown = filterProjects(projects, query)
  const active = projects.find((p) => p.id === id)

  return (
    <div className="flex flex-col gap-3">
      <p className="text-slate-400 text-sm">
        Sessioni e memoria salvate da Claude Code (terminale, app desktop, VS Code…) in{' '}
        <span className="font-mono">~/.claude/projects</span>. Qui non si modifica nulla: puoi solo eliminare
        per sempre una sessione, dopo una conferma. Le chat di claude.ai non sono salvate sul computer.
      </p>
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input
              aria-label="Cerca un progetto"
              className={field}
              placeholder="Cerca per cartella…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button
              type="button"
              className={iconBtn}
              aria-label="Aggiorna"
              title="Aggiorna"
              onClick={() => void load()}
            >
              <RefreshCw size={14} />
            </button>
          </div>
          {shown.length === 0 ? (
            <Empty>Nessun progetto.</Empty>
          ) : (
            <ul className={`${listBox} max-h-[70vh] overflow-y-auto`}>
              {shown.map((p) => (
                <ListRow
                  key={p.id}
                  active={p.id === id}
                  onSelect={() => setId(p.id)}
                  title={projectLabel(p)}
                  subtitle={`${p.sessions} sessioni · ${p.memories} memorie · ${new Date(p.updatedAt).toLocaleDateString('it-IT')}`}
                />
              ))}
            </ul>
          )}
        </div>
        {active ? (
          <div className="flex min-w-0 flex-col gap-3">
            <p className="break-all font-mono text-slate-400 text-xs">{active.cwd || active.id}</p>
            <Tabs
              inline
              label="Contenuto del progetto"
              tabs={[
                {
                  id: 'sessions',
                  icon: MessagesSquare,
                  label: 'Sessioni',
                  badge: active.sessions,
                  badgeLabel: `${active.sessions} sessioni`,
                },
                {
                  id: 'memory',
                  icon: Brain,
                  label: 'Memoria',
                  badge: active.memories,
                  badgeLabel: `${active.memories} memorie`,
                },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === 'sessions' ? (
              <SessionsPane key={active.id} projectId={active.id} onDeleted={() => void load()} />
            ) : (
              <MemoryPane key={active.id} projectId={active.id} />
            )}
          </div>
        ) : (
          <Empty>Scegli un progetto.</Empty>
        )}
      </div>
    </div>
  )
}
