import { DOC_FOLDER_NAME_MAX, type DocFolderFilter, folderNameError } from '@shared/doc-folders'
import { newDocFolder } from '@shared/factories'
import type { Doc, DocFolder } from '@shared/types'
import { FolderPlus, Pencil } from 'lucide-react'
import { useState } from 'react'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  field,
  iconBtn,
  ListRow,
  listBox,
  SectionTitle,
  useToast,
} from '../../components/ui'
import { useDocFolders } from '../../store/documentFolders'

interface FolderForm {
  /** Cartella in rinomina; null = nuova cartella. */
  id: string | null
  name: string
}

/** Messaggio dell'errore di un comando IPC, senza il prefisso tecnico di Electron. */
const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

/**
 * Cartelle dei documenti: solo un modo di raggruppare la lista. Non crea né sposta file sul disco;
 * eliminare una cartella lascia i suoi documenti nell'elenco principale.
 */
export function DocFolders({
  docs,
  filter,
  onFilter,
}: {
  /** Documenti non cestinati. */
  docs: Doc[]
  filter: DocFolderFilter
  onFilter: (next: DocFolderFilter) => void
}) {
  const toast = useToast()
  const { folders, save, remove } = useDocFolders()
  const [form, setForm] = useState<FolderForm | null>(null)
  const [error, setError] = useState<string | null>(null)

  const countIn = (id: string) => docs.filter((d) => d.folderId === id).length

  const submit = async () => {
    if (!form) return
    const problem = folderNameError(form.name, folders, form.id)
    if (problem) {
      setError(problem)
      return
    }
    try {
      const current = folders.find((f) => f.id === form.id)
      const saved = await save(current ? { ...current, name: form.name } : newDocFolder({ name: form.name }))
      if (!current) onFilter(saved.id)
      setForm(null)
      setError(null)
    } catch (e) {
      setError(cleanError(e))
    }
  }

  const askRemove = (folder: DocFolder) => {
    void askConfirm({
      title: `Eliminare la cartella «${folder.name}»?`,
      text: 'I documenti che contiene restano nell’elenco, senza cartella. Non viene cancellato nessun file.',
      confirmLabel: 'Elimina cartella',
      danger: true,
    }).then(async (ok) => {
      if (!ok) return
      try {
        await remove(folder.id)
        if (filter === folder.id) onFilter('all')
        toast('success', 'Cartella eliminata.')
      } catch {
        toast('error', 'Eliminazione non riuscita.')
      }
    })
  }

  return (
    <section aria-label="Cartelle dei documenti" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>Cartelle</SectionTitle>
        <button
          type="button"
          className={iconBtn}
          aria-label="Nuova cartella"
          title="Nuova cartella"
          onClick={() => {
            setForm({ id: null, name: '' })
            setError(null)
          }}
        >
          <FolderPlus size={14} />
        </button>
      </div>

      {form && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <input
            aria-label="Nome della cartella"
            autoFocus
            maxLength={DOC_FOLDER_NAME_MAX}
            placeholder="Nome della cartella"
            className={field}
            value={form.name}
            onChange={(e) => {
              setForm({ ...form, name: e.target.value })
              setError(null)
            }}
          />
          {error && (
            <p role="alert" className="text-red-300 text-xs">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className={btnPrimary}>
              Salva
            </button>
            <button type="button" className={btnSecondary} onClick={() => setForm(null)}>
              Annulla
            </button>
          </div>
        </form>
      )}

      <ul aria-label="Elenco cartelle" className={`max-h-48 overflow-y-auto ${listBox}`}>
        <ListRow
          active={filter === 'all'}
          title="Tutti i documenti"
          subtitle={`${docs.length} documenti`}
          onSelect={() => onFilter('all')}
        />
        {folders.map((f) => (
          <ListRow
            key={f.id}
            active={filter === f.id}
            title={f.name}
            subtitle={`${countIn(f.id)} documenti`}
            onSelect={() => onFilter(f.id)}
            actions={
              <button
                type="button"
                className={iconBtn}
                aria-label={`Rinomina la cartella ${f.name}`}
                title="Rinomina"
                onClick={() => {
                  setForm({ id: f.id, name: f.name })
                  setError(null)
                }}
              >
                <Pencil size={14} />
              </button>
            }
            onDelete={() => askRemove(f)}
            deleteLabel="Elimina cartella"
          />
        ))}
      </ul>
    </section>
  )
}
