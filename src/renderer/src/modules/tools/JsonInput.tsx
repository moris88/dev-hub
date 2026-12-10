import { FileUp, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { btnSecondary, field } from '../../components/ui'

/** Oltre questa lunghezza l'analisi parte solo quando si smette di scrivere. */
const SETTLE_FROM = 50_000
const SETTLE_MS = 400
/** Oltre questa lunghezza il testo non entra nella casella: resta in memoria e si mostra solo il riepilogo. */
export const JSON_HIDE_FROM = 2_000_000

const sizeLabel = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)} milioni di caratteri`
    : `${n.toLocaleString('it-IT')} caratteri`

/**
 * Casella del JSON non controllata da React: scrivere non ridisegna nulla e il testo arriva a
 * `onText` subito se è piccolo, dopo una pausa se è grande. Un testo enorme (incollato o da file)
 * non viene messo nella casella, che con milioni di caratteri diventa lenta.
 */
export function JsonInput({
  onText,
  onPending,
}: {
  onText: (text: string) => void
  onPending: (p: boolean) => void
}) {
  const area = useRef<HTMLTextAreaElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [hidden, setHidden] = useState<number | null>(null)
  const [error, setError] = useState('')

  useEffect(() => () => clearTimeout(timer.current), [])

  const emit = (text: string) => {
    clearTimeout(timer.current)
    if (text.length <= SETTLE_FROM) {
      onPending(false)
      onText(text)
      return
    }
    onPending(true)
    timer.current = setTimeout(() => {
      onPending(false)
      onText(text)
    }, SETTLE_MS)
  }

  /** Testo enorme: fuori dalla casella, analizzato subito. */
  const takeBig = (text: string) => {
    clearTimeout(timer.current)
    if (area.current) area.current.value = ''
    setHidden(text.length)
    onPending(false)
    onText(text)
  }

  const clear = () => {
    setHidden(null)
    if (area.current) area.current.value = ''
    emit('')
  }

  const openFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    try {
      const text = await file.text()
      if (text.length > JSON_HIDE_FROM) return takeBig(text)
      setHidden(null)
      if (area.current) area.current.value = text
      onPending(false)
      onText(text)
    } catch {
      setError('File non leggibile.')
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-medium text-slate-400 text-xs">JSON</span>
        <div className="flex gap-2">
          <label className={`${btnSecondary} cursor-pointer`}>
            <FileUp size={14} /> Apri file…
            <input
              type="file"
              accept=".json,application/json,text/plain"
              className="sr-only"
              onChange={(e) => {
                void openFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          <button type="button" className={btnSecondary} onClick={clear}>
            <X size={14} /> Svuota
          </button>
        </div>
      </div>
      {error && <p className="mb-1 text-red-400 text-xs">{error}</p>}
      {hidden !== null && (
        <p className="border border-slate-800 bg-panel p-3 text-slate-300 text-sm">
          JSON di {sizeLabel(hidden)} caricato. Per non rallentare l'app non viene mostrato nella casella: usa
          l'albero, la ricerca o la query qui sotto, oppure «Svuota» per ricominciare.
        </p>
      )}
      <textarea
        ref={area}
        aria-label="JSON"
        className={`${field} resize-y font-mono ${hidden !== null ? 'hidden' : ''}`}
        rows={9}
        defaultValue=""
        placeholder='{"nome": "Dev Hub", "versione": 1}'
        spellCheck={false}
        autoComplete="off"
        onPaste={(e) => {
          const pasted = e.clipboardData.getData('text')
          // Incollato enorme: non passa dalla casella (sostituisce tutto il contenuto).
          if (pasted.length > JSON_HIDE_FROM) {
            e.preventDefault()
            takeBig(pasted)
          }
        }}
        onChange={(e) => emit(e.target.value)}
      />
    </div>
  )
}
