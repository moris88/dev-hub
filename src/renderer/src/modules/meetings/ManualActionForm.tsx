import type { MeetingGroup, MeetingRow } from '@shared/meeting-groups'
import type { ProjectMeetings } from '@shared/meetings'
import { Plus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { btnPrimary, field, useToast } from '../../components/ui'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>
type Target = { key: string; row: MeetingRow }

/**
 * Crea a mano un'azione: solo il testo, in un'area di testo. Con `fixed` la riunione è già nota (lettore del PDF),
 * altrimenti si sceglie tra le riunioni dei gruppi.
 */
export function ManualActionForm({
  groups = [],
  run,
  fixed,
}: {
  groups?: MeetingGroup[]
  run: Run
  fixed?: Target
}) {
  const toast = useToast()
  const options = groups.flatMap((group) =>
    group.meetings.map((row) => ({
      key: group.key,
      row,
      label: `${group.name} · ${row.title}${row.date ? ` (${row.date})` : ''}`,
    })),
  )
  const [choice, setChoice] = useState('0')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const target: Target | undefined = fixed ?? options[Number(choice)] ?? options[0]

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!target || !text.trim()) return
    setBusy(true)
    void run(() =>
      window.desktop.meetings.addAction(
        target.key,
        { id: target.row.id, source: target.row.source, title: target.row.title, date: target.row.date },
        { text: text.trim(), owner: '', due: '' },
      ),
    )
      .then((pm) => {
        if (!pm) return
        setText('')
        toast('success', 'Azione aggiunta.')
      })
      .finally(() => setBusy(false))
  }

  if (!target) {
    return <p className="text-slate-500 text-sm">Per aggiungere un'azione serve prima una riunione.</p>
  }

  return (
    <form onSubmit={submit} className="space-y-3 border border-slate-800 bg-slate-900 p-3">
      {!fixed && (
        <label className="block font-medium text-slate-400 text-xs">
          Riunione
          <select className={`${field} mt-1.5`} value={choice} onChange={(e) => setChoice(e.target.value)}>
            {options.map((item, index) => (
              <option key={`${item.key}-${item.row.id}`} value={index}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block font-medium text-slate-400 text-xs">
        Azione da fare
        <textarea
          className={`${field} mt-1.5`}
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Descrivi cosa va fatto (nuova richiesta, nuova attività, modifica poco impattante)"
        />
      </label>
      <div className="flex justify-end">
        <button type="submit" className={btnPrimary} disabled={busy || !text.trim()}>
          <Plus size={14} /> Aggiungi azione
        </button>
      </div>
    </form>
  )
}
