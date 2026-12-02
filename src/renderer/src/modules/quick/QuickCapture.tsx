import { ListTodo, StickyNote } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

type Kind = 'note' | 'task'

/** Mini finestra aperta dalla scorciatoia globale: Invio salva, Esc chiude, Tab cambia tipo. */
export function QuickCapture() {
  const [kind, setKind] = useState<Kind>('note')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    document.body.style.background = '#080d12'
    area.current?.focus()
  }, [])

  const save = async () => {
    if (!text.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      if (kind === 'note') await window.desktop.quick.saveNote(text)
      else await window.desktop.quick.saveTask(text.split('\n')[0] ?? text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Salvataggio non riuscito (cartella dati configurata?).')
      setBusy(false)
    }
  }

  const tab = (value: Kind, label: string, Icon: typeof StickyNote) => (
    <button
      type="button"
      onClick={() => {
        setKind(value)
        area.current?.focus()
      }}
      className={`flex items-center gap-1.5 border px-3 py-1 text-sm ${kind === value ? 'border-blue-500 bg-blue-500/15 text-slate-100' : 'border-slate-700 text-slate-400 hover:text-slate-200'}`}
    >
      <Icon size={14} /> {label}
    </button>
  )

  return (
    <div className="flex h-screen flex-col gap-3 border border-slate-600 bg-slate-950 p-4 text-slate-100">
      <div className="flex items-center gap-2">
        {tab('note', 'Nota', StickyNote)}
        {tab('task', 'Task', ListTodo)}
        <span className="ml-auto text-slate-500 text-xs">Tab cambia tipo · Esc chiude</span>
      </div>
      <textarea
        ref={area}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') void window.desktop.quick.close()
          else if (e.key === 'Tab') {
            e.preventDefault()
            setKind((k) => (k === 'note' ? 'task' : 'note'))
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            void save()
          }
        }}
        placeholder={
          kind === 'note'
            ? 'Scrivi una nota… (Invio salva, Maiusc+Invio va a capo)'
            : 'Titolo del task… (Invio salva)'
        }
        aria-label="Testo"
        className="min-h-0 flex-1 resize-none border border-slate-700 bg-slate-900 p-3 text-sm outline-none focus:border-blue-500"
      />
      {error && <p className="text-red-400 text-xs">{error}</p>}
    </div>
  )
}
