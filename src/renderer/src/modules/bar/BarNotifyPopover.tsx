import { type BarNotice, NOTIFY_ROUTE_LABELS, NOTIFY_ROUTES, type NotifyRoute } from '@shared/bar-popovers'
import type { BarTerminal } from '@shared/bar-terminals'
import { Bot, Settings, SquareTerminal } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { MenuGroupsList, menuGroupTitleClass, menuInfoClass } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'
import { useBarPopoverOpen } from '../../lib/useBarPopoverOpen'

/** Menu Notifiche della barra: il robottino, con il percorso delle notifiche e le ultime notifiche. */
export function BarNotifyPopover() {
  const [route, setRoute] = useState<NotifyRoute | null>(null)
  const [notices, setNotices] = useState<BarNotice[]>([])
  const [error, setError] = useState<string | null>(null)
  const [terminals, setTerminals] = useState<BarTerminal[]>([])

  const load = useCallback(() => {
    window.desktop.barEvents
      .terminalsState()
      .then(setTerminals)
      .catch(() => undefined)
    window.desktop.barEvents
      .notifyRoute()
      .then(setRoute)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
    window.desktop.barEvents
      .notices()
      .then(setNotices)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    load()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [load])
  useBarPopoverOpen(load)

  // Il menu si chiude nel main; il terminale si ritrova nella sua sezione.
  const openTerminal = (terminal: BarTerminal) => {
    setError(null)
    window.desktop.barEvents
      .openTerminal(terminal)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const choose = async (next: NotifyRoute) => {
    setError(null)
    try {
      await window.desktop.barEvents.setNotifyRoute(next)
      setRoute(next)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <PopoverFrame title="Robottino e notifiche">
      {error && <p className={`${menuInfoClass} text-red-300 text-xs`}>{error}</p>}
      <MenuGroupsList
        groups={[
          // Terminali e cloud aperti: uno per riga, come nel gruppo «Terminali aperti».
          ...(terminals.length > 0
            ? [
                {
                  title: `Terminali aperti (${terminals.length})`,
                  items: terminals.map((t) => ({
                    label: t.title,
                    hint: t.detail,
                    icon: SquareTerminal,
                    onSelect: () => openTerminal(t),
                  })),
                },
              ]
            : []),
          {
            items: [
              {
                label: 'Apri le impostazioni del robottino',
                icon: Settings,
                onSelect: () => void window.desktop.barEvents.openSection('settings'),
              },
            ],
          },
          {
            title: 'Percorso',
            items: NOTIFY_ROUTES.map((id) => ({
              label: NOTIFY_ROUTE_LABELS[id],
              icon: Bot,
              selected: route === id,
              onSelect: () => void choose(id),
            })),
          },
        ]}
      />
      <div className="mt-1 border-slate-800 border-t pt-1">
        <div className={menuGroupTitleClass}>Ultime notifiche</div>
        {notices.length === 0 && (
          <p className={`${menuInfoClass} text-slate-500 text-xs`}>Nessuna notifica di recente.</p>
        )}
        {notices.map((notice) => (
          <div key={notice.at} className={menuInfoClass}>
            <Bot size={15} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">
              <span className="block">{notice.title}</span>
              <span className="block text-slate-500 text-xs">{notice.body}</span>
            </span>
          </div>
        ))}
      </div>
    </PopoverFrame>
  )
}
