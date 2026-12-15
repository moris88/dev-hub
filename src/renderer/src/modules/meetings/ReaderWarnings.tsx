import type { MeetingWarning, ProjectMeetings } from '@shared/meetings'
import { Plus, Sparkles, TriangleAlert } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { askConfirm, btnPrimary, btnSecondary, field, SectionTitle, useToast } from '../../components/ui'
import { TextItemEditor } from './TextItemEditor'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/** Avvisi legati a un PDF: si creano, si modificano ed eliminano a mano. */
export function ReaderWarnings({
  groupKey,
  meetingId,
  transcriptId,
  warnings,
  run,
}: {
  groupKey: string
  meetingId: string
  transcriptId: string
  warnings: MeetingWarning[]
  run: Run
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [finding, setFinding] = useState(false)
  const toast = useToast()

  /** L'AI cerca nel PDF decisioni, richieste nuove o cambiate e crea gli avvisi (senza doppioni). */
  const findWithAi = async () => {
    setFinding(true)
    const pm = await run(() => window.desktop.meetings.findWarnings(groupKey, meetingId, transcriptId))
    setFinding(false)
    if (!pm) return
    const added = pm.warnings.filter((w) => w.sourceTranscriptId === transcriptId).length - warnings.length
    if (added > 0)
      toast('success', `Trovati ${added} ${added === 1 ? 'avviso' : 'avvisi'} nella trascrizione.`)
    else toast('info', 'Nessun nuovo avviso importante in questa trascrizione.')
  }

  const add = async (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    setBusy(true)
    const pm = await run(() => window.desktop.meetings.addWarning(groupKey, transcriptId, text.trim()))
    setBusy(false)
    if (pm) setText('')
  }

  const remove = async (warning: MeetingWarning) => {
    const ok = await askConfirm({
      title: 'Elimina avviso',
      text: `«${warning.text}» sarà eliminato.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (ok) await run(() => window.desktop.meetings.removeWarning(groupKey, warning.id))
  }

  return (
    <section aria-label="Avvisi di questa trascrizione" className="space-y-2">
      <SectionTitle>Avvisi da questa riunione ({warnings.length})</SectionTitle>
      <form onSubmit={add} className="space-y-3 border border-slate-800 bg-slate-900 p-3">
        <label className="block font-medium text-slate-400 text-xs">
          Avviso
          <textarea
            className={`${field} mt-1.5`}
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Descrivi una nuova decisione o richiesta importante (Es. decisione contraddetta rispetto alla riunione precedente, nuova richiesta che cambia la situazione)"
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={btnSecondary} disabled={finding} onClick={() => void findWithAi()}>
            <Sparkles size={14} aria-hidden="true" /> {finding ? 'Ricerca in corso…' : 'Cerca avvisi con AI'}
          </button>
          <button type="submit" className={btnPrimary} disabled={busy || !text.trim()}>
            <Plus size={14} /> Aggiungi avviso
          </button>
        </div>
      </form>
      {warnings.length === 0 ? (
        <p className="inline-flex items-center gap-2 text-sm text-slate-500">
          <TriangleAlert size={14} /> Nessun avviso per questa trascrizione.
        </p>
      ) : (
        <ul className="space-y-2">
          {warnings.map((warning) => (
            <li key={warning.id} className="border border-slate-800 bg-slate-900 p-3">
              <TextItemEditor
                text={warning.text}
                onSave={(next) =>
                  run(() => window.desktop.meetings.updateWarning(groupKey, warning.id, next)).then(
                    (pm) => pm !== null,
                  )
                }
                onDelete={() => void remove(warning)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
