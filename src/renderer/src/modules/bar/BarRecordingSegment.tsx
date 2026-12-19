import type { RecordingSnapshot } from '@shared/meeting-recording'
import { formatClock } from '@shared/transcribe'
import { ArrowUpRight, Square } from 'lucide-react'
import { useEffect, useState } from 'react'

/** Ferma la registrazione o porta alla riunione registrata: i comandi passano dal main alla finestra principale. */
export function BarRecordingSegment({
  recording,
  vertical,
}: {
  recording: RecordingSnapshot
  vertical: boolean
}) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const elapsed = recording.startedAt === null ? 0 : now - recording.startedAt
  const send = (command: 'stop' | 'open') => {
    void window.desktop.barEvents.recordingCommand(command).catch(() => undefined)
  }
  const label = `Registrazione in corso: ${recording.title}`
  const slotClass =
    'press flex min-h-0 min-w-0 items-center justify-center text-slate-300 hover:bg-emerald-400 hover:text-on-accent'

  return (
    <div
      role="group"
      aria-label={label}
      title={label}
      className={`flex shrink-0 items-center gap-1 border border-red-800 bg-red-950/40 px-1 ${
        vertical ? 'flex-col py-1' : 'flex-row'
      }`}
    >
      <span className="flex items-center gap-1.5 text-red-300">
        <span aria-hidden="true" className="size-2 rounded-full bg-red-500" />
        {vertical ? null : <span className="font-mono text-xs">REC {formatClock(elapsed)}</span>}
      </span>
      <button
        type="button"
        className={slotClass}
        aria-label="Ferma registrazione"
        onClick={() => send('stop')}
      >
        <Square size={14} aria-hidden="true" />
      </button>
      <button type="button" className={slotClass} aria-label="Vai alla riunione" onClick={() => send('open')}>
        <ArrowUpRight size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
