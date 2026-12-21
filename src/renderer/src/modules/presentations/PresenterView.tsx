import { formatClock } from '@shared/time'
import { useCallback, useRef } from 'react'
import { btnDanger, btnSecondary, Empty, Markdown } from '../../components/ui'
import { useNow } from '../../lib/useNow'
import { SlideStage } from './SlideStage'
import { useSessionDeck } from './useSessionDeck'
import { useSlideKeys } from './useSlideKeys'

/** Finestra del presentatore: slide corrente, prossima, note del relatore e cronometro. */
export function PresenterView({ sessionId }: { sessionId: string }) {
  const deck = useSessionDeck(sessionId)
  const startedAt = useRef(Date.now())
  const now = useNow(1000, true)
  const close = useCallback(() => void window.desktop.slides.end(sessionId), [sessionId])
  const count = deck.slides.length
  useSlideKeys(count, deck.index, deck.go, close)

  if (deck.error)
    return (
      <Page>
        <Empty>{deck.error}</Empty>
      </Page>
    )
  if (count === 0)
    return (
      <Page>
        <Empty>Carico la presentazione…</Empty>
      </Page>
    )

  const index = Math.min(deck.index, count - 1)
  const slide = deck.slides[index]
  const next = deck.slides[index + 1]
  if (!slide) return null

  return (
    <Page>
      <header className="flex flex-wrap items-center gap-3 border-slate-800 border-b pb-3">
        <h1 className="min-w-0 flex-1 truncate font-semibold text-slate-100 text-lg">{deck.state?.rel}</h1>
        <span role="timer" className="font-mono text-emerald-300 text-lg tabular-nums">
          {formatClock(now.getTime() - startedAt.current)}
        </span>
        <span className="text-slate-400 text-sm tabular-nums">
          Slide {index + 1} di {count}
        </span>
        <button
          type="button"
          className={btnSecondary}
          disabled={index === 0}
          onClick={() => deck.go(index - 1)}
        >
          Precedente
        </button>
        <button
          type="button"
          className={btnSecondary}
          disabled={index >= count - 1}
          onClick={() => deck.go(index + 1)}
        >
          Successiva
        </button>
        <button type="button" className={btnDanger} onClick={close}>
          Termina presentazione
        </button>
      </header>
      <div className="grid min-h-0 flex-1 gap-3 pt-3 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-h-0 min-w-0 flex-col">
          <SlideStage
            markdown={slide.markdown}
            layout={slide.layout}
            label={`Slide ${index + 1} di ${count}`}
          />
        </div>
        <aside className="flex min-h-0 flex-col gap-3">
          <section aria-label="Slide successiva" className="flex h-44 shrink-0 flex-col">
            <p className="text-slate-500 text-xs uppercase tracking-wide">Prossima</p>
            {next ? (
              <SlideStage
                markdown={next.markdown}
                layout={next.layout}
                label={`Slide ${index + 2} di ${count}`}
              />
            ) : (
              <p className="text-slate-500 text-sm">Ultima slide.</p>
            )}
          </section>
          <section
            aria-label="Note del relatore"
            className="flex min-h-0 flex-1 flex-col border-slate-800 border-t pt-3"
          >
            <p className="text-slate-500 text-xs uppercase tracking-wide">Note</p>
            <div className="md min-h-0 flex-1 overflow-y-auto text-slate-200 text-sm">
              {slide.notes ? (
                <Markdown className="notes-md">{slide.notes}</Markdown>
              ) : (
                <p className="text-slate-500">Nessuna nota.</p>
              )}
            </div>
          </section>
        </aside>
      </div>
    </Page>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full min-h-0 flex-col gap-3 bg-canvas p-4">{children}</div>
}
