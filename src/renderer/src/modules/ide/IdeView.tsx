import { ideLanguage } from '@shared/ide'
import { useAtom } from 'jotai'
import { FolderOpen, RefreshCw, Save, Undo2 } from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import {
  askConfirm,
  btnPrimary,
  btnSecondary,
  Empty,
  iconBtn,
  PageHeader,
  useToast,
} from '../../components/ui'
import { ideActiveAtom, ideFilesAtom, pendingIdeDirAtom } from '../../store/atoms'
import { FileTree } from './FileTree'
import { IdeTabs } from './IdeTabs'

type OpenFile = { root: string; path: string; content: string; original: string }

/** La cartella vale per questo computer, come il percorso a cui si riferisce. */
const FOLDER_KEY = 'devhub.ide.dir'

const readFolder = (): string => {
  try {
    return localStorage.getItem(FOLDER_KEY) ?? ''
  } catch {
    return ''
  }
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const confirmDiscard = (text: string) =>
  askConfirm({ title: 'Scartare le modifiche?', text, confirmLabel: 'Scarta', danger: true })

/** IDE minimale: albero dei file di una cartella e un editor per piccole correzioni, senza autocompletamento. */
export function IdeView() {
  const toast = useToast()
  const [root, setRoot] = useState(readFolder)
  const [files, setFiles] = useAtom(ideFilesAtom)
  const [active, setActive] = useAtom(ideActiveAtom)
  const [pending, setPending] = useAtom(pendingIdeDirAtom)
  const [reloadKey, setReloadKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const isDirty = (f: OpenFile) => f.content !== f.original
  const current = files.find((f) => f.root === root && f.path === active) ?? null
  const dirty = Boolean(current && isDirty(current))

  const onError = useCallback((message: string) => toast('error', cleanError(message)), [toast])
  const update = (path: string, patch: Partial<OpenFile>) =>
    setFiles((all) => all.map((f) => (f.path === path ? { ...f, ...patch } : f)))

  const changeRoot = useCallback(
    async (dir: string) => {
      if (dir === root) return
      const unsaved = files.filter((f) => f.content !== f.original)
      if (
        unsaved.length &&
        !(await confirmDiscard(`${unsaved.length} file con modifiche non salvate verranno chiusi.`))
      )
        return
      try {
        localStorage.setItem(FOLDER_KEY, dir)
      } catch {
        // senza localStorage la cartella vale solo per questa sessione
      }
      setFiles([])
      setActive(null)
      setRoot(dir)
    },
    [root, files, setFiles, setActive],
  )

  // «Apri nell'IDE» dalla sezione Git
  useEffect(() => {
    if (pending === null) return
    setPending(null)
    if (pending.trim()) void changeRoot(pending.trim())
  }, [pending, setPending, changeRoot])

  const pick = async () => {
    try {
      const chosen = await window.desktop.ide.pickFolder()
      if (chosen) await changeRoot(chosen)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  /** Un file già aperto diventa solo la scheda attiva; altrimenti si apre in una scheda nuova. */
  const open = async (path: string) => {
    if (files.some((f) => f.path === path)) return setActive(path)
    try {
      const text = await window.desktop.ide.read(root, path)
      setFiles((all) => [...all, { root, path, content: text, original: text }])
      setActive(path)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const close = async (path: string) => {
    const f = files.find((x) => x.path === path)
    if (!f || (isDirty(f) && !(await confirmDiscard(`Le modifiche a ${path} non sono salvate.`)))) return
    const i = files.indexOf(f)
    const rest = files.filter((x) => x !== f)
    setFiles(rest)
    if (active === path) setActive((rest[i] ?? rest[i - 1])?.path ?? null)
  }

  const save = async () => {
    if (!current || !dirty || saving) return
    setSaving(true)
    try {
      await window.desktop.ide.save(current.root, current.path, current.content, current.original)
      update(current.path, { original: current.content })
      toast('success', `${current.path} salvato.`)
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setSaving(false)
    }
  }

  const reloadFile = async () => {
    if (!current || (dirty && !(await confirmDiscard(`Le modifiche a ${current.path} non sono salvate.`))))
      return
    try {
      const text = await window.desktop.ide.read(current.root, current.path)
      update(current.path, { content: text, original: text })
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      void save()
    } else if (e.key === 'Tab' && !e.shiftKey && current) {
      // Tab inserisce due spazi invece di uscire dall'editor
      e.preventDefault()
      const el = e.currentTarget
      const { selectionStart: a, selectionEnd: b } = el
      update(current.path, { content: `${current.content.slice(0, a)}  ${current.content.slice(b)}` })
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 px-6 py-5">
      <PageHeader title="IDE" text="Esplora i file di un progetto e fai piccole correzioni.">
        <button type="button" className={btnSecondary} onClick={() => void pick()}>
          <FolderOpen size={14} /> Scegli cartella
        </button>
      </PageHeader>
      {!root ? (
        <Empty>Scegli la cartella di una repo per vederne i file.</Empty>
      ) : (
        <div className="flex min-h-0 flex-1 border border-slate-800 bg-panel">
          <aside className="flex w-64 shrink-0 flex-col border-slate-800 border-r">
            <div className="flex items-center gap-1 border-slate-800 border-b px-2 py-1.5">
              <span className="min-w-0 flex-1 truncate font-mono text-slate-400 text-xs" title={root}>
                {root}
              </span>
              <button
                type="button"
                className={iconBtn}
                title="Ricarica l'albero"
                aria-label="Ricarica l'albero"
                onClick={() => setReloadKey((k) => k + 1)}
              >
                <RefreshCw size={14} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">
              <FileTree
                root={root}
                selected={current?.path ?? null}
                onOpen={(p) => void open(p)}
                onError={onError}
                reloadKey={reloadKey}
              />
            </div>
          </aside>
          <section className="flex min-w-0 flex-1 flex-col">
            {files.length > 0 && (
              <IdeTabs
                tabs={files.map((f) => ({ path: f.path, dirty: isDirty(f) }))}
                active={current?.path ?? null}
                onSelect={setActive}
                onClose={(p) => void close(p)}
              />
            )}
            {current ? (
              <>
                <div className="flex items-center gap-2 border-slate-800 border-b px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-slate-300 text-sm">
                    {current.path}
                    {dirty && <span className="ml-2 text-amber-400">● non salvato</span>}
                  </span>
                  <button
                    type="button"
                    className={iconBtn}
                    title="Ricarica da disco"
                    aria-label="Ricarica da disco"
                    onClick={() => void reloadFile()}
                  >
                    <Undo2 size={14} />
                  </button>
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={!dirty || saving}
                    onClick={() => void save()}
                  >
                    <Save size={14} /> Salva
                  </button>
                </div>
                <CodeEditor
                  key={current.path}
                  value={current.content}
                  onChange={(v) => update(current.path, { content: v })}
                  onKeyDown={onKeyDown}
                  ariaLabel={`Contenuto di ${current.path}`}
                  language={ideLanguage(current.path)}
                />
              </>
            ) : (
              <p className="m-auto text-slate-500 text-sm">Apri un file dall'albero a sinistra.</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
