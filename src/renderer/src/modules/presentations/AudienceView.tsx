import { useCallback } from 'react'
import { Empty } from '../../components/ui'
import { SlideStage } from './SlideStage'
import { useSessionDeck } from './useSessionDeck'
import { useSlideKeys } from './useSlideKeys'

/** Finestra del pubblico: solo la slide corrente, a tutto schermo. Il controllo è nel presentatore o da tastiera. */
export function AudienceView({ sessionId }: { sessionId: string }) {
  const deck = useSessionDeck(sessionId)
  const count = deck.slides.length
  const close = useCallback(() => void window.desktop.slides.end(sessionId), [sessionId])
  useSlideKeys(count, deck.index, deck.go, close)

  if (deck.error)
    return (
      <Page>
        <Empty>{deck.error}</Empty>
      </Page>
    )
  if (deck.state === null || deck.slides.length === 0)
    return (
      <Page>
        <Empty>Carico la presentazione…</Empty>
      </Page>
    )
  const slide = deck.slides[Math.min(deck.index, count - 1)]
  if (!slide) return null
  return (
    <Page>
      <SlideStage
        markdown={slide.markdown}
        layout={slide.layout}
        label={`Slide ${slide.index + 1} di ${count}`}
      />
    </Page>
  )
}

function Page({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full min-h-0 flex-col bg-canvas p-3">{children}</div>
}
