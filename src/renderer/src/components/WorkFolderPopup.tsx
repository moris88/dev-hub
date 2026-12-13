import { folderName } from '@shared/work-folder'
import { btnSecondary, Empty, ListRow, listBox, Modal } from './ui'

/** Scelta della cartella di lavoro: le cartelle già aperte, o una nuova da sfogliare. */
export function WorkFolderPopup({
  current,
  recent,
  onPick,
  onBrowse,
  onRemove,
  onClose,
}: {
  current: string
  recent: string[]
  onPick: (dir: string) => void
  onBrowse: () => void
  onRemove: (dir: string) => void
  onClose: () => void
}) {
  return (
    <Modal
      title="Cartella di lavoro"
      onClose={onClose}
      footer={
        <>
          <button type="button" className={btnSecondary} onClick={onBrowse}>
            Sfoglia…
          </button>
          <button type="button" className={btnSecondary} onClick={onClose}>
            Chiudi
          </button>
        </>
      }
    >
      <p className="mb-3 text-slate-400 text-sm">
        IDE, Claude, Git, Planning e Terminale useranno la cartella scelta. Quelle già aperte restano qui.
      </p>
      {recent.length === 0 ? (
        <Empty>Nessuna cartella ancora aperta: usa «Sfoglia…».</Empty>
      ) : (
        <ul className={listBox}>
          {recent.map((dir) => (
            <ListRow
              key={dir}
              active={dir === current}
              title={folderName(dir)}
              subtitle={dir}
              onSelect={() => onPick(dir)}
              onDelete={() => onRemove(dir)}
              deleteLabel="Togli dall'elenco (la cartella resta sul disco)"
            />
          ))}
        </ul>
      )}
    </Modal>
  )
}
