import { shortcutLabel } from '@shared/shortcuts'
import { TRAY_ITEMS, TRAY_TIMER_MINUTES, trayTimerId } from '@shared/tray'
import { useAtomValue, useSetAtom } from 'jotai'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cleanError } from '../modules/git/HistoryTab'
import { type PendingCreate, pendingCreateAtom, settingsAtom, type View, viewAtom } from '../store/atoms'
import { browserSiteAtom } from '../store/browser'
import { useToast } from './ui'

const CREATE = TRAY_ITEMS.filter((i) => i.group === 'Crea' && i.id !== 'quick')
const CAPTURE = TRAY_ITEMS.filter((i) => i.id.startsWith('capture-'))

/** Voci del «+» che aprono una sezione (e, se serve, creano un elemento nuovo in essa). */
const SECTION_ITEMS: {
  id: string
  label: string
  view: View
  create?: PendingCreate
}[] = [
  { id: 'new-task', label: 'Nuovo task', view: 'work', create: 'task' },
  {
    id: 'new-project',
    label: 'Nuovo progetto',
    view: 'work',
    create: 'project',
  },
  { id: 'new-sprint', label: 'Nuovo sprint', view: 'work', create: 'sprint' },
  { id: 'new-event', label: 'Nuovo evento', view: 'planner', create: 'event' },
  { id: 'new-alarm', label: 'Nuovo allarme', view: 'alarms', create: 'alarm' },
  { id: 'open-browser', label: 'Apri Browser', view: 'browser' },
]

const item =
  'flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-300 text-sm hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50'

const MENU_GAP = 8
/** Sopra o sotto il pulsante, in base allo spazio: il menu non esce mai dalla finestra e, se serve, scorre. */
function menuPlace(rect: DOMRect | undefined): {
  up: boolean
  maxHeight: number
} {
  const below = window.innerHeight - (rect?.bottom ?? 0) - MENU_GAP
  const above = (rect?.top ?? 0) - MENU_GAP
  const up = below < 240 && above > below
  return { up, maxHeight: Math.max(120, up ? above : below) }
}

/** Il «+» della sidebar: crea al volo un elemento vuoto, apre una sezione su un nuovo elemento, cattura lo schermo, avvia un timer o apre la finestra di aggiunta rapida. */
export function QuickMenu() {
  const quickKey = useAtomValue(settingsAtom).reminders.quickShortcut
  const toast = useToast()
  const [open, setOpen] = useState(false)
  // dove sta il menu: sotto il pulsante (con l'altezza che resta nella finestra) o sopra, se sotto c'è poco spazio
  const [place, setPlace] = useState({ up: false, maxHeight: 0 })
  const ref = useRef<HTMLDivElement>(null)
  const setView = useSetAtom(viewAtom)
  const setPendingCreate = useSetAtom(pendingCreateAtom)
  const setBrowserSite = useSetAtom(browserSiteAtom)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const run = (id: string) => {
    setOpen(false)
    window.desktop.quick.run(id).catch((e) => toast('error', cleanError(e)))
  }

  /** Apre la sezione; se è un «Nuovo…», la vista crea subito il suo editor. */
  const openSection = (i: (typeof SECTION_ITEMS)[number]) => {
    setOpen(false)
    if (i.view === 'browser') setBrowserSite(null)
    setPendingCreate(i.create ?? null)
    setView(i.view)
  }

  return (
    <div ref={ref} className="flex shrink-0">
      <button
        type="button"
        title={`Crea al volo: nota, documento, codice, API, email, task, progetto, sprint, evento, allarme, cattura schermo, timer (${shortcutLabel(quickKey)} per l'aggiunta rapida)`}
        aria-label="Aggiunta rapida"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          if (!open) setPlace(menuPlace(ref.current?.getBoundingClientRect()))
          setOpen((o) => !o)
        }}
        className="grid h-full w-9 shrink-0 place-items-center border border-slate-800 text-slate-400 hover:border-emerald-400 hover:text-emerald-300"
      >
        <Plus size={16} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Aggiunta rapida"
          style={{ maxHeight: place.maxHeight }}
          className={`absolute left-0 z-30 w-60 overflow-y-auto border border-slate-700 bg-slate-950 py-1 shadow-xl ${place.up ? 'bottom-full mb-1' : 'top-full mt-1'}`}
        >
          <div className="px-3 pt-1 pb-0.5 text-[10px] text-slate-500 uppercase tracking-wide">Crea</div>
          {CREATE.map((i) => (
            <button key={i.id} type="button" role="menuitem" className={item} onClick={() => run(i.id)}>
              {i.label}
            </button>
          ))}
          {SECTION_ITEMS.map((i) => (
            <button key={i.id} type="button" role="menuitem" className={item} onClick={() => openSection(i)}>
              {i.label}
            </button>
          ))}
          <button type="button" role="menuitem" className={item} onClick={() => run('quick')}>
            Con testo, task o domanda all'AI…
          </button>
          <div className="mt-1 border-slate-800 border-t px-3 pt-2 pb-0.5 text-[10px] text-slate-500 uppercase tracking-wide">
            Cattura schermo
          </div>
          {CAPTURE.map((i) => (
            <button key={i.id} type="button" role="menuitem" className={item} onClick={() => run(i.id)}>
              {i.label}
            </button>
          ))}
          <div className="mt-1 border-slate-800 border-t px-3 pt-2 pb-0.5 text-[10px] text-slate-500 uppercase tracking-wide">
            Timer (minuti)
          </div>
          <div className="flex flex-wrap gap-1 px-3 pb-2">
            {TRAY_TIMER_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                role="menuitem"
                aria-label={`Timer di ${m} minuti`}
                className="border border-slate-700 px-2 py-0.5 text-slate-300 text-xs hover:border-emerald-400 hover:text-emerald-300"
                onClick={() => run(trayTimerId(m))}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
