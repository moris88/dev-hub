import { type GitRepo, repoForFolder } from '@shared/git'
import { folderName, sameFolder } from '@shared/work-folder'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { btnSecondary, Empty, iconBtn, ListRow, listBox, Modal } from './ui'

/** Cerca per testo su nome, percorso, descrizione e tag della repo salvata nella cartella. */
function matches(dir: string, repo: GitRepo | undefined, query: string): boolean {
  // i tag si salvano senza «#»: lo si toglie anche dalla ricerca
  const words = query.toLowerCase().replace(/#/g, '').split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const hay = [folderName(dir), dir, repo?.description ?? '', ...(repo?.tags ?? [])].join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}

/** Scelta della cartella di lavoro: le cartelle già aperte (con descrizione e tag), cercabili, o una nuova da sfogliare. */
export function WorkFolderPopup({
  current,
  recent,
  repos,
  onPick,
  onBrowse,
  onRemove,
  onEdit,
  onClose,
}: {
  current: string
  recent: string[]
  repos: GitRepo[]
  onPick: (dir: string) => void
  onBrowse: () => void
  onRemove: (dir: string) => void
  onEdit: (repo: GitRepo) => void
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const shown = recent.filter((dir) => matches(dir, repoForFolder(repos, dir) ?? undefined, query))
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
        IDE, Claude, Terminale, Git e Planning useranno la cartella scelta. Quelle già aperte restano qui.
      </p>
      {recent.length === 0 ? (
        <Empty>Nessuna cartella ancora aperta: usa «Sfoglia…».</Empty>
      ) : (
        <>
          <input
            type="search"
            aria-label="Cerca cartella"
            placeholder="Cerca per nome, descrizione o tag…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-3 w-full border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 text-sm outline-none focus:border-emerald-400"
          />
          {shown.length === 0 ? (
            <Empty>Nessuna cartella corrisponde.</Empty>
          ) : (
            <ul className={listBox}>
              {shown.map((dir) => {
                const repo = repoForFolder(repos, dir) ?? undefined
                const details = [repo?.description, repo?.tags.map((t) => `#${t}`).join(' ')]
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <ListRow
                    key={dir}
                    active={sameFolder(dir, current)}
                    title={folderName(dir)}
                    subtitle={
                      <>
                        {dir}
                        {details && <span className="block truncate text-slate-400">{details}</span>}
                      </>
                    }
                    onSelect={() => onPick(dir)}
                    actions={
                      repo && (
                        <button
                          type="button"
                          className={iconBtn}
                          aria-label={`Modifica descrizione e tag di ${repo.name}`}
                          title="Descrizione, tag e progetto"
                          onClick={() => onEdit(repo)}
                        >
                          <Pencil size={14} />
                        </button>
                      )
                    }
                    onDelete={() => onRemove(dir)}
                    deleteLabel="Togli dall'elenco (la cartella resta sul disco)"
                  />
                )
              })}
            </ul>
          )}
        </>
      )}
    </Modal>
  )
}
