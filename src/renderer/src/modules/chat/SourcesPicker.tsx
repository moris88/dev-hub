import type { Alarm } from '@shared/alarms'
import {
  ALL_SOURCES,
  CHAT_SOURCES,
  type ChatData,
  type ChatPicks,
  type ChatSourceId,
  type ChatSources,
  type ChatState,
  normalizePicks,
  normalizeSources,
  type PickItem,
  pickableItems,
} from '@shared/chat'
import type { GitRepo } from '@shared/git'
import type { SqlConnection, SqlCsvFile, SqlQuery } from '@shared/sql'
import type { CountdownTimer } from '@shared/timers'
import { useAtomValue } from 'jotai'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { chip, fieldFixed } from '../../components/ui'
import {
  contactsAtom,
  docsAtom,
  emailsAtom,
  estimatesAtom,
  notesAtom,
  projectsAtom,
  promptsAtom,
  requestsAtom,
  snippetsAtom,
  sprintsAtom,
  tasksAtom,
} from '../../store/atoms'
import { diagramsAtom } from '../../store/diagrams'

const MAX_LISTED = 200

export interface SourcesChange {
  sources: ChatSources
  picks: ChatPicks
}

/** Elenco di un gruppo: scegli i singoli elementi, o tutti quelli con un tag / progetto / sprint. */
function ItemPicker({
  group,
  items,
  chosen,
  onChange,
}: {
  group: ChatSourceId
  items: PickItem[]
  /** Id inclusi; null = tutti. */
  chosen: string[] | null
  onChange: (ids: string[] | null) => void
}) {
  const [query, setQuery] = useState('')
  const allIds = useMemo(() => items.map((i) => i.id), [items])
  const set = useMemo(() => new Set(chosen ?? allIds), [chosen, allIds])
  const facets = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const i of items) for (const f of i.facets) map.set(f, [...(map.get(f) ?? []), i.id])
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'it'))
  }, [items])
  const q = query.trim().toLowerCase()
  const visible = items.filter((i) => !q || i.label.toLowerCase().includes(q))

  /** Aggiunge o toglie degli id; se alla fine sono tutti selezionati si torna a «tutti». */
  const apply = (ids: string[], on: boolean) => {
    const next = new Set(set)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    onChange(next.size === allIds.length ? null : allIds.filter((id) => next.has(id)))
  }

  return (
    <div className="mt-2 space-y-2 border border-slate-800 p-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={`Cerca tra ${group}`}
          className={`${fieldFixed} min-w-0 flex-1`}
          placeholder="Cerca…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button
          type="button"
          className="text-emerald-400 text-xs hover:underline"
          onClick={() => onChange(null)}
        >
          Tutti
        </button>
        <button
          type="button"
          className="text-emerald-400 text-xs hover:underline"
          onClick={() => onChange([])}
        >
          Nessuno
        </button>
      </div>
      {facets.length > 0 && (
        <div role="group" aria-label="Seleziona un gruppo di elementi" className="flex flex-wrap gap-1">
          {facets.map(([facet, ids]) => {
            const all = ids.every((id) => set.has(id))
            return (
              <button
                key={facet}
                type="button"
                aria-pressed={all}
                title={`${ids.length} elementi`}
                className={chip(all, true)}
                onClick={() => apply(ids, !all)}
              >
                {facet} ({ids.length})
              </button>
            )
          })}
        </div>
      )}
      <ul className="max-h-48 space-y-0.5 overflow-y-auto">
        {visible.slice(0, MAX_LISTED).map((i) => (
          <li key={i.id}>
            <label className="flex items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                className="accent-emerald-600"
                checked={set.has(i.id)}
                onChange={(e) => apply([i.id], e.target.checked)}
              />
              <span className="min-w-0 flex-1 truncate">{i.label}</span>
              {i.hint && <span className="shrink-0 text-slate-500 text-xs">{i.hint}</span>}
            </label>
          </li>
        ))}
        {visible.length === 0 && <li className="text-slate-500 text-xs">Nessun elemento.</li>}
        {visible.length > MAX_LISTED && (
          <li className="text-slate-500 text-xs">
            Altri {visible.length - MAX_LISTED} elementi: restringi la ricerca.
          </li>
        )}
      </ul>
    </div>
  )
}

