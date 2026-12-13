import { ATTACH_MAX_PDF_BYTES } from '@shared/chat-attachments'
import type { MeetingRow } from '@shared/meeting-groups'
import type { ClientAlias, ProjectMeetings } from '@shared/meetings'
import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { btnPrimary, showAlert, useToast } from '../../components/ui'
import { useDocs } from '../../store/documents'
import { confirmWithoutAliases, transcriptDoc, transcriptOf } from './meetingHelpers'

/** Carica uno o più PDF di trascrizione sulla riunione; con la checkbox attiva ne genera il riassunto. */
export function TranscriptUpload({
  groupKey,
  row,
  aliases,
  run,
}: {
  groupKey: string
  row: MeetingRow
  aliases: ClientAlias[]
  run: (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [summaryOn, setSummaryOn] = useState(true)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const { save: saveDoc } = useDocs()

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const list = [...files]
    for (const file of list) {
      if (file.size > ATTACH_MAX_PDF_BYTES) {
        await showAlert(
          'PDF troppo grande',
          `«${file.name}» supera ${ATTACH_MAX_PDF_BYTES / 1024 / 1024} MB.`,
        )
        continue
      }
      if (summaryOn && !(await confirmWithoutAliases(aliases))) break
      setBusy(true)
      const data = new Uint8Array(await file.arrayBuffer())
      const pm = await run(() =>
        window.desktop.meetings.addTranscript(
          groupKey,
          { id: row.id, source: row.source, title: row.title, date: row.date },
          file.name,
          data,
          summaryOn,
        ),
      )
      setBusy(false)
      if (pm) toast('success', `«${file.name}» letto: salvato solo il testo, il PDF non viene conservato.`)
      // Senza riassunto il testo completo del PDF va in un documento, da cui ricavare i task a mano.
      const transcript = pm && !summaryOn ? transcriptOf(pm, row.id, file.name) : null
      if (transcript) {
        await saveDoc(transcriptDoc(row, transcript)).catch(() =>
          toast('error', 'Trascrizione caricata, ma il documento non è stato creato.'),
        )
      }
    }
    if (input.current) input.current.value = ''
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-dashed border-slate-700 p-3">
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={summaryOn} onChange={setSummaryOn} label="Crea il riassunto con AI" />
        Crea il riassunto con AI
      </label>
      <div>
        <input
          ref={input}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          id={`pdf-${row.id}`}
          aria-label="Scegli PDF di trascrizione"
          onChange={(e) => void onFiles(e.target.files)}
        />
        <label
          htmlFor={`pdf-${row.id}`}
          className={`${btnPrimary} cursor-pointer ${busy ? 'opacity-50' : ''}`}
        >
          <Upload size={14} /> {busy ? 'Caricamento…' : 'Carica PDF'}
        </label>
      </div>
    </div>
  )
}
