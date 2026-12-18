import { type BarNotice, NOTIFY_ROUTE_LABELS, NOTIFY_ROUTES, type NotifyRoute } from '@shared/bar-popovers'
import { Bot, Settings } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PopoverFrame } from '../../components/PopoverFrame'
import { ListRow, listBox } from '../../components/ui'

/** Menu Notifiche della barra: il robottino, con il percorso delle notifiche e le ultime notifiche. */
export function BarNotifyPopover() {
  const [route, setRoute] = useState<NotifyRoute | null>(null)
  const [notices, setNotices] = useState<BarNotice[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void window.desktop.barEvents
      .notifyRoute()
      .then((value) => {
        if (alive) setRoute(value)
      })
      .catch((e: unknown) => {
        if (alive) setError(e instanceof Error ? e.message : String(e))
      })
    void window.desktop.barEvents
      .notices()
      .then((list) => {
        if (alive) setNotices(list)
      })
      .catch(() => undefined)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      alive = false
      window.removeEventListener('keydown', onKey)
    }
  }, [])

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
      {error && <p className="border-b border-red-800 bg-red-950/40 p-2 text-red-300 text-xs">{error}</p>}
      <ul className={`${listBox}`}>
        <ListRow
          wrap
          leading={<Settings size={15} className="text-emerald-400" />}
          title="Apri le impostazioni del robottino"
          onSelect={() => void window.desktop.barEvents.openSection('settings')}
        />
        {NOTIFY_ROUTES.map((id) => (
          <ListRow
            wrap
            key={id}
            active={route === id}
            leading={<Bot size={15} className="text-slate-400" />}
            title={NOTIFY_ROUTE_LABELS[id]}
            onSelect={() => void choose(id)}
          />
        ))}
        {notices.length === 0 && (
          <li className="px-3 py-2 text-slate-500 text-xs">Nessuna notifica di recente.</li>
        )}
        {notices.map((notice) => (
          <ListRow
            wrap
            key={notice.at}
            title={notice.title}
            subtitle={notice.body}
            leading={<Bot size={15} className="text-slate-500" />}
          />
        ))}
      </ul>
    </PopoverFrame>
  )
}
