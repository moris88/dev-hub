import type { MeetingGroup, MeetingRow } from '@shared/meeting-groups'
import type { ClientAlias, MeetingTranscript, MeetingWarning, ProjectMeetings } from '@shared/meetings'
import { TriangleAlert } from 'lucide-react'
import { askConfirm, SectionTitle } from '../../components/ui'
import { AudioPlayer } from './AudioPlayer'
import { ManualActionForm } from './ManualActionForm'
import { ReaderWarnings } from './ReaderWarnings'
import { TextItemEditor } from './TextItemEditor'
import { TranscriptCard } from './TranscriptCard'
import { TranscriptText } from './TranscriptText'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/** Lettore di un PDF: riassunto (se c'è), testo completo, azioni e avvisi scritti a mano. */
export function TranscriptReader({
  group,
  row,
  transcript,
  aliases,
  warnings,
  run,
}: {
  group: MeetingGroup
  row: MeetingRow
  transcript: MeetingTranscript
  aliases: ClientAlias[]
  warnings: MeetingWarning[]
  run: Run
}) {
  // Le azioni a mano stanno sulla riunione: qui si modificano o si eliminano (Crea task e Scarta sono in Azioni).
  const manual = row.actions.filter((action) => action.status === 'open')

  const removeAction = async (actionId: string, text: string) => {
    const ok = await askConfirm({
      title: 'Elimina azione',
      text: `«${text}» sarà eliminata.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (ok) await run(() => window.desktop.meetings.removeAction(group.key, row.id, actionId))
  }

  return (
    <div className="min-w-0 space-y-4">
      <p className="text-xs text-slate-500">
        {row.title} · {row.date || 'data non nota'}
      </p>
      {transcript.audioId ? (
        <AudioPlayer groupKey={group.key} meetingId={row.id} transcriptId={transcript.id} />
      ) : null}
      <TranscriptCard
        groupKey={group.key}
        meetingId={row.id}
        transcript={transcript}
        aliases={aliases}
        run={run}
      />
      <TranscriptText text={transcript.text} />
      <section aria-label="Azioni della riunione" className="space-y-2">
        <SectionTitle>Azioni da questa riunione ({manual.length})</SectionTitle>
        <ManualActionForm fixed={{ key: group.key, row }} run={run} />
        {manual.length === 0 ? (
          <p className="inline-flex items-center gap-2 text-sm text-slate-500">
            <TriangleAlert size={14} /> Nessuna azione per questa trascrizione.
          </p>
        ) : (
          <ul className="space-y-2">
            {manual.map((action) => (
              <li key={action.id} className="border border-slate-800 bg-slate-900 p-3">
                <TextItemEditor
                  text={action.text}
                  onSave={(next) =>
                    run(() => window.desktop.meetings.updateAction(group.key, row.id, action.id, next)).then(
                      (pm) => pm !== null,
                    )
                  }
                  onDelete={() => void removeAction(action.id, action.text)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
      <ReaderWarnings
        groupKey={group.key}
        meetingId={row.id}
        transcriptId={transcript.id}
        warnings={warnings.filter((w) => w.sourceTranscriptId === transcript.id)}
        run={run}
      />
    </div>
  )
}
