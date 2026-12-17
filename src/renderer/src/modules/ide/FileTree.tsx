import { type IdeEntry, parentRel, remapPath } from '@shared/ide'
import {
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  CornerLeftUp,
  FilePlus,
  FileText,
  Folder,
  FolderPlus,
  Loader2,
  Pencil,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useContextMenu } from '../../components/ContextMenu'
import type { MenuGroup } from '../../components/MenuButton'
import { askConfirm, iconBtn } from '../../components/ui'
import { FileIcon } from './FileIcon'
import { NewEntryForm } from './NewEntryForm'
import { TreeRenameInput } from './TreeRenameInput'

type Remap = (path: string) => string | null

/** Albero delle cartelle caricato un livello alla volta; crea, copia, rinomina ed elimina le voci. */
export function FileTree({
  root,
  selected,
  onOpen,
  onError,
  onPathChange,
  reloadKey,
}: {
  root: string
  selected: string | null
  onOpen: (path: string) => void
  onError: (message: string) => void
  /** Una voce è stata rinominata (`to`) o spostata nel cestino (`null`): le schede aperte la seguono. */
  onPathChange: (from: string, to: string | null) => void
  reloadKey: number
}) {
  const [children, setChildren] = useState<Record<string, IdeEntry[]>>({})
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState<string | null>(null)
  /** Cartella dove si crea: l'ultima cliccata, `''` = radice. */
  const [target, setTarget] = useState('')
  const [creating, setCreating] = useState<'file' | 'dir' | null>(null)
  const [busy, setBusy] = useState(false)
  /** Voce copiata, da incollare in una cartella (stesso progetto). */
  const [clip, setClip] = useState<IdeEntry | null>(null)
  const contextMenu = useContextMenu()
  const [renaming, setRenaming] = useState<string | null>(null)

  const load = useCallback(
    async (rel: string) => {
      setLoading(rel)
      try {
        const list = await window.desktop.ide.list(root, rel)
        setChildren((all) => ({ ...all, [rel]: list }))
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(null)
      }
    },
    [root, onError],
  )

  // cambiando cartella (o con «Ricarica») si riparte dalla radice
  // biome-ignore lint/correctness/useExhaustiveDependencies: reloadKey serve solo a forzare il ricaricamento
  useEffect(() => {
    setChildren({})
    setExpanded(new Set())
    setTarget('')
    setCreating(null)
    setRenaming(null)
    void load('')
  }, [load, reloadKey])

  const toggle = (rel: string) => {
    setTarget(rel)
    const next = new Set(expanded)
    if (next.has(rel)) next.delete(rel)
    else {
      next.add(rel)
      if (!children[rel]) void load(rel)
    }
    setExpanded(next)
  }

  /**
   * Ricarica l'albero dopo una modifica: le cartelle aperte restano aperte, rimappate al nuovo
   * percorso (`remap`); `expand` apre una cartella in più (quella dove si è incollato).
   */
  const reloadTree = async (remap: Remap = (p) => p, expand?: string) => {
    const next = new Set<string>()
    for (const p of expanded) {
      const m = remap(p)
      if (m !== null) next.add(m)
    }
    if (expand) next.add(expand)
    setExpanded(next)
    setChildren({})
    setTarget(remap(target) ?? '')
    await Promise.all(['', ...next].map((rel) => load(rel)))
  }

  /** Dopo una rinomina o un cestino: schede aperte, copia negli appunti e albero seguono il nuovo percorso. */
  const pathChanged = async (from: string, to: string | null) => {
    onPathChange(from, to)
    setClip((c) => (c && remapPath(c.path, from, to) === null ? null : c))
    await reloadTree((p) => remapPath(p, from, to))
  }

  /** Crea il file o la cartella nella cartella scelta, poi ricarica quel livello; un file si apre subito. */
  const create = async (name: string) => {
    if (!creating) return
    const kind = creating
    setBusy(true)
    try {
      const path = await window.desktop.ide.create(root, target, name, kind)
      setCreating(null)
      if (target) setExpanded((s) => new Set(s).add(target))
      await load(target)
      if (kind === 'file') onOpen(path)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const rename = async (entry: IdeEntry, name: string) => {
    setRenaming(null)
    const clean = name.trim()
    if (!clean || clean === entry.name) return
    try {
      const to = await window.desktop.ide.rename(root, entry.path, clean)
      await pathChanged(entry.path, to)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
    }
  }

  const trash = async (entry: IdeEntry) => {
    const ok = await askConfirm({
      title: `Eliminare «${entry.name}»?`,
      text: entry.dir
        ? 'La cartella e tutto il suo contenuto vanno nel cestino del sistema. Si ripristina da lì.'
        : 'Il file va nel cestino del sistema. Si ripristina da lì.',
      confirmLabel: 'Elimina',
      danger: true,
    })
    if (!ok) return
    try {
      await window.desktop.ide.trash(root, entry.path)
      await pathChanged(entry.path, null)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
    }
  }

  const paste = async (dirRel: string) => {
    if (!clip) return
    try {
      await window.desktop.ide.copy(root, clip.path, dirRel)
      await reloadTree((p) => p, dirRel || undefined)
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e))
    }
  }

  /** Voci del menu del tasto destro: su un file «Incolla» mette la copia nella sua cartella. */
  const menuGroups = (entry: IdeEntry): MenuGroup[] => {
    const dest = entry.dir ? entry.path : parentRel(entry.path)
    return [
      ...(entry.dir
        ? []
        : [
            {
              items: [
                {
                  label: 'Apri',
                  icon: FileText,
                  onSelect: () => onOpen(entry.path),
                },
              ],
            },
          ]),
      {
        items: [
          { label: 'Copia', icon: Copy, onSelect: () => setClip(entry) },
          {
            label: 'Incolla',
            icon: ClipboardPaste,
            hint: clip ? `«${clip.name}» in ${dest || 'radice'}` : 'Copia prima un file o una cartella',
            disabled: !clip,
            onSelect: () => void paste(dest),
          },
        ],
      },
      {
        items: [
          {
            label: 'Rinomina',
            icon: Pencil,
            onSelect: () => setRenaming(entry.path),
          },
          {
            label: 'Elimina',
            icon: Trash2,
            hint: 'Sposta nel cestino del sistema',
            onSelect: () => void trash(entry),
          },
        ],
      },
    ]
  }

  const render = (rel: string, depth: number) =>
    (children[rel] ?? []).map((e) => {
      const open = expanded.has(e.path)
      const pad = { paddingLeft: `${depth * 12 + 6}px` }
      if (renaming === e.path)
        return (
          <li key={e.path}>
            <TreeRenameInput
              initial={e.name}
              depthPad={`${depth * 12 + 6}px`}
              onSubmit={(name) => void rename(e, name)}
              onCancel={() => setRenaming(null)}
            />
          </li>
        )
      return (
        <li key={e.path}>
          <button
            type="button"
            title={e.path}
            style={pad}
            aria-expanded={e.dir ? open : undefined}
            aria-current={selected === e.path ? 'true' : undefined}
            onClick={() => (e.dir ? toggle(e.path) : onOpen(e.path))}
            onContextMenu={(ev) => contextMenu.open(ev, menuGroups(e))}
            className={`flex w-full items-center gap-1.5 py-1 pr-2 text-left text-sm ${
              selected === e.path
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
            }`}
          >
            {e.dir ? (
              <>
                {loading === e.path ? (
                  <Loader2 size={13} className="shrink-0 animate-spin" />
                ) : open ? (
                  <ChevronDown size={13} className="shrink-0" />
                ) : (
                  <ChevronRight size={13} className="shrink-0" />
                )}
                <Folder size={14} className="shrink-0 text-slate-400" />
              </>
            ) : (
              <FileIcon name={e.name} className="ml-[19px]" />
            )}
            <span className="truncate">{e.name}</span>
          </button>
          {e.dir && open && <ul>{render(e.path, depth + 1)}</ul>}
        </li>
      )
    })

  return (
    <div>
      <div className="flex items-center gap-1 border-slate-800 border-b px-2 py-1">
        <span className="min-w-0 flex-1 truncate text-slate-500 text-xs" title={target || 'radice'}>
          In: {target || 'radice'}
        </span>
        {target && (
          <button
            type="button"
            className={iconBtn}
            aria-label="Torna alla radice"
            title="Torna alla radice: le nuove voci vanno nella radice del progetto"
            onClick={() => setTarget('')}
          >
            <CornerLeftUp size={14} />
          </button>
        )}
        <button
          type="button"
          className={iconBtn}
          aria-label="Nuovo file"
          title="Nuovo file nella cartella indicata"
          onClick={() => setCreating('file')}
        >
          <FilePlus size={14} />
        </button>
        <button
          type="button"
          className={iconBtn}
          aria-label="Nuova cartella"
          title="Nuova cartella nella cartella indicata"
          onClick={() => setCreating('dir')}
        >
          <FolderPlus size={14} />
        </button>
      </div>
      {creating && (
        <NewEntryForm
          kind={creating}
          target={target}
          busy={busy}
          onSubmit={(name) => void create(name)}
          onCancel={() => setCreating(null)}
        />
      )}
      <ul aria-label="File del progetto" className="py-1">
        {loading === '' && !children[''] ? (
          <li className="px-3 py-2 text-slate-500 text-sm">Carico…</li>
        ) : (
          render('', 0)
        )}
      </ul>
      {contextMenu.node}
    </div>
  )
}
