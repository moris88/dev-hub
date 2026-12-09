import type { CalendarEvent } from '@shared/planner/scheduler'
import type { WeekEditCheck, WeekEditOp } from '@shared/planner/week-edit'
import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { btnPrimary, btnSecondary, field, Modal } from '../../components/ui'

const when = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    weekday: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
const range = (start: string, end: string) => `${when(start)}–${end.slice(11, 16)}`

/** Descrive una modifica in italiano: «Kaplet: gio 10 10:00–11:00 → ven 11 14:00–15:00». */
function describe(op: WeekEditOp, slots: CalendarEvent[], projectName: (id: string) => string): string {
  if (op.kind === 'add') return `Nuovo slot ${projectName(op.projectId)}: ${range(op.start, op.end)}`
  const slot = slots.find((item) => item.id === op.slotId)
  const name = slot ? `${slot.title} (${range(slot.start, slot.end)})` : 'slot sconosciuto'
  return op.kind === 'delete' ? `Togli ${name}` : `Sposta ${name} → ${range(op.start, op.end)}`
}

/**
 * «Modifica con AI»: l'utente scrive cosa cambiare, l'AI propone modifiche agli slot di progetto,
 * l'anteprima mostra quelle valide (spuntabili) e quelle scartate con il motivo; nulla cambia senza «Applica».
 */
export function EditWeekModal({
  slots,
  projectName,
  check,
  onAsk,
  onApply,
  onClose,
}: {
  /** Slot di progetto attuali (per descrivere le modifiche). */
  slots: CalendarEvent[]
  projectName: (id: string) => string
  /** Valida le modifiche sugli eventi attuali con le regole fisse. */
  check: (ops: WeekEditOp[]) => WeekEditCheck[]
  onAsk: (request: string) => Promise<{ ops: WeekEditOp[]; summary: string }>
  onApply: (ops: WeekEditOp[]) => void
  onClose: () => void
}) {
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{
    checks: WeekEditCheck[]
    summary: string
  } | null>(null)
  const [picked, setPicked] = useState<Set<number>>(new Set())

  const ask = async () => {
    setBusy(true)
    setError('')
    try {
      const answer = await onAsk(request)
      const checks = check(answer.ops)
      setResult({ checks, summary: answer.summary })
      setPicked(new Set(checks.flatMap((item, index) => (item.refusal ? [] : [index]))))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Richiesta AI non riuscita.')
    } finally {
      setBusy(false)
    }
  }
  const toggle = (index: number) =>
    setPicked((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })

  return (
    <Modal
      title="Modifica la settimana con AI"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          {result ? (
            <button
              type="button"
              className={btnPrimary}
              disabled={picked.size === 0}
              onClick={() =>
                onApply(result.checks.filter((_, index) => picked.has(index)).map((item) => item.op))
              }
            >
              Applica {picked.size}
            </button>
          ) : (
            <button
              type="button"
              className={btnPrimary}
              disabled={busy || !request.trim()}
              onClick={() => void ask()}
            >
              <Sparkles size={14} /> {busy ? 'In corso…' : 'Chiedi all’AI'}
            </button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-slate-400 text-xs">
          L’AI sposta, toglie o aggiunge solo slot dei progetti (P1/P2/P3), nell’orario di lavoro e senza
          sovrapposizioni. Meeting, ferie, permessi, obbligatori ed emergenze non si toccano.
        </p>
        <textarea
          className={`${field} min-h-24 resize-y`}
          value={request}
          maxLength={2000}
          disabled={busy || Boolean(result)}
          aria-label="Richiesta di modifica della settimana"
          placeholder="Es. sposta le ore di Kaplet a venerdì mattina e libera giovedì pomeriggio"
          onChange={(e) => setRequest(e.target.value)}
        />
        {error && <p className="text-red-300 text-sm">{error}</p>}
        {result && (
          <div className="space-y-2">
            {result.summary && <p className="text-slate-300 text-sm">{result.summary}</p>}
            {result.checks.length === 0 && (
              <p className="text-slate-500 text-sm">Nessuna modifica proposta.</p>
            )}
            <ul className="space-y-1">
              {result.checks.map((item, index) => (
                <li key={`${item.op.kind}-${index}`} className="text-sm">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1"
                      disabled={Boolean(item.refusal)}
                      checked={picked.has(index)}
                      onChange={() => toggle(index)}
                    />
                    <span className={item.refusal ? 'text-slate-500 line-through' : ''}>
                      {describe(item.op, slots, projectName)}
                      {item.op.reason && (
                        <span className="block text-slate-500 text-xs">{item.op.reason}</span>
                      )}
                      {item.refusal && (
                        <span className="block text-red-300 text-xs">Scartata: {item.refusal}</span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
