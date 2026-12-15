import type { MeetingRow } from '@shared/meeting-groups'
import type { MeetingRef, ProjectMeetings } from '@shared/meetings'
import { formatClock, WHISPER_MODEL_OPTIONS } from '@shared/transcribe'
import { useAtomValue } from 'jotai'
import { Download, FileAudio, Mic, Square, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { askConfirm, btnDanger, btnPrimary, iconBtn } from '../../components/ui'
import { useMeetingRecording } from '../../lib/useMeetingRecording'
import { useTranscribeEngine } from '../../lib/useTranscribeEngine'
import { settingsAtom } from '../../store/atoms'
import { DownloadProgress } from './DownloadProgress'

type Run = (op: () => Promise<ProjectMeetings>) => Promise<ProjectMeetings | null>

interface Target {
  groupKey: string
  ref: MeetingRef
  summaryOn: boolean
}

/**
 * Registra la riunione selezionata. Lo stop conserva l'audio; la trascrizione parte solo
 * con il pulsante «Trascrivi», e l'audio resta negli allegati.
 */
export function RecordPanel({ groupKey, row, run }: { groupKey: string; row: MeetingRow; run: Run }) {
  const engine = useTranscribeEngine()
  const { model, microphoneId } = useAtomValue(settingsAtom).transcribe
  const recording = useMeetingRecording(microphoneId)
  const [summaryOn, setSummaryOn] = useState(true)
  // La riunione è quella scelta all'avvio: cambiare riga non sposta la registrazione in corso.
  const target = useRef<Target | null>(null)

  // Il motivo (per esempio «disponibile solo su Windows») lo decide il main, che conosce la piattaforma.
  const unavailable = engine.status?.unavailableReason ?? null
  const ready = engine.status?.binaryReady === true && engine.status.modelReady === true

  const start = () => {
    target.current = {
      groupKey,
      ref: { id: row.id, source: row.source, title: row.title, date: row.date },
      summaryOn,
    }
    void recording.begin()
  }

  const transcribe = () => {
    const current = target.current
    void recording.transcribe(async (pendingId) => {
      if (!current) throw new Error('Riunione non più selezionata: la registrazione resta in attesa.')
      await run(() =>
        window.desktop.transcribe.recordingTranscribe(
          pendingId,
          current.groupKey,
          current.ref,
          current.summaryOn,
        ),
      )
    })
  }

  const install = async () => {
    const confirmed = await askConfirm({
      title: 'Scaricare il motore di trascrizione?',
      text: `Verranno scaricati motore e modello di trascrizione «${WHISPER_MODEL_OPTIONS[model].label}» (${WHISPER_MODEL_OPTIONS[model].download}). Succede una sola volta, dalla fonte ufficiale whisper.cpp e Hugging Face, con controllo del checksum.`,
      confirmLabel: 'Scarica',
    })
    if (confirmed) await engine.install()
  }

  const discard = async () => {
    const confirmed = await askConfirm({
      title: 'Scartare la registrazione?',
      text: 'L’audio non trascritto verrà eliminato e non si potrà recuperare.',
      confirmLabel: 'Scarta',
      danger: true,
    })
    if (confirmed) await recording.discard()
  }

  const message = recording.error ?? engine.error

  return (
    <div className="space-y-2 border border-dashed border-slate-700 p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={summaryOn} onChange={setSummaryOn} label="Crea il riassunto con AI" />
          Crea il riassunto con AI
        </label>
        {unavailable ? (
          <p className="text-sm text-slate-500">{unavailable}</p>
        ) : recording.phase === 'recording' ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-sm text-slate-300">● {formatClock(recording.elapsedMs)}</span>
            <button type="button" className={btnDanger} onClick={() => void recording.stop()}>
              <Square size={14} /> Ferma
            </button>
            <button
              type="button"
              className={iconBtn}
              aria-label="Annulla registrazione"
              onClick={recording.abort}
            >
              <X size={14} />
            </button>
          </div>
        ) : recording.phase === 'transcribing' ? (
          <p className="text-sm text-slate-400">Trascrizione in corso: può richiedere alcuni minuti.</p>
        ) : recording.pending ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 text-sm text-slate-300">
              <FileAudio size={14} /> Registrazione pronta · {formatClock(recording.pending.durationMs)}
            </span>
            <button type="button" className={btnPrimary} onClick={transcribe}>
              Trascrivi
            </button>
            <button
              type="button"
              className={iconBtn}
              aria-label="Scarta la registrazione"
              onClick={() => void discard()}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ) : !ready ? (
          <button
            type="button"
            className={btnPrimary}
            disabled={engine.installing}
            onClick={() => void install()}
          >
            <Download size={14} /> {engine.installing ? 'Scaricamento…' : 'Scarica il motore'}
          </button>
        ) : (
          <button type="button" className={btnPrimary} onClick={start}>
            <Mic size={14} /> Registra
          </button>
        )}
      </div>
      {engine.installing && engine.progress ? <DownloadProgress progress={engine.progress} /> : null}
      {recording.warnings.map((warning) => (
        <p key={warning} className="text-sm text-amber-300">
          {warning}
        </p>
      ))}
      {message ? <p className="text-sm text-red-300">{message}</p> : null}
    </div>
  )
}
