import type { DocName } from '@shared/planning/types'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { btnDanger, btnSecondary, Modal } from '../../components/ui'
import { DocsPicker } from './DocsPicker'

/** Elimina per sempre un planning (in corso con `file` vuoto, o in archivio) e, a scelta, i suoi .md. */
export function DeletePlanning({
  folder,
  id,
  file,
  name,
  onConfirm,
  onClose,
}: {
  folder: string
  id: string
  file: string
  name: string
  onConfirm: (docs: DocName[]) => void
  onClose: () => void
}) {
  const [docs, setDocs] = useState<DocName[]>([])
  return (
    <Modal
      title="Eliminare il planning?"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Annulla
          </button>
          <button type="button" className={btnDanger} onClick={() => onConfirm(docs)}>
            <Trash2 size={14} /> Elimina
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <p className="text-slate-300">
          Il planning di «{name}» viene cancellato per sempre e non si può recuperare. Gli altri file del
          progetto non cambiano.
        </p>
        <DocsPicker folder={folder} id={id} file={file} value={docs} onChange={setDocs} />
      </div>
    </Modal>
  )
}
