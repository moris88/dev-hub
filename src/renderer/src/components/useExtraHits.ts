import type { Alarm } from '@shared/alarms'
import type { Diagram } from '@shared/diagram'
import type { GitRepo } from '@shared/git'
import type { SqlQuery } from '@shared/sql'
import { useAtomValue, useSetAtom } from 'jotai'
import { AlarmClock, Bookmark, Contact, Database, GitBranch, Inbox, Network, Pin, Timer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  contactsAtom,
  emailTabAtom,
  focusProjectAtom,
  mailMessagesAtom,
  selectedMailIdAtom,
  sprintsAtom,
  viewAtom,
} from '../store/atoms'
import { browserBookmarksAtom, browserSiteAtom, browserSitesAtom } from '../store/browser'
import { type Hit, norm } from './searchTypes'
import { useOpenInBrowser } from './useOpenInBrowser'

interface Loaded {
  alarms: Alarm[]
  diagrams: Diagram[]
  queries: SqlQuery[]
  repos: GitRepo[]
}

const EMPTY: Loaded = { alarms: [], diagrams: [], queries: [], repos: [] }
const settle = <T>(p: Promise<T[]>) => p.catch((): T[] => [])

/** Dati letti via IPC (non negli atomi): si ricaricano a ogni apertura della ricerca. */
function useLoaded(open: boolean): Loaded {
  const [data, setData] = useState<Loaded>(EMPTY)
  useEffect(() => {
    if (!open) return
    let live = true
    void Promise.all([
      settle(window.desktop.alarms.list()),
      settle(window.desktop.diagrams.list()),
      settle(window.desktop.sql.queries.list()),
      settle(window.desktop.git.repos.list()),
    ]).then(([alarms, diagrams, queries, repos]) => live && setData({ alarms, diagrams, queries, repos }))
    return () => {
      live = false
    }
  }, [open])
  return data
}

/** Risultati delle sezioni non coperte dalla ricerca di base: posta, rubrica, sprint, browser, allarmi, diagrammi, SQL, Git. */
export function useExtraHits(query: string, open: boolean): Hit[] {
  const loaded = useLoaded(open)
  const mail = useAtomValue(mailMessagesAtom)
  const contacts = useAtomValue(contactsAtom)
  const sprints = useAtomValue(sprintsAtom)
  const bookmarks = useAtomValue(browserBookmarksAtom)
  const sites = useAtomValue(browserSitesAtom)
  const setView = useSetAtom(viewAtom)
  const setEmailTab = useSetAtom(emailTabAtom)
  const setMail = useSetAtom(selectedMailIdAtom)
  const setProject = useSetAtom(focusProjectAtom)
  const setSite = useSetAtom(browserSiteAtom)
  const openInBrowser = useOpenInBrowser()

  // biome-ignore lint/correctness/useExhaustiveDependencies: setter stabili e apertura nel browser
  return useMemo(() => {
    const q = norm(query.trim())
    if (!q) return []
    const match = (...parts: (string | undefined)[]) => norm(parts.filter(Boolean).join(' ')).includes(q)
    const out: Hit[] = []
    const add = (h: Hit) => out.push(h)
    const short = (s: string) => s.slice(0, 80).replace(/\s+/g, ' ')

    for (const m of mail)
      if (!m.deletedAt && match(m.subject, m.from, m.text))
        add({
          key: `mail-${m.id}`,
          group: 'Posta',
          title: m.subject || '(senza oggetto)',
          detail: m.from,
          icon: Inbox,
          go: () => {
            setEmailTab('posta')
            setMail(m.id)
            setView('email')
          },
        })
    for (const c of contacts)
      if (match(c.name, c.email, c.company, c.notes, c.tags.join(' ')))
        add({
          key: `contact-${c.id}`,
          group: 'Rubrica',
          title: c.name || c.email,
          detail: [c.email, c.company].filter(Boolean).join(' · '),
          icon: Contact,
          go: () => {
            setEmailTab('rubrica')
            setView('email')
          },
        })
    for (const s of sprints)
      if (!s.deletedAt && match(s.name, s.description))
        add({
          key: `sprint-${s.id}`,
          group: 'Sprint',
          title: s.name,
          detail: short(s.description),
          icon: Timer,
          go: () => {
            if (s.projectId) setProject(s.projectId)
            setView('work')
          },
        })
    for (const s of sites)
      if (match(s.name, s.url))
        add({
          key: `site-${s.id}`,
          group: 'Siti fissati',
          title: s.name,
          detail: s.url,
          icon: Pin,
          go: () => {
            setSite(s.id)
            setView('browser')
          },
        })
    for (const b of bookmarks)
      if (match(b.name, b.url))
        add({
          key: `bm-${b.id}`,
          group: 'Preferiti del browser',
          title: b.name,
          detail: b.url,
          icon: Bookmark,
          go: () => void openInBrowser(b.url),
        })
    for (const a of loaded.alarms)
      if (match(a.label))
        add({
          key: `alarm-${a.id}`,
          group: 'Allarmi',
          title: a.label || 'Allarme',
          icon: AlarmClock,
          go: () => setView('alarms'),
        })
    for (const d of loaded.diagrams)
      if (!d.deletedAt && match(d.title))
        add({
          key: `diagram-${d.id}`,
          group: 'Diagrammi',
          title: d.title,
          icon: Network,
          go: () => setView('diagrams'),
        })
    for (const s of loaded.queries)
      if (!s.deletedAt && match(s.title, s.sql))
        add({
          key: `sql-${s.id}`,
          group: 'Query SQL',
          title: s.title || 'Query',
          detail: short(s.sql),
          icon: Database,
          go: () => setView('sql'),
        })
    for (const r of loaded.repos)
      if (match(r.name, r.path, r.description, r.tags.join(' ')))
        add({
          key: `repo-${r.id}`,
          group: 'Repo Git',
          title: r.name,
          detail: r.path,
          icon: GitBranch,
          go: () => {
            localStorage.setItem('devhub.git.repo', r.id)
            setView('git')
          },
        })
    return out.slice(0, 30)
  }, [query, mail, contacts, sprints, bookmarks, sites, loaded])
}
