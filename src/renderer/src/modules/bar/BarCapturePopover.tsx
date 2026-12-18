import { Crop, FolderOpen, Monitor } from 'lucide-react'
import { useEffect } from 'react'
import { PopoverFrame } from '../../components/PopoverFrame'
import { ListRow, listBox } from '../../components/ui'

/** Menu Cattura della barra: una porzione dello schermo, tutti gli schermi, o la sezione delle catture. */
export function BarCapturePopover() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void window.desktop.barEvents.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <PopoverFrame title="Cattura">
      <ul className={`${listBox}`}>
        <ListRow
          wrap
          leading={<Crop size={15} className="text-emerald-400" />}
          title="Cattura una porzione dello schermo"
          onSelect={() => void window.desktop.barEvents.capture('region')}
        />
        <ListRow
          wrap
          leading={<Monitor size={15} className="text-slate-400" />}
          title="Cattura tutti gli schermi"
          onSelect={() => void window.desktop.barEvents.capture('all')}
        />
        <ListRow
          wrap
          leading={<FolderOpen size={15} className="text-slate-400" />}
          title="Apri le catture"
          onSelect={() => void window.desktop.barEvents.openSection('attachments')}
        />
      </ul>
    </PopoverFrame>
  )
}
