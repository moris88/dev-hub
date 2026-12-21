import { deckTitle, slideAtLine, splitSlides } from '@shared/slides'
import { ChevronLeft, ChevronRight, MessageSquare, Presentation, Save } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { btnPrimary, btnSecondary, Empty, field, iconBtn, Markdown, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { SlideAiPanel } from './SlideAiPanel'
import { SlideStage } from './SlideStage'

interface Props {
  folder: string
  rel: string
  /** Un file creato dall'AI è pronto: la lista lo seleziona. */
  onOpen: (rel: string) => void
}

/** Un file .md della cartella: testo a sinistra, anteprima delle slide e AI a destra. */
export function PresentationEditor({ folder, rel, onOpen }: Props) {
  const toast = useToast()
  const [loaded, setLoaded] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [preview, setPreview] = useState(0)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const dirty = loaded !== null && text !== loaded
  const slides = useMemo(() => splitSlides(text), [text])
  const count = slides.length
  const shown = Math.min(preview, Math.max(0, count - 1))
  const slide = slides[shown]

  useEffect(() => {
    let cancelled = false
    setLoaded(null)
    setError(null)
    window.desktop.ide
      .read(folder, rel)
      .then((content) => {
        if (cancelled) return
        setLoaded(content)
        setText(content)
        setPreview(0)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(cleanError(e))
      })
    return () => {
      cancelled = true
    }
  }, [folder, rel])

  const save = async () => {
    if (loaded === null) return
    setSaving(true)
    try {
      // Il main rifiuta se il file è cambiato su disco da quando l'abbiamo letto.
      await window.desktop.ide.save(folder, rel, text, loaded)
      setLoaded(text)
      toast('success', 'Presentazione salvata.')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setSaving(false)
    }
  }

  // Il cursore decide da quale slide partire e quale mostrare nell'anteprima.
  const followCursor = (target: HTMLTextAreaElement) => {
    const line = target.value.slice(0, target.selectionStart).split('\n').length - 1
    setPreview(slideAtLine(splitSlides(target.value), line))
  }

  // Presenta dalla slide sotto il cursore (o dalla prima, se il campo non ha il focus).
  const present = async () => {
    if (count === 0) {
      toast('error', 'Il file non contiene slide.')
      return
    }
    const target = areaRef.current
    const line = target ? target.value.slice(0, target.selectionStart).split('\n').length - 1 : 0
    try {
      await window.desktop.slides.start(folder, rel, slideAtLine(slides, line))
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const comments = async () => {
    try {
      await window.desktop.slides.openComments(folder, rel)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  if (error) return <Empty>{error}</Empty>
  if (loaded === null) return <Empty>Carico il file…</Empty>

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate font-medium text-slate-100 text-sm" title={rel}>
          {deckTitle(text, rel)}
          {dirty && <span className="ml-2 text-amber-300 text-xs">· modifiche non salvate</span>}
        </p>
        <button type="button" className={btnPrimary} disabled={!dirty || saving} onClick={() => void save()}>
          <Save size={14} /> Salva
        </button>
        <button type="button" className={btnSecondary} onClick={() => void present()}>
          <Presentation size={14} /> Presenta
        </button>
        <button type="button" className={btnSecondary} onClick={() => void comments()}>
          <MessageSquare size={14} /> Commenti
        </button>
      </div>

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <textarea
          aria-label="Testo della presentazione"
          className={`${field} min-h-[24rem] flex-1 resize-none font-mono text-xs leading-relaxed`}
          ref={areaRef}
          value={text}
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onSelect={(e) => followCursor(e.currentTarget)}
          onKeyUp={(e) => followCursor(e.currentTarget)}
          onClick={(e) => followCursor(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'F5' && !e.ctrlKey) {
              e.preventDefault()
              void present()
            }
            if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              if (dirty) void save()
            }
          }}
        />

        <div className="flex min-h-0 min-w-0 flex-col gap-3 overflow-y-auto pr-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={iconBtn}
              aria-label="Slide precedente"
              disabled={shown === 0}
              onClick={() => setPreview(shown - 1)}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="min-w-0 flex-1 text-center text-slate-400 text-sm tabular-nums">
              {count === 0 ? 'Nessuna slide' : `Slide ${shown + 1} di ${count}`}
            </span>
            <button
              type="button"
              className={iconBtn}
              aria-label="Slide successiva"
              disabled={shown >= count - 1}
              onClick={() => setPreview(shown + 1)}
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <div className="flex h-72 shrink-0 flex-col">
            {slide ? (
              <SlideStage
                markdown={slide.markdown}
                layout={slide.layout}
                label={`Anteprima slide ${shown + 1}`}
              />
            ) : (
              <Empty>Scrivi una slide: separale con una riga ---</Empty>
            )}
          </div>
          {slide?.notes && (
            <div className="md border-slate-800 border-t pt-2 text-slate-300 text-sm">
              <p className="text-slate-500 text-xs uppercase tracking-wide">Note del relatore</p>
              <Markdown className="notes-md">{slide.notes}</Markdown>
            </div>
          )}
          <div className="border-slate-800 border-t pt-3">
            <SlideAiPanel
              folder={folder}
              markdown={text}
              onApply={(next) => {
                setText(next)
                setPreview(0)
              }}
              onOpenSlide={(index) => setPreview(index)}
              onCreated={onOpen}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
