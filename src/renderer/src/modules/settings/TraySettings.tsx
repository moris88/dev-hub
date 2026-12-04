import { normalizeTray, TRAY_ITEMS } from '@shared/tray'
import { useAtom } from 'jotai'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, SectionTitle, useToast } from '../../components/ui'
import { settingsAtom } from '../../store/atoms'

const label = (id: string) => TRAY_ITEMS.find((i) => i.id === id)?.label ?? id

/** Impostazioni → Notifiche → Menu dell'icona: quali voci mostrare nell'area di notifica e in che ordine. */
export function TraySettings() {
  const toast = useToast()
  const [settings, setSettings] = useAtom(settingsAtom)
  const [busy, setBusy] = useState(false)
  const items = normalizeTray(settings.tray).items
  const available = TRAY_ITEMS.filter((i) => !items.includes(i.id))

  const save = async (next: string[]) => {
    setBusy(true)
    try {
      setSettings(await window.desktop.data.saveSettings({ tray: { items: next } }))
    } catch (e) {
      toast('error', e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const move = (index: number, by: -1 | 1) => {
    const next = [...items]
    const target = index + by
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target] as string, next[index] as string]
    void save(next)
  }

  return (
    <section className="space-y-3" aria-label="Menu dell'icona nell'area di notifica">
      <SectionTitle>Menu dell'icona nell'area di notifica</SectionTitle>
      <p className="text-slate-400 text-sm">
        Scegli le voci del menu che si apre con il tasto destro sull'icona di Dev Hub e il loro ordine. «Esci»
        c'è sempre.
      </p>
      <ul aria-label="Voci del menu" className="flex max-w-2xl flex-col gap-1">
        {items.length === 0 && (
          <li className="text-slate-500 text-sm">Nessuna voce: il menu ha solo «Esci».</li>
        )}
        {items.map((id, i) => (
          <li key={id} className="flex items-center gap-2 border border-slate-800 p-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{label(id)}</span>
            <button
              type="button"
              className={btnSecondary}
              aria-label={`Sposta su ${label(id)}`}
              disabled={busy || i === 0}
              onClick={() => move(i, -1)}
            >
              <ArrowUp size={14} />
            </button>
            <button
              type="button"
              className={btnSecondary}
              aria-label={`Sposta giù ${label(id)}`}
              disabled={busy || i === items.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown size={14} />
            </button>
            <button
              type="button"
              className={btnSecondary}
              aria-label={`Togli ${label(id)}`}
              disabled={busy}
              onClick={() => void save(items.filter((x) => x !== id))}
            >
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      {available.length > 0 && (
        <div className="max-w-2xl">
          <div className="mb-1 text-slate-400 text-xs">Aggiungi al menu</div>
          <div className="flex flex-wrap gap-1">
            {available.map((i) => (
              <button
                key={i.id}
                type="button"
                className={btnSecondary}
                disabled={busy}
                onClick={() => void save([...items, i.id])}
              >
                <Plus size={14} /> {i.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
