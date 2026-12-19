import { Crop, FolderOpen, Monitor } from 'lucide-react'
import { useEffect } from 'react'
import { MenuGroupsList } from '../../components/MenuButton'
import { PopoverFrame } from '../../components/PopoverFrame'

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
      <MenuGroupsList
        groups={[
          {
            items: [
              {
                label: 'Cattura una porzione dello schermo',
                icon: Crop,
                onSelect: () => void window.desktop.barEvents.capture('region'),
              },
              {
                label: 'Cattura tutti gli schermi',
                icon: Monitor,
                onSelect: () => void window.desktop.barEvents.capture('all'),
              },
            ],
          },
          {
            items: [
              {
                label: 'Apri le catture',
                icon: FolderOpen,
                onSelect: () => void window.desktop.barEvents.openSection('attachments'),
              },
            ],
          },
        ]}
      />
    </PopoverFrame>
  )
}
