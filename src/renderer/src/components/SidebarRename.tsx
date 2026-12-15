import { cleanSectionName, renameSection, SIDEBAR_NAME_MAX } from '@shared/sidebar'
import { useAtom } from 'jotai'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { sidebarPrefsAtom } from '../store/sidebar'
import { btnPrimary, btnSecondary, field, iconBtn, Label, Modal } from './ui'

/**
 * Matita accanto a una sezione in Impostazioni → Sidebar: apre un popup per cambiarne il nome
 * solo su questo computer. Il nome vuoto o uguale a quello predefinito ripristina la voce.
 */
export function SidebarRename({
  id,
  label,
  defaultLabel,
}: {
  id: string
  label: string
  defaultLabel: string
}) {
  const [prefs, setPrefs] = useAtom(sidebarPrefsAtom)
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState(label)

  const save = (name: string) => {
    const clean = cleanSectionName(name)
    setPrefs(renameSection(prefs, id, clean === defaultLabel ? '' : clean))
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        className={iconBtn}
        aria-label={`Rinomina ${label}`}
        title="Rinomina sezione"
        onClick={() => {
          setValue(label)
          setOpen(true)
        }}
      >
        <Pencil size={14} />
      </button>
      {open && (
        <Modal
          title="Rinomina sezione"
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className={btnSecondary} onClick={() => save(defaultLabel)}>
                Ripristina nome
              </button>
              <button type="button" className={btnSecondary} onClick={() => setOpen(false)}>
                Annulla
              </button>
              <button type="button" className={btnPrimary} onClick={() => save(value)}>
                Salva
              </button>
            </>
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              save(value)
            }}
          >
            <Label text={`Nome in sidebar (massimo ${SIDEBAR_NAME_MAX} caratteri)`}>
              <input
                className={field}
                value={value}
                maxLength={SIDEBAR_NAME_MAX}
                autoFocus
                placeholder={defaultLabel}
                onChange={(e) => setValue(e.target.value)}
              />
            </Label>
          </form>
          <p className="mt-2 text-slate-500 text-xs">
            Il nome cambia solo nella sidebar di questo computer: il sito del browser resta com’è.
          </p>
        </Modal>
      )}
    </>
  )
}
