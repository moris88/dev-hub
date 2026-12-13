import { METHODS } from '@shared/api'
import { Code2, FileText, Globe, ListTodo, Mail, Sparkles, StickyNote } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AiEngineSwitch } from '../../components/AiEngineSwitch'
import { useAiEngineChoice } from '../../lib/useAiEngineChoice'

type Kind = 'note' | 'task' | 'doc' | 'code' | 'api' | 'email' | 'ask'

const KINDS: { id: Kind; label: string; icon: typeof StickyNote; placeholder: string }[] = [
  {
    id: 'note',
    label: 'Nota',
    icon: StickyNote,
    placeholder: 'Scrivi una nota… (Invio salva, Maiusc+Invio va a capo)',
  },
  { id: 'task', label: 'Task', icon: ListTodo, placeholder: 'Titolo del task… (Invio salva)' },
  {
    id: 'doc',
    label: 'Documento',
    icon: FileText,
    placeholder: 'Scrivi un documento in Markdown… (Invio salva e apre l’editor, Maiusc+Invio va a capo)',
  },
  {
    id: 'code',
    label: 'Snippets',
    icon: Code2,
    placeholder: 'Incolla o scrivi codice JavaScript… (Invio salva e apre l’editor, Maiusc+Invio va a capo)',
  },
  {
    id: 'api',
    label: 'API',
    icon: Globe,
    placeholder: 'URL della richiesta, es. https://api.test/posts/1 (Invio salva)',
  },
  {
    id: 'email',
    label: 'Email',
    icon: Mail,
    placeholder: 'Incolla la bozza o l’email a cui rispondere… (Invio salva e apre l’editor)',
  },
  {
    id: 'ask',
    label: 'AI',
    icon: Sparkles,
    placeholder: 'Fai una domanda all’assistente… (Invio la invia in una nuova conversazione)',
  },
]

/** Mini finestra aperta dalla scorciatoia globale, dal «+» o dal menu: Invio salva, Esc chiude, Tab cambia tipo. */
export function QuickCapture() {
  const [kind, setKind] = useState<Kind>('note')
  // stesso motore dell'Assistente AI, dove la domanda viene inviata
  const [engine, setEngine] = useAiEngineChoice('devhub.chat.aiEngine')
  const [method, setMethod] = useState('GET')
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
      else if (kind === 'task') await window.desktop.quick.saveTask(text.split('\n')[0] ?? text)
      else if (kind === 'ask') await window.desktop.quick.ask(text)
      else await window.desktop.quick.create({ kind, text, ...(kind === 'api' ? { method } : {}) })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Salvataggio non riuscito (cartella dati configurata?).')
      setBusy(false)
    }
  }

  const current = KINDS.find((k) => k.id === kind) ?? KINDS[0]

  return (
    <div className="flex h-screen flex-col gap-3 border border-slate-600 bg-slate-950 p-4 text-slate-100">
      <div className="flex flex-wrap items-center gap-2">
        {KINDS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={kind === id}
            onClick={() => {
              setKind(id)
              area.current?.focus()
            }}
            className={`flex items-center gap-1.5 border px-3 py-1 text-sm ${kind === id ? 'border-blue-500 bg-blue-500/15 text-slate-100' : 'border-slate-700 text-slate-400 hover:text-slate-200'}`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-3 text-slate-500 text-xs">
          {kind === 'ask' && <AiEngineSwitch engine={engine} onChange={setEngine} />}
          Tab cambia tipo · Esc chiude
        </span>
      </div>
      <div className="flex min-h-0 flex-1 gap-2">
        {kind === 'api' && (
          <select
            aria-label="Metodo HTTP"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="h-9 border border-slate-700 bg-slate-900 px-2 text-sm outline-none focus:border-blue-500"
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        )}
        <textarea
          ref={area}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') void window.desktop.quick.close()
            else if (e.key === 'Tab') {
              e.preventDefault()
              const i = KINDS.findIndex((k) => k.id === kind)
              const step = e.shiftKey ? -1 : 1
              setKind(KINDS[(i + step + KINDS.length) % KINDS.length]?.id ?? 'note')
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void save()
            }
          }}
          placeholder={current?.placeholder}
          aria-label="Testo"
          spellCheck={kind === 'note' || kind === 'ask' || kind === 'doc'}
          className={`min-h-0 flex-1 resize-none border border-slate-700 bg-slate-900 p-3 text-sm outline-none focus:border-blue-500 ${kind === 'code' ? 'font-mono' : ''}`}
        />
      </div>
      {error && <p className="text-red-400 text-xs">{error}</p>}
    </div>
  )
}
