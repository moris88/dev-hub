import type { RepoDoc } from '@shared/repo-docs'
import { filterRepoDocs } from '@shared/repo-docs'
import { useAtomValue } from 'jotai'
import { FilePlus2, Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ActiveFolder } from '../../components/ActiveFolder'
import {
  askConfirm,
  btnSecondary,
  Empty,
  field,
  iconBtn,
  ListRow,
  listBox,
  PageHeader,
  useToast,
} from '../../components/ui'
import { workFolderAtom } from '../../store/workFolder'
import { cleanError } from '../git/HistoryTab'
import { NameDialog } from '../git/NameDialog'
import { PresentationEditor } from './PresentationEditor'
import { PresentationGuide } from './PresentationGuide'

const NEW_DECK_TEMPLATE = `# Titolo della presentazione

---

## Primo punto
- Un’idea per slide
<!-- notes -->
Note del relatore.
`

/** Presentazioni: i file .md della cartella di lavoro, da modificare, revisionare e presentare. */
export function PresentationsView() {
  const toast = useToast()
  const folder = useAtomValue(workFolderAtom)
  const [docs, setDocs] = useState<RepoDoc[] | null>(null)
  const [query, setQuery] = useState('')
  const [current, setCurrent] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<RepoDoc | null>(null)

  const load = () => {
    if (!folder) return
    window.desktop.repoDocs
      .list(folder)
      .then(setDocs)
      .catch((e: unknown) => toast('error', cleanError(e)))
  }

  // Il file scelto resta valido solo nella cartella in cui è stato scelto.
  // biome-ignore lint/correctness/useExhaustiveDependencies: load ricarica l'elenco quando cambia la cartella
  useEffect(() => {
    setCurrent(null)
    load()
  }, [folder])

  if (!folder)
    return (
      <div className="px-6 py-5">
        <PageHeader
          title="Presentazioni"
          text="Ogni file .md della cartella di lavoro è una presentazione."
        />
        <div className="pt-4">
          <Empty>
            Scegli la cartella di lavoro dalla barra laterale («Cartella di lavoro»): qui compaiono i file
            .md.
          </Empty>
        </div>
      </div>
    )

  const visible = docs ? filterRepoDocs(docs, query) : []

  // Il nome resta .md e non può collidere con un altro file della stessa cartella.
  const renameTo = (doc: RepoDoc, value: string) => {
    const name = value.toLowerCase().endsWith('.md') ? value : `${value}.md`
    const dir = doc.path.slice(0, doc.path.length - doc.name.length)
    return { name, path: `${dir}${name}` }
  }

  const validateName = (doc: RepoDoc, value: string) => {
    if (/[\\/]/.test(value)) return 'Il nome non può contenere / o \\.'
    const target = renameTo(doc, value).path
    if (target !== doc.path && (docs ?? []).some((d) => d.path === target))
      return 'Esiste già un file con questo nome.'
    return null
  }

  const rename = async (doc: RepoDoc, value: string) => {
    try {
      const { name } = renameTo(doc, value)
      if (name === doc.name) {
        setRenaming(null)
        return
      }
      const rel = await window.desktop.ide.rename(folder, doc.path, name)
      if (current === doc.path) setCurrent(rel)
      setRenaming(null)
      load()
      toast('success', 'File rinominato.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  // Eliminazione definitiva del file: niente cestino, non si recupera.
  const remove = async (doc: RepoDoc) => {
    const ok = await askConfirm({
      title: 'Eliminare la presentazione?',
      text: `«${doc.name}» viene eliminato definitivamente dalla cartella. Non si può recuperare.`,
      confirmLabel: 'Elimina definitivamente',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.ide.delete(folder, doc.path)
      if (current === doc.path) setCurrent(null)
      load()
      toast('success', 'Presentazione eliminata.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  // Crea un file .md vuoto con uno scheletro, senza AI, e lo apre nell'editor.
  const createDeck = async () => {
    const taken = new Set((docs ?? []).map((d) => d.path))
    let name = 'presentazione.md'
    for (let n = 2; taken.has(name); n++) name = `presentazione-${n}.md`
    try {
      const rel = await window.desktop.ide.create(folder, '', name, 'file')
      await window.desktop.ide.save(folder, rel, NEW_DECK_TEMPLATE, '')
      setCurrent(rel)
      load()
      toast('success', 'Presentazione creata.')
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 px-6 py-5">
      <PageHeader
        title="Presentazioni"
        text="Le slide sono separate da una riga ---. Le note del relatore vanno dopo <!-- notes -->."
      />
      <ActiveFolder folder={folder} />
      <PresentationGuide />
      <div className="flex min-h-0 flex-1 gap-4">
        <aside className="flex w-72 shrink-0 flex-col gap-2">
          <button type="button" className={btnSecondary} onClick={() => void createDeck()}>
            <FilePlus2 size={14} /> Nuova presentazione
          </button>
          <input
            className={field}
            placeholder="Cerca un file…"
            aria-label="Cerca una presentazione"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {docs === null && <Empty>Cerco i file…</Empty>}
          {docs?.length === 0 && <Empty>Nessun file .md nella cartella di lavoro.</Empty>}
          <ul className={`${listBox} min-h-0 flex-1 overflow-y-auto`}>
            {visible.map((d) => (
              <ListRow
                key={d.path}
                active={current === d.path}
                title={d.name}
                subtitle={d.path === d.name ? undefined : d.path}
                onSelect={() => setCurrent(d.path)}
                actions={
                  <button
                    type="button"
                    className={iconBtn}
                    aria-label={`Rinomina ${d.name}`}
                    onClick={() => setRenaming(d)}
                  >
                    <Pencil size={14} />
                  </button>
                }
                onDelete={() => void remove(d)}
                deleteLabel={`Elimina ${d.name} definitivamente`}
              />
            ))}
          </ul>
        </aside>
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          {current ? (
            <PresentationEditor key={current} folder={folder} rel={current} />
          ) : (
            <Empty>Scegli un file dall'elenco.</Empty>
          )}
        </section>
      </div>
      {renaming && (
        <NameDialog
          title="Rinomina presentazione"
          label="Nuovo nome (il .md viene aggiunto da solo)"
          initial={renaming.name.replace(/\.md$/i, '')}
          confirmLabel="Rinomina"
          validate={(value) => validateName(renaming, value)}
          onClose={() => setRenaming(null)}
          onSubmit={(value) => rename(renaming, value)}
        />
      )}
    </div>
  )
}