/** Dati inviati all'AI: per gruppo (checkbox) e, volendo, per singolo elemento. Meno dati = meno token. */
export function SourcesPicker({
  state,
  disabled,
  onChange,
}: {
  state: ChatState
  disabled: boolean
  onChange: (change: SourcesChange) => void
}) {
  const projects = useAtomValue(projectsAtom)
  const sprints = useAtomValue(sprintsAtom)
  const tasks = useAtomValue(tasksAtom)
  const notes = useAtomValue(notesAtom)
  const documents = useAtomValue(docsAtom)
  const emails = useAtomValue(emailsAtom)
  const estimates = useAtomValue(estimatesAtom)
  const snippets = useAtomValue(snippetsAtom)
  const requests = useAtomValue(requestsAtom)
  const prompts = useAtomValue(promptsAtom)
  const contacts = useAtomValue(contactsAtom)
  const diagrams = useAtomValue(diagramsAtom) ?? []
  const [extra, setExtra] = useState<{ alarms: Alarm[]; timers: CountdownTimer[]; repos: GitRepo[] }>({
    alarms: [],
    timers: [],
    repos: [],
  })
  const [sqlData, setSqlData] = useState<{
    queries: SqlQuery[]
    connections: SqlConnection[]
    csv: SqlCsvFile[]
  }>({ queries: [], connections: [], csv: [] })
  // Sveglie, timer e repo non sono nello store globale: li leggo una volta all'apertura del selettore.
  useEffect(() => {
    void (async () => {
      try {
        const [alarms, timers, repos] = await Promise.all([
          window.desktop.alarms.list(),
          window.desktop.timers.list(),
          window.desktop.git.repos.list(),
        ])
        setExtra({ alarms, timers, repos })
      } catch {
        // Senza questi dati i gruppi restano vuoti.
      }
    })()
  }, [])
  // I dati SQL non sono nello store globale: li leggo una volta all'apertura del selettore.
  useEffect(() => {
    const sql = window.desktop?.sql
    if (!sql) return
    void (async () => {
      try {
        const [queries, connections, csv] = await Promise.all([
          sql.queries.list(),
          sql.connections.list(),
          sql.csv.list(),
        ])
        setSqlData({ queries, connections, csv })
      } catch {
        // Senza dati SQL il gruppo resta semplicemente vuoto.
      }
    })()
  }, [])
  const [open, setOpen] = useState<ChatSourceId | null>(null)

  const items = useMemo(() => {
    const data: ChatData = {
      projects,
      sprints,
      tasks,
      notes,
      documents,
      emails,
      estimates,
      snippets,
      requests,
      sqlQueries: sqlData.queries,
      sqlConnections: sqlData.connections,
      sqlCsv: sqlData.csv,
      diagrams,
      prompts,
      contacts,
      alarms: extra.alarms,
      timers: extra.timers,
      gitRepos: extra.repos,
    }
    return pickableItems(data)
  }, [
    projects,
    sprints,
    tasks,
    notes,
    documents,
    emails,
    estimates,
    snippets,
    requests,
    sqlData,
    diagrams,
    prompts,
    contacts,
    extra,
  ])

  const sources = normalizeSources(state.sources)
  const picks = normalizePicks(state.picks)
  const active = CHAT_SOURCES.filter((s) => sources[s.id]).length

  const change = (next: Partial<SourcesChange>) =>
    onChange({ sources: next.sources ?? sources, picks: next.picks ?? picks })
  const setPicks = (group: ChatSourceId, ids: string[] | null) => {
    const next = { ...picks }
    if (ids) next[group] = ids
    else delete next[group]
    change({ picks: next })
  }
  const allOn = () => onChange({ sources: { ...ALL_SOURCES }, picks: {} })
  const allOff = () =>
    onChange({
      sources: normalizeSources(Object.fromEntries(CHAT_SOURCES.map((s) => [s.id, false]))),
      picks: {},
    })

  return (
    <details className="border border-slate-800 px-3 py-2 text-sm">
      <summary className="cursor-pointer text-slate-300">
        Dati nel contesto ({active}/{CHAT_SOURCES.length})
      </summary>
      <fieldset className="mt-2 space-y-1" disabled={disabled}>
        <legend className="sr-only">Dati inclusi nel contesto</legend>
        {CHAT_SOURCES.map((s) => {
          const list = items[s.id]
          const chosen = picks[s.id] ?? null
          const count = chosen ? list.filter((i) => chosen.includes(i.id)).length : list.length
          const expanded = open === s.id && sources[s.id]
          return (
            <div key={s.id}>
              <div className="flex items-center gap-2">
                <label className="flex w-32 items-center gap-2 text-slate-300">
                  <input
                    type="checkbox"
                    className="accent-emerald-600"
                    checked={sources[s.id]}
                    onChange={() => change({ sources: { ...sources, [s.id]: !sources[s.id] } })}
                  />
                  {s.label}
                </label>
                <span className="text-slate-500 text-xs">
                  {sources[s.id]
                    ? chosen
                      ? `${count} di ${list.length}`
                      : `tutti (${list.length})`
                    : 'escluso'}
                </span>
                {sources[s.id] && list.length > 0 && (
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={`Scegli gli elementi: ${s.label}`}
                    className="flex items-center gap-1 text-emerald-400 text-xs hover:underline"
                    onClick={() => setOpen(expanded ? null : s.id)}
                  >
                    {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Scegli
                  </button>
                )}
              </div>
              {expanded && (
                <ItemPicker
                  group={s.id}
                  items={list}
                  chosen={chosen}
                  onChange={(ids) => setPicks(s.id, ids)}
                />
              )}
            </div>
          )
        })}
        <div className="flex gap-3 pt-1 text-xs">
          <button type="button" className="text-emerald-400 hover:underline" onClick={allOn}>
            Tutti
          </button>
          <button type="button" className="text-emerald-400 hover:underline" onClick={allOff}>
            Nessuno
          </button>
        </div>
        <p className="text-slate-500 text-xs">
          Vale per questa conversazione (le nuove partono uguali). Con «Scegli» includi solo certi task,
          sprint, note, email, documenti, snippet, richieste API o elementi SQL, anche per tag, progetto o
          sprint. Meno dati, meno token a ogni domanda.
        </p>
      </fieldset>
    </details>
  )
}
