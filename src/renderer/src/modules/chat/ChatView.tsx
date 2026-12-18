import { type ChatMessage, type ChatState, type ChatSummary, SLASH_COMMANDS } from '@shared/chat'
import { useAtom, useSetAtom } from 'jotai'
import { Bot, FileText, MessageSquarePlus, Minimize2, Paperclip, Send, X } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { MascotTipPanel } from '../../components/MascotTipPanel'
import {
  askConfirm,
  btnSecondary,
  field,
  iconBtn,
  ListRow,
  listBox,
  Markdown,
  PageHeader,
} from '../../components/ui'
import { useAiEngine } from '../../lib/useAiEngine'
import { pendingAskAtom, viewAtom } from '../../store/atoms'
import { type SourcesChange, SourcesPicker } from './SourcesPicker'

const SUGGESTIONS = [
  'Cosa devo fare questa settimana?',
  'Quali task sono in ritardo o in scadenza?',
  'Riassumi lo stato dei progetti attivi',
  'Quali note hanno una scadenza?',
]

const kTokens = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n))

/** Barra con l'occupazione stimata del contesto e, se serve, il suggerimento di compattare. */
function ContextMeter({
  state,
  onCompact,
  disabled,
  extra,
}: {
  state: ChatState
  onCompact: () => void
  disabled: boolean
  /** Contenuto a destra della riga (interruttore del motore). */
  extra?: ReactNode
}) {
  const { usage } = state
  const percent = Math.min(100, Math.round(usage.ratio * 100))
  const color =
    usage.level === 'full' ? 'bg-red-500' : usage.level === 'large' ? 'bg-amber-500' : 'bg-emerald-600'
  const mostlyData = usage.conversationTokens < usage.totalTokens * 0.25
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 text-slate-400 text-xs">
        <span>
          Contesto: ~{kTokens(usage.totalTokens)} / {kTokens(usage.contextWindow)} token (stima)
        </span>
        <div
          className="h-1.5 w-40 bg-slate-800"
          role="progressbar"
          aria-label="Contesto usato"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className={`h-full ${color}`} style={{ width: `${percent}%` }} />
        </div>
        <span>{percent}%</span>
        {extra && <span className="ml-auto">{extra}</span>}
      </div>
      {usage.level !== 'ok' && (
        <div
          role="alert"
          className={`flex flex-wrap items-center justify-between gap-3 border px-3 py-2 text-sm ${
            usage.level === 'full'
              ? 'border-red-900 bg-red-950/40 text-red-200'
              : 'border-amber-800 bg-amber-950/30 text-amber-200'
          }`}
        >
          <span>
            {usage.level === 'full' ? 'Il contesto è quasi pieno' : 'Il contesto sta diventando molto grande'}{' '}
            ({percent}%).{' '}
            {mostlyData
              ? 'La maggior parte sono i dati dell’app, che /compact non riduce: usa /clear se la conversazione non serve più.'
              : 'Ti consiglio di compattare la conversazione con /compact (riassunto) oppure di ripartire con /clear.'}
          </span>
          {!mostlyData && (
            <button type="button" className={btnSecondary} disabled={disabled} onClick={onCompact}>
              <Minimize2 size={14} /> Compatta ora
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function Bubble({ m }: { m: ChatMessage }) {
  if (m.kind === 'notice')
    return (
      <div className="mx-auto max-w-[90%] border border-slate-800 border-dashed px-3 py-2 text-slate-400 text-sm">
        <Markdown>{m.content}</Markdown>
      </div>
    )
  if (m.role === 'user')
    return (
      <div className="ml-auto max-w-[85%] whitespace-pre-wrap border border-emerald-900 bg-emerald-950/30 px-3 py-2 text-sm">
        {m.content}
      </div>
    )
  return (
    <div className="mr-auto max-w-[90%] border border-slate-800 bg-slate-900/50 px-3 py-2 text-sm">
      <Markdown>{m.content}</Markdown>
    </div>
  )
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const fmtShort = (iso: string): string =>
  new Date(iso).toLocaleString('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Chat con l'AI che conosce task, progetti, sprint e note. Più conversazioni (chats/<id>.json); /clear, /compact, /help. */
export function ChatView() {
  const setView = useSetAtom(viewAtom)
  const [state, setState] = useState<ChatState | null>(null)
  const [chats, setChats] = useState<ChatSummary[]>([])
  const [hasKey, setHasKey] = useState(true)
  const [input, setInput] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const engine = useAiEngine()
  const canAsk = hasKey || engine === 'claude-code'
  const [error, setError] = useState('')
  // Va in fondo solo quando cambia la conversazione o arriva una risposta: non a ogni render
  // (il lettore musicale ri-renderizza di continuo e riportava sempre la chat in fondo).
  const log = useRef<HTMLDivElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: le dipendenze sono il trigger, non un valore letto
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [state, pending])

  useEffect(() => {
    void (async () => {
      try {
        const list = await window.desktop.chat.list()
        // Si riparte dall'ultima conversazione; se non ce n'è nessuna se ne crea una.
        const first = list[0]
          ? await window.desktop.chat.load(list[0].id)
          : await window.desktop.chat.create()
        setState(first)
        setChats(await window.desktop.chat.list())
      } catch {
        setError('Impossibile leggere la cronologia della chat.')
      }
    })()
    void window.desktop.ai.status().then((s) => setHasKey(s.hasKey))
  }, [])

  const [pendingAsk, setPendingAsk] = useAtom(pendingAskAtom)
  // Domanda dalla cattura rapida: nuova conversazione e invio, come se l'avessi scritta qui.
  useEffect(() => {
    if (!pendingAsk || !state || pending !== null) return
    const question = pendingAsk
    setPendingAsk(null)
    void (async () => {
      try {
        const fresh = await window.desktop.chat.create()
        setState(fresh)
        setInput('')
        setError('')
        setPending(question)
        setState(await window.desktop.chat.send(fresh.id, question))
        setChats(await window.desktop.chat.list())
      } catch (e) {
        setInput(question)
        setError(cleanError(e))
      } finally {
        setPending(null)
      }
    })()
  }, [pendingAsk, state, pending, setPendingAsk])

  const refreshList = useCallback(async () => {
    try {
      setChats(await window.desktop.chat.list())
    } catch {
      /* l'elenco si aggiorna alla prossima azione */
    }
  }, [])

  const openChat = async (id: string) => {
    if (pending !== null || id === state?.id) return
    setError('')
    setInput('')
    try {
      setState(await window.desktop.chat.load(id))
    } catch (e) {
      setError(cleanError(e))
      void refreshList()
    }
  }

  const newChat = async () => {
    if (pending !== null) return
    setError('')
    setInput('')
    try {
      setState(await window.desktop.chat.create())
      await refreshList()
    } catch (e) {
      setError(cleanError(e))
    }
  }

  const deleteChat = async (c: ChatSummary) => {
    if (pending !== null) return
    const ok = await askConfirm({
      title: 'Elimina conversazione',
      text: `Eliminare la conversazione «${c.title || 'Nuova conversazione'}»? Non si può annullare.`,
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.chat.remove(c.id)
      const list = await window.desktop.chat.list()
      if (c.id === state?.id) {
        const next = list[0] ? await window.desktop.chat.load(list[0].id) : await window.desktop.chat.create()
        setState(next)
        setInput('')
        setChats(await window.desktop.chat.list())
      } else setChats(list)
    } catch (e) {
      setError(cleanError(e))
    }
  }

  const changeSources = async ({ sources, picks }: SourcesChange) => {
    if (!state || pending !== null) return
    setError('')
    try {
      setState(await window.desktop.chat.setSources(state.id, sources, picks))
    } catch (e) {
      setError(cleanError(e))
    }
  }

  const attach = async () => {
    if (!state || pending !== null) return
    setError('')
    try {
      const next = await window.desktop.chat.attach(state.id)
      if (next) setState(next)
    } catch (e) {
      setError(cleanError(e))
    }
  }

  const detach = async (attachmentId: string) => {
    if (!state || pending !== null) return
    setError('')
    try {
      setState(await window.desktop.chat.detach(state.id, attachmentId))
    } catch (e) {
      setError(cleanError(e))
    }
  }

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim()
      if (!text || pending !== null || !state) return
      setError('')
      setInput('')
      setPending(text)
      try {
        setState(await window.desktop.chat.send(state.id, text))
        void refreshList()
      } catch (e) {
        // La domanda non è stata salvata: la rimetto nel campo per riprovare.
        setInput(text)
        setError(cleanError(e))
      } finally {
        setPending(null)
      }
    },
    [pending, state, refreshList],
  )

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send(input)
    }
  }

  const typingCommand = input.startsWith('/') && !input.includes(' ')
  const hints = typingCommand ? SLASH_COMMANDS.filter((c) => c.name.startsWith(input.toLowerCase())) : []
  const empty = !!state && state.messages.length === 0 && !state.summary && pending === null

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 px-6 py-5">
      <PageHeader
        title="Chat AI"
        text="Risponde in base ai tuoi dati (scegli quali nel riquadro sotto). Sola lettura: per creare cose usa i comandi /task e /note. Scrivi / per l'elenco dei comandi."
      >
        <button
          type="button"
          className={btnSecondary}
          disabled={pending !== null || !state}
          onClick={() => void newChat()}
        >
          <MessageSquarePlus size={14} /> Nuova conversazione
        </button>
      </PageHeader>

      <MascotTipPanel />

      {!canAsk && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-amber-800 bg-amber-950/30 px-3 py-2 text-amber-200 text-sm">
          <span>Manca la chiave API Anthropic: serve per usare l’assistente.</span>
          <button type="button" className={btnSecondary} onClick={() => setView('settings')}>
            Apri Impostazioni
          </button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-[15rem_1fr]">
        <ul aria-label="Conversazioni" className={`min-h-0 overflow-y-auto ${listBox}`}>
          {chats.map((c) => (
            <ListRow
              key={c.id}
              active={c.id === state?.id}
              title={c.title || 'Nuova conversazione'}
              subtitle={`${fmtShort(c.updatedAt)} · ${c.messageCount} messaggi`}
              onSelect={pending === null ? () => void openChat(c.id) : undefined}
              deleteLabel="Elimina"
              onDelete={pending === null ? () => void deleteChat(c) : undefined}
            />
          ))}
        </ul>
        <div className="flex min-h-0 flex-col gap-3">
          <div
            ref={log}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto border border-slate-800 p-4"
            role="log"
            aria-label="Conversazione"
          >
            {state?.summary && (
              <details className="border border-slate-700 bg-slate-900/40 px-3 py-2 text-sm">
                <summary className="cursor-pointer text-slate-300">
                  Riassunto delle conversazioni precedenti
                </summary>
                <div className="mt-2 text-slate-400">
                  <Markdown>{state.summary}</Markdown>
                </div>
              </details>
            )}
            {empty && (
              <div className="mx-auto flex max-w-xl flex-col items-center gap-3 py-8 text-center">
                <Bot size={28} className="text-slate-500" />
                <p className="text-slate-400 text-sm">Chiedimi qualcosa sui tuoi dati. Per esempio:</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className={btnSecondary}
                      onClick={() => void send(s)}
                      disabled={!canAsk}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {state?.messages.map((m) => (
              <Bubble key={m.id} m={m} />
            ))}
            {pending !== null && (
              <>
                {!pending.startsWith('/') && (
                  <Bubble
                    m={{
                      id: 'pending',
                      role: 'user',
                      content: pending,
                      createdAt: '',
                    }}
                  />
                )}
                <p className="text-slate-500 text-sm" role="status">
                  {pending.startsWith('/compact')
                    ? 'Sto riassumendo la conversazione…'
                    : pending.startsWith('/email')
                      ? 'Sto rifinendo la bozza…'
                      : pending.startsWith('/retry')
                        ? 'Sto rigenerando la risposta…'
                        : pending.startsWith('/')
                          ? '…'
                          : 'Sto pensando…'}
                </p>
              </>
            )}
          </div>

          {error && (
            <p role="alert" className="border border-red-900 bg-red-950/40 px-3 py-2 text-red-200 text-sm">
              {error}
            </p>
          )}

          {state && (
            <SourcesPicker
              state={state}
              disabled={pending !== null}
              onChange={(s) => void changeSources(s)}
            />
          )}

          {state && (
            <ContextMeter state={state} disabled={pending !== null} onCompact={() => void send('/compact')} />
          )}

          <div className="relative">
            {hints.length > 0 && (
              <ul className="absolute bottom-full mb-1 w-full border border-slate-700 bg-panel text-sm">
                {hints.map((c) => (
                  <li key={c.name}>
                    <button
                      type="button"
                      className="flex w-full gap-3 px-3 py-2 text-left hover:bg-slate-800"
                      onClick={() => setInput(`${c.name} `)}
                    >
                      <span className="font-mono text-emerald-400">{c.name}</span>
                      <span className="text-slate-400">{c.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {(state?.attachments?.length ?? 0) > 0 && (
              <ul aria-label="Allegati" className="mb-2 flex flex-wrap gap-2">
                {state?.attachments?.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center gap-1.5 border border-slate-700 px-2 py-1 text-slate-300 text-xs"
                    title={
                      a.truncated ? `Testo parziale (${a.text.length} su ${a.chars} caratteri)` : undefined
                    }
                  >
                    <FileText size={12} className="text-emerald-400" />
                    <span className="max-w-48 truncate">{a.name}</span>
                    <span className="text-slate-500">
                      {a.kind === 'pdf' && a.pages ? `${a.pages} pag.` : a.kind.toUpperCase()}
                      {a.truncated ? ' · parziale' : ''}
                    </span>
                    <button
                      type="button"
                      className={iconBtn}
                      aria-label={`Rimuovi allegato ${a.name}`}
                      disabled={pending !== null}
                      onClick={() => void detach(a.id)}
                    >
                      <X size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className={btnSecondary}
                aria-label="Allega PDF o Markdown"
                title="Allega PDF o Markdown (il testo entra nel contesto)"
                disabled={pending !== null || !state}
                onClick={() => void attach()}
              >
                <Paperclip size={14} />
              </button>
              <textarea
                aria-label="Messaggio"
                className={`${field} max-h-40 min-h-[3rem] flex-1 resize-y`}
                rows={2}
                placeholder="Chiedi qualcosa su task, progetti, sprint, note… (/ per i comandi, Invio per inviare)"
                value={input}
                disabled={!canAsk && !typingCommand}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
              />
              <button
                type="button"
                className={btnSecondary}
                aria-label="Invia"
                disabled={!input.trim() || pending !== null || (!canAsk && !typingCommand)}
                onClick={() => void send(input)}
              >
                <Send size={14} /> Invia
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
