import { NOTIFY_ROUTE_LABELS, NOTIFY_ROUTES, type NotifyRoute } from '@shared/bar-popovers'
import { Bot, Settings } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ListRow, listBox } from '../../components/ui'

/** Menu Notifiche della barra: il robottino, con il percorso delle notifiche scelto con un clic. */
export function BarNotifyPopover() {
  const [route, setRoute] = useState<NotifyRoute | null>(null)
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
    <div className="flex h-screen w-screen flex-col overflow-hidden border border-slate-700 bg-panel">
      {error && <p className="border-b border-red-800 bg-red-950/40 p-2 text-red-300 text-xs">{error}</p>}
      <ul className={`${listBox} min-h-0 flex-1 overflow-y-auto border-0`}>
        <ListRow
          leading={<Settings size={15} className="text-emerald-400" />}
          title="Apri le impostazioni del robottino"
          onSelect={() => void window.desktop.barEvents.openSection('settings')}
        />
        {NOTIFY_ROUTES.map((id) => (
          <ListRow
            key={id}
            active={route === id}
            leading={<Bot size={15} className="text-slate-400" />}
            title={NOTIFY_ROUTE_LABELS[id]}
            onSelect={() => void choose(id)}
          />
        ))}
      </ul>
    </div>
  )
}
