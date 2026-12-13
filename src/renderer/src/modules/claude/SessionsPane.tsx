import type { ClaudeSessionInfo, ClaudeSessionView } from '@shared/claude-history'
import { formatSize } from '@shared/node-modules'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnSecondary,
  Empty,
  field,
  iconBtnDanger,
  ListRow,
  listBox,
} from '../../components/ui'

const when = (iso: string) => (iso ? new Date(iso).toLocaleString('it-IT') : '')

/** Sessioni del progetto e, scelta una, la sua trascrizione in sola lettura. */
export function SessionsPane({ projectId, onDeleted }: { projectId: string; onDeleted?: () => void }) {
  const [list, setList] = useState<ClaudeSessionInfo[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<ClaudeSessionView | null>(null)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    window.desktop.claudeCode
      .sessions(projectId)
      .then(setList)
      .catch((e) => {
        setError(e instanceof Error ? e.message : String(e))
        setList([])
      })
  }, [projectId])

  const show = async (id: string) => {
    setLoading(true)
    setError('')
    try {
      setOpen(await window.desktop.claudeCode.session(projectId, id))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  const remove = async (s: Pick<ClaudeSessionInfo, 'id' | 'title'>) => {
    const ok = await askConfirm({
      title: 'Eliminare la sessione?',
      text: `«${s.title}» verrà eliminata per sempre dal computer: non si potrà recuperare né riprendere con /resume.`,
      confirmLabel: 'Elimina per sempre',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.claudeCode.deleteSession(projectId, s.id)
      setList((l) => (l ?? []).filter((x) => x.id !== s.id))
      setOpen((o) => (o?.info.id === s.id ? null : o))
      onDeleted?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (!list) return <p className="text-slate-500 text-sm">Leggo le sessioni…</p>
  if (open)
    return <Transcript view={open} onBack={() => setOpen(null)} onDelete={() => void remove(open.info)} />
  const q = query.trim().toLowerCase()
  const shown = q ? list.filter((s) => s.title.toLowerCase().includes(q)) : list
  return (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" className="text-red-300 text-sm">
          {error}
        </p>
      )}
      <input
        aria-label="Cerca una sessione"
        className={field}
        placeholder="Cerca nel titolo…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {loading && <p className="text-slate-500 text-xs">Apro la sessione…</p>}
      {shown.length === 0 ? (
        <Empty>Nessuna sessione.</Empty>
      ) : (
        <ul className={`${listBox} max-h-[60vh] overflow-y-auto`}>
          {shown.map((s) => (
            <ListRow
              key={s.id}
              onSelect={() => void show(s.id)}
              onDelete={() => void remove(s)}
              deleteLabel="Elimina per sempre"
              title={s.title}
              subtitle={[when(s.updatedAt), s.app, formatSize(s.size)].filter(Boolean).join(' · ')}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function Transcript({
  view,
  onBack,
  onDelete,
}: {
  view: ClaudeSessionView
  onBack: () => void
  onDelete: () => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnSecondary} onClick={onBack}>
          <ArrowLeft size={14} /> Sessioni
        </button>
        <span className="min-w-0 flex-1 truncate font-medium">{view.info.title}</span>
        {view.info.app && <Badge>{view.info.app}</Badge>}
        <button
          type="button"
          className={iconBtnDanger}
          aria-label="Elimina per sempre"
          title="Elimina per sempre"
          onClick={onDelete}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <p className="text-slate-500 text-xs">
        Iniziata {when(view.info.startedAt)} · {view.messages.length} messaggi · id{' '}
        <span className="font-mono">{view.info.id}</span>
        {view.truncated && ' · mostrata solo una parte (sessione molto lunga)'}
      </p>
      <ol className="flex max-h-[65vh] flex-col gap-2 overflow-y-auto">
        {view.messages.map((m, i) => (
          <li
            key={i}
            className={`border p-2 ${m.role === 'user' ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-800'}`}
          >
            <p className="mb-1 text-slate-500 text-xs">
              {m.role === 'user' ? 'Tu' : 'Claude'} · {when(m.timestamp)}
            </p>
            <p className="whitespace-pre-wrap wrap-break-word text-sm">{m.text}</p>
          </li>
        ))}
      </ol>
    </div>
  )
}
