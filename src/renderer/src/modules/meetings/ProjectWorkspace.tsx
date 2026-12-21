import type { MeetingGroup, MeetingRow } from '@shared/meeting-groups'
import type { ClientAlias, MeetingWarning, ProjectMeetings } from '@shared/meetings'
import { FileText } from 'lucide-react'
import { Empty, ListRow, listBox, SectionTitle } from '../../components/ui'
import { AliasesPanel } from './AliasesPanel'
import { RecordPanel } from './RecordPanel'
import { TranscriptReader } from './TranscriptReader'
import { TranscriptUpload } from './TranscriptUpload'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

/**
 * Spazio di lavoro di un progetto: tutti i PDF delle sue riunioni in un unico elenco.
 * Cambiare riunione dentro lo stesso progetto non cambia l'elenco.
 */
export function ProjectWorkspace({
  group,
  selectedRow,
  aliases,
  warnings,
  run,
  readingId,
  onRead,
}: {
  group: MeetingGroup
  selectedRow: MeetingRow | null
  aliases: ClientAlias[]
  warnings: MeetingWarning[]
  run: Run
  readingId: string | null
  onRead: (transcriptId: string) => void
}) {
  const pdfs = group.meetings.flatMap((row) => row.transcripts.map((transcript) => ({ row, transcript })))
  const reading = pdfs.find((item) => item.transcript.id === readingId) ?? null

  return (
    <div className="min-w-0 space-y-4">
      <header>
        <h2 className="font-semibold text-lg">
          {group.name}
          {selectedRow && <span className="font-normal text-slate-400"> · {selectedRow.title}</span>}
        </h2>
        <p className="text-sm text-slate-400">
          {pdfs.length === 1 ? '1 trascrizione' : `${pdfs.length} trascrizioni`} in questo progetto
        </p>
      </header>
      <AliasesPanel groupKey={group.key} aliases={aliases} run={run} />
      {selectedRow ? (
        <>
          <TranscriptUpload groupKey={group.key} row={selectedRow} aliases={aliases} run={run} />
          <RecordPanel groupKey={group.key} row={selectedRow} run={run} />
        </>
      ) : (
        <p className="text-sm text-slate-500">Seleziona una riunione per caricarvi un PDF o registrarla.</p>
      )}
      <SectionTitle>Trascrizioni del progetto</SectionTitle>
      {pdfs.length === 0 ? (
        <Empty>
          <span className="inline-flex items-center gap-2">
            <FileText size={16} /> Nessuna trascrizione: caricane un PDF o registra la riunione selezionata.
          </span>
        </Empty>
      ) : (
        <ul className={listBox}>
          {pdfs.map(({ row, transcript }) => (
            <ListRow
              key={transcript.id}
              active={readingId === transcript.id}
              title={transcript.fileName}
              subtitle={`${row.title} · ${row.date || 'data non nota'} · ${transcript.summaryOn ? 'con riassunto' : 'senza riassunto'}`}
              onSelect={() => onRead(transcript.id)}
            />
          ))}
        </ul>
      )}
      {reading && (
        <TranscriptReader
          group={group}
          row={reading.row}
          transcript={reading.transcript}
          aliases={aliases}
          warnings={warnings}
          run={run}
        />
      )}
    </div>
  )
}
