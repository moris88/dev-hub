import type { SlideComment } from '@shared/slides'
import { SLIDE_COMMENT_MAX } from '@shared/slides'
import { CheckCircle2, Circle, MessageSquare, Send } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  chip,
  Empty,
  field,
  iconBtn,
  Label,
  ListRow,
  listBox,
  useToast,
} from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { SlideStage } from './SlideStage'
import { useSessionDeck } from './useSessionDeck'

const AUTHOR_KEY = 'devhub.slides.author'

/** Finestra dei commenti del team: una riga per commento, raggruppata per slide, con risoluzione. */
export function CommentsWindow({ sessionId }: { sessionId: string }) {
  const deck = useSessionDeck(sessionId)
  const toast = useToast()
  const [comments, setComments] = useState<SlideComment[] | null>(null)
  const [text, setText] = useState('')
  const [author, setAuthor] = useState(() => localStorage.getItem(AUTHOR_KEY) ?? '')
  const [onlyOpen, setOnlyOpen] = useState(true)
  const { state } = deck
  const count = deck.slides.length
  const index = Math.min(deck.index, Math.max(0, count - 1))
  const slide = deck.slides[index]

  useEffect(() => {
    if (!state) return
    window.desktop.slides
      .commentList(state.root, state.rel)
      .then(setComments)
      .catch((e: unknown) => toast('error', cleanError(e)))
  }, [state, toast])

  const add = useCallback(async () => {
    if (!state) return
    try {
      localStorage.setItem(AUTHOR_KEY, author.trim())
      const list = await window.desktop.slides.commentSave(state.root, state.rel, {
        slide: index,
        text,
        author,
      })
      setComments(list)
      setText('')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }, [state, index, text, author, toast])

  const toggle = async (c: SlideComment) => {
    if (!state) return
    try {
      setComments(await window.desktop.slides.commentResolve(state.root, state.rel, c.id, !c.resolved))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const remove = async (c: SlideComment) => {
    if (!state) return
    const ok = await askConfirm({
      title: 'Eliminare il commento?',
      text: 'Il commento sparisce per sempre. Il file della presentazione non cambia.',
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    try {
      setComments(await window.desktop.slides.commentRemove(state.root, state.rel, c.id))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  if (deck.error)
    return (
      <Page>
        <Empty>{deck.error}</Empty>
      </Page>
    )
  if (!state || comments === null)
    return (
      <Page>
        <Empty>Carico i commenti…</Empty>
      </Page>
    )

  const visible = comments
    .filter((c) => !onlyOpen || !c.resolved)
    .sort((a, b) => a.slide - b.slide || a.createdAt.localeCompare(b.createdAt))
  const openCount = comments.filter((c) => !c.resolved).length

  return (
    <Page>
      <header className="flex items-center gap-2 border-slate-800 border-b pb-3">
        <MessageSquare size={16} className="text-emerald-300" aria-hidden />
        <h1 className="min-w-0 flex-1 truncate font-semibold text-slate-100 text-base">{state.rel}</h1>
        <span className="text-slate-400 text-xs">{openCount} aperti</span>
      </header>

      <div className="flex items-center gap-2">
        <button
          type="button"
          className={chip(onlyOpen, true)}
          aria-pressed={onlyOpen}
          onClick={() => setOnlyOpen(true)}
        >
          Aperti
        </button>
        <button
          type="button"
          className={chip(!onlyOpen, true)}
          aria-pressed={!onlyOpen}
          onClick={() => setOnlyOpen(false)}
        >
          Tutti
        </button>
      </div>

      <ul className={`${listBox} min-h-0 flex-1 overflow-y-auto`}>
        {visible.length === 0 && <li className="px-3 py-4 text-slate-500 text-sm">Nessun commento.</li>}
        {visible.map((c) => (
          <ListRow
            key={c.id}
            leading={
              <button
                type="button"
                className={iconBtn}
                aria-label={c.resolved ? 'Riapri il commento' : 'Segna come risolto'}
                onClick={() => void toggle(c)}
              >
                {c.resolved ? <CheckCircle2 size={14} /> : <Circle size={14} />}
              </button>
            }
            title={<span className={c.resolved ? 'text-slate-500 line-through' : ''}>{c.text}</span>}
            subtitle={`Slide ${c.slide + 1}${c.author ? ` · ${c.author}` : ''} · ${new Date(c.createdAt).toLocaleString('it-IT')}`}
            onSelect={() => deck.go(c.slide)}
            onDelete={() => void remove(c)}
            deleteLabel="Elimina commento"
            wrap
          />
        ))}
      </ul>

      <section aria-label="Nuovo commento" className="space-y-2 border-slate-800 border-t pt-3">
        <p className="text-slate-400 text-xs">
          {slide ? `Commento alla slide ${index + 1} di ${count}` : 'Nessuna slide'}
        </p>
        {slide && <SlideStage markdown={slide.markdown} layout={slide.layout} label={`Slide ${index + 1}`} />}
        <Label text="Autore (facoltativo)">
          <input
            className={field}
            value={author}
            maxLength={60}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Il tuo nome"
          />
        </Label>
        <Label text="Commento">
          <textarea
            className={`${field} min-h-16`}
            value={text}
            maxLength={SLIDE_COMMENT_MAX}
            onChange={(e) => setText(e.target.value)}
            placeholder="Cosa va cambiato o chiarito in questa slide?"
          />
        </Label>
        <button
          type="button"
          className={btnPrimary}
          disabled={!text.trim() || !slide}
          onClick={() => void add()}
        >
          <Send size={14} /> Aggiungi commento
        </button>
      </section>
    </Page>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full min-h-0 flex-col gap-3 bg-canvas p-4">{children}</div>
}
