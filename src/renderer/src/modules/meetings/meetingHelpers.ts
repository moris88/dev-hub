import { newDoc, newTask } from '@shared/factories'
import type { MeetingGroup, MeetingRow } from '@shared/meeting-groups'
import type { ClientAlias, MeetingAction, MeetingTranscript, ProjectMeetings } from '@shared/meetings'
import type { Doc, Task } from '@shared/types'
import { askConfirm } from '../../components/ui'

/** Se il progetto non ha clienti definiti, i nomi nel PDF arriverebbero all'AI in chiaro: chiede conferma. */
export async function confirmWithoutAliases(aliases: ClientAlias[]): Promise<boolean> {
  if (aliases.length > 0) return true
  return askConfirm({
    title: 'Nessun cliente definito',
    text: 'Questo progetto non ha clienti con alias. I nomi reali presenti nel PDF verranno inviati all’AI così come sono. Conviene definire prima i clienti in «Clienti (alias)». Continuare comunque?',
    confirmLabel: 'Invia comunque',
    danger: true,
  })
}

/**
 * Task collegato al progetto del gruppo, con il contesto della riunione nella descrizione.
 * Senza stima: il progetto è già stato stimato, la bozza si completa a mano nel form.
 */
export function taskFromAction(
  group: MeetingGroup,
  row: MeetingRow,
  transcript: MeetingTranscript | null,
  action: MeetingAction,
): Task {
  const description = [
    `Da riunione «${row.title}» (${row.date || 'data non nota'})${transcript ? `, trascrizione ${transcript.fileName}` : ', azione creata a mano'}.`,
    action.owner ? `Responsabile: ${action.owner}.` : '',
    action.due ? `Scadenza detta in riunione: ${action.due}.` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  return newTask({
    title: action.text,
    description,
    projectId: group.projectId,
  })
}

/** Ultima trascrizione con quel nome nella riunione: serve dopo il caricamento. */
export function transcriptOf(
  pm: ProjectMeetings,
  meetingId: string,
  fileName: string,
): MeetingTranscript | null {
  const meeting = pm.meetings.find((m) => m.id === meetingId)
  return [...(meeting?.transcripts ?? [])].reverse().find((t) => t.fileName === fileName) ?? null
}

/** Documento con il testo completo del PDF, così com'è, per ricavarne i task senza riassunto. */
export function transcriptDoc(row: MeetingRow, transcript: MeetingTranscript): Doc {
  const when = row.date ? ` del ${row.date}` : ''
  return newDoc({
    title: `Trascrizione: ${row.title} · ${transcript.fileName}`,
    content: [
      `# ${row.title}`,
      '',
      `Trascrizione «${transcript.fileName}»${when}, testo completo:`,
      '',
      transcript.text,
    ].join('\n'),
    tags: ['riunione', 'trascrizione'],
  })
}
