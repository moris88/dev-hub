import type { ClientAlias, MeetingTranscript, ProjectMeetings } from '@shared/meetings'
import { FileText, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { askConfirm, iconBtn, iconBtnDanger, useToast } from '../../components/ui'
import { confirmWithoutAliases } from './meetingHelpers'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/** Un PDF di trascrizione: checkbox del riassunto, riassunto con punti e azioni, rigenera e togli. */
export function TranscriptCard({
  groupKey,
  meetingId,
  transcript,
  aliases,
  run,
}: {
  groupKey: string
  meetingId: string
  transcript: MeetingTranscript
  aliases: ClientAlias[]
  run: Run
}) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  const toggle = async (on: boolean) => {
    if (on && !transcript.summary && !(await confirmWithoutAliases(aliases))) return
    setBusy(true)
    const pm = await run(() => window.desktop.meetings.setSummaryOn(groupKey, meetingId, transcript.id, on))
    setBusy(false)
    if (pm && on) toast('success', 'Riassunto pronto.')
  }

  const regenerate = async () => {
    if (!(await confirmWithoutAliases(aliases))) return
    setBusy(true)
    const pm = await run(() => window.desktop.meetings.resummarize(groupKey, meetingId, transcript.id))
    setBusy(false)
    if (pm) toast('success', 'Riassunto aggiornato.')
  }

  const remove = async () => {
    const ok = await askConfirm({
      title: 'Togli la trascrizione',
      text: `«${transcript.fileName}» e il suo riassunto saranno eliminati dall'app.`,
      confirmLabel: 'Togli',
      danger: true,
    })
    if (ok) await run(() => window.desktop.meetings.removeTranscript(groupKey, meetingId, transcript.id))
  }

  const summary = transcript.summary
  return (
    <article className="space-y-3 border border-slate-800 bg-slate-900 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileText size={16} className="shrink-0 text-slate-400" />
          <h3 className="truncate text-sm font-medium">{transcript.fileName}</h3>
          {transcript.pages && <span className="text-xs text-slate-500">{transcript.pages} pagine</span>}
        </div>
        <div className="flex items-center gap-1">
          <label className="flex items-center gap-2 px-2 text-xs text-slate-400">
            <Checkbox
              checked={transcript.summaryOn}
              onChange={(v) => void toggle(v)}
              disabled={busy}
              label="Riassunto con AI"
            />
            Riassunto con AI
          </label>
          {transcript.summaryOn && (
            <button
              type="button"
              className={iconBtn}
              aria-label="Rigenera riassunto"
              disabled={busy}
              onClick={regenerate}
            >
              <RefreshCw size={14} className={busy ? 'animate-spin' : ''} />
            </button>
          )}
          <button type="button" className={iconBtnDanger} aria-label="Togli la trascrizione" onClick={remove}>
            <Trash2 size={14} />
          </button>
        </div>
      </header>
      {summary ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <h4 className="mb-1 text-xs font-medium text-slate-400 uppercase">Punti importanti</h4>
            {summary.points.length === 0 ? (
              <p className="text-sm text-slate-500">Nessun punto estratto.</p>
            ) : (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {summary.points.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h4 className="mb-1 text-xs font-medium text-slate-400 uppercase">Azioni proposte</h4>
            {summary.actions.length === 0 ? (
              <p className="text-sm text-slate-500">Nessuna azione.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {summary.actions.map((a) => (
                  <li key={a.id}>
                    {a.text}
                    <span className="text-slate-500">
                      {a.owner ? ` · ${a.owner}` : ''}
                      {a.due ? ` · ${a.due}` : ''}
                      {a.status !== 'open' ? ` · ${a.status === 'task' ? 'task creato' : 'scartata'}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500">
          {transcript.summaryOn
            ? 'Riassunto non ancora disponibile: usa il pulsante per rigenerarlo.'
            : 'Riassunto disattivato: leggi il testo qui sotto e crea le azioni a mano.'}
        </p>
      )}
    </article>
  )
}
