import { REMOTE_MAX_TEXT } from '@shared/remote'
import { useState } from 'react'
import { api } from '../api'
import { btnPrimary, errorText, field, Message } from '../ui'

/** Invio di un testo dal telefono: il PC lo riceve come file .txt e lo copia con «Copia testo». */
export function TextSendView() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const bytes = new TextEncoder().encode(text).length
  const tooLong = bytes > REMOTE_MAX_TEXT

  const send = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const res = await api.post<{ name: string }>('text', { text })
      setDone(res.name)
      setText('')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 p-3">
      <p className="text-slate-500 text-xs">
        Scrivi o incolla un testo e invialo al PC: arriva nella cartella di scambio e lì si copia con «Copia
        testo».
      </p>
      <textarea
        className={`${field} min-h-48 resize-y`}
        placeholder="Testo da inviare…"
        aria-label="Testo da inviare al PC"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex items-center justify-between gap-2 text-slate-500 text-xs">
        <span className={tooLong ? 'text-red-300' : ''}>
          {Math.round(bytes / 1024)} KB / {Math.round(REMOTE_MAX_TEXT / 1024)} KB
        </span>
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || !text.trim() || tooLong}
          onClick={() => void send()}
        >
          {busy ? 'Invio…' : 'Invia al PC'}
        </button>
      </div>
      {done && <Message>Inviato al PC come «{done}».</Message>}
      {error && <Message tone="error">{error}</Message>}
    </div>
  )
}
