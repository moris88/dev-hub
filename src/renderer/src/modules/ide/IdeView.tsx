import { ideLanguage, remapPath } from '@shared/ide'
import { insertDebuggerAt, insertDebugLogAt } from '@shared/ide-debugger'
import { matchesShortcut } from '@shared/shortcuts'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { Maximize2, Minimize2, PanelLeft } from 'lucide-react'
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react'
import { CodeEditor } from '../../components/CodeEditor'
import { askConfirm, btnSecondary, Empty, PageHeader, useToast } from '../../components/ui'
import { usePersistedFlag } from '../../lib/usePersistedFlag'
import { useShortcuts } from '../../lib/useShortcuts'
import {
  ideActiveAtom,
  ideClaudeOpenAtom,
  ideFilesAtom,
  ideFullscreenAtom,
  pendingIdeOpenAtom,
} from '../../store/atoms'
import { workFolderAtom } from '../../store/workFolder'
import { FindBar, selectInEditor } from './FindBar'
import { IdeAiPanel } from './IdeAiPanel'
import { IdeClaudePanel, ideClaudeTerminals, startIdeClaude } from './IdeClaudePanel'
import { IdeFileActions } from './IdeFileActions'
import { IdeTerminalPanel } from './IdeScripts'
import { IdeSidebar, type SideTab } from './IdeSidebar'
import { IdeTabs } from './IdeTabs'
import { OpenInClaude } from './OpenInClaude'
import { OpenInGit } from './OpenInGit'
import { OpenInTerminal } from './OpenInTerminal'
import { useIdeTabsMemory } from './useIdeTabsMemory'

type OpenFile = {
  root: string
  path: string
  content: string
  original: string
}

const cleanError = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    '',
  )

const confirmDiscard = (text: string) =>
  askConfirm({
    title: 'Scartare le modifiche?',
    text,
    confirmLabel: 'Scarta',
    danger: true,
  })

/** IDE minimale: albero dei file di una cartella e un editor per piccole correzioni, con suggerimenti in JavaScript. */
export function IdeView() {
  const shortcuts = useShortcuts()
  const toast = useToast()
  // La cartella dell'IDE è la cartella di lavoro della barra laterale: qui non si sceglie.
  const workFolder = useAtomValue(workFolderAtom)
  const setWorkFolder = useSetAtom(workFolderAtom)
  const [root, setRoot] = useState(workFolder)
  const [files, setFiles] = useAtom(ideFilesAtom)
  const [active, setActive] = useAtom(ideActiveAtom)
  const [jumpTo, setJumpTo] = useAtom(pendingIdeOpenAtom)
  const [fullscreen, setFullscreen] = useAtom(ideFullscreenAtom)
  // L'esploratore (colonna sinistra) si può nascondere per dare spazio al codice; la scelta resta.
  const [explorer, setExplorer] = usePersistedFlag('devhub.ide.explorer', true)
  const [saving, setSaving] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [claudeOpen, setClaudeOpen] = useAtom(ideClaudeOpenAtom)
  const [findOpen, setFindOpen] = useState(false)
  // Corrispondenza scelta nella ricerca nel file: vale solo per il file in cui è stata trovata.
  const [reveal, setReveal] = useState<{
    path: string
    start: number
    end: number
  } | null>(null)
  const [sideTab, setSideTab] = useState<SideTab>('files')
  const editorRef = useRef<HTMLTextAreaElement>(null)
  const [pendingSelect, setPendingSelect] = useState<{
    path: string
    start: number
    end: number
  } | null>(null)
  const isDirty = (f: OpenFile) => f.content !== f.original
  const current = files.find((f) => f.root === root && f.path === active) ?? null
  const dirty = Boolean(current && isDirty(current))
  const memory = useIdeTabsMemory(root, files, active, setFiles, setActive)

  // Un risultato della ricerca apre il file e ne seleziona la corrispondenza appena l'editor è pronto.
  useEffect(() => {
    if (!pendingSelect || active !== pendingSelect.path) return
    const { start, end } = pendingSelect
    setPendingSelect(null)
    requestAnimationFrame(() => selectInEditor(editorRef.current, start, end))
  }, [pendingSelect, active])

  /** Dopo una sostituzione nella cartella: i file aperti e senza modifiche si ricaricano da disco. */
  const reloadReplaced = async (paths: string[]) => {
    for (const f of files.filter((x) => paths.includes(x.path) && !isDirty(x))) {
      const text = await window.desktop.ide.read(f.root, f.path).catch(() => null)
      if (text !== null) update(f.path, { content: text, original: text })
    }
  }

  const onError = useCallback((message: string) => toast('error', cleanError(message)), [toast])
  const update = (path: string, patch: Partial<OpenFile>) =>
    setFiles((all) => all.map((f) => (f.path === path ? { ...f, ...patch } : f)))

  const changeRoot = useCallback(
    async (dir: string) => {
      if (dir === root) return true
      const unsaved = files.filter((f) => f.content !== f.original)
      if (
        unsaved.length &&
        !(await confirmDiscard(`${unsaved.length} file con modifiche non salvate verranno chiusi.`))
      )
        return false
      setFiles([])
      setActive(null)
      setRoot(dir)
      return true
    },
    [root, files, setFiles, setActive],
  )

  // La cartella di lavoro cambia (barra laterale, Git, Claude): l'IDE la segue, dopo conferma se ci sono modifiche.
  // Si reagisce solo al cambio dell'atomo: un file aperto in un'altra cartella da Ctrl+K non lo rovescia.
  const seenWorkFolder = useRef(workFolder)
  useEffect(() => {
    if (seenWorkFolder.current === workFolder) return
    seenWorkFolder.current = workFolder
    void changeRoot(workFolder).then((ok) => {
      // rifiutato: la cartella di lavoro torna a quella dell'IDE
      if (!ok) setWorkFolder(root)
    })
  }, [workFolder, root, changeRoot, setWorkFolder])

  // Un risultato di «Codice» in Ctrl+K apre il file nella sua cartella, sulla corrispondenza.
  useEffect(() => {
    if (!jumpTo) return
    setJumpTo(null)
    const { root: dir, path, start, end } = jumpTo
    void (async () => {
      if (dir !== root && !(await changeRoot(dir))) return
      try {
        const text = await window.desktop.ide.read(dir, path)
        setFiles((all) =>
          all.some((f) => f.root === dir && f.path === path)
            ? all
            : [...all, { root: dir, path, content: text, original: text }],
        )
        setActive(path)
        setPendingSelect({ path, start, end })
      } catch (e) {
        toast('error', cleanError(e))
      }
    })()
  }, [jumpTo, root, changeRoot, setFiles, setActive, setJumpTo, toast])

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

  const closeAll = async () => {
    const unsaved = files.filter(isDirty).length
    if (unsaved && !(await confirmDiscard(`${unsaved} file con modifiche non salvate verranno chiusi.`)))
      return
    setFiles([])
    setActive(null)
  }

  /** Rinomina o eliminazione nell'albero: le schede aperte di questa cartella seguono il nuovo percorso, o si chiudono. */
  const pathChanged = (from: string, to: string | null) => {
    setFiles((all) =>
      all.flatMap((f) => {
        if (f.root !== root) return [f]
        const p = remapPath(f.path, from, to)
        return p === null ? [] : [{ ...f, path: p }]
      }),
    )
    setActive((a) => (a === null ? null : remapPath(a, from, to)))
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

  /** Applica un inserimento sopra la riga del cursore e riposiziona il cursore dopo il testo aggiunto. */
  const insertAtCaret = (insert: (content: string, caret: number) => { content: string; caret: number }) => {
    const el = editorRef.current
    if (!current || !el) return
    const r = insert(current.content, el.selectionStart)
    update(current.path, { content: r.content })
    requestAnimationFrame(() => selectInEditor(editorRef.current, r.caret, r.caret))
  }

  /** Inserisce `debugger` alla riga del cursore: il frontend si ferma lì quando gli strumenti sono aperti. */
  const insertDebugger = () => insertAtCaret(insertDebuggerAt)

  /** Inserisce `console.log('[DEBUG]')` alla riga del cursore, per un log veloce durante il debug. */
  const insertLog = () => insertAtCaret(insertDebugLogAt)

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (matchesShortcut(e, shortcuts.findInFolder)) {
      e.preventDefault()
      setSideTab('search')
    } else if (matchesShortcut(e, shortcuts.find)) {
      e.preventDefault()
      setFindOpen(true)
    } else if (matchesShortcut(e, shortcuts.save)) {
      e.preventDefault()
      void save()
    } else if (e.key === 'Tab' && !e.shiftKey && current) {
      // Tab inserisce due spazi invece di uscire dall'editor
      e.preventDefault()
      const el = e.currentTarget
      const { selectionStart: a, selectionEnd: b } = el
      update(current.path, {
        content: `${current.content.slice(0, a)}  ${current.content.slice(b)}`,
      })
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
    }
  }

  return (
    <div className={`flex h-full min-h-0 flex-col gap-3 ${fullscreen ? 'px-3 py-2' : 'px-6 py-5'}`}>
      <PageHeader title="IDE" text="Esplora i file di un progetto e fai piccole correzioni.">
        {root && (
          <button
            type="button"
            className={btnSecondary}
            onClick={() => setExplorer((v) => !v)}
            aria-pressed={!explorer}
            title={explorer ? 'Nascondi esplora file' : 'Mostra esplora file'}
          >
            <PanelLeft size={14} />
            {explorer ? 'Nascondi esplora file' : 'Mostra esplora file'}
          </button>
        )}
        <button
          type="button"
          className={btnSecondary}
          onClick={() => setFullscreen((v) => !v)}
          aria-pressed={fullscreen}
          title={fullscreen ? 'Torna alla vista normale' : 'Occupa tutta la finestra con l’IDE'}
        >
          {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          {fullscreen ? 'Esci da schermo intero' : 'Schermo intero'}
        </button>
        {root && <OpenInTerminal dir={root} />}
        {root && <OpenInClaude dir={root} />}
        {root && <OpenInGit dir={root} />}
      </PageHeader>
      {!root ? (
        <Empty>Scegli la cartella di una repo per vederne i file.</Empty>
      ) : (
        <div className="flex min-h-0 flex-1 border border-slate-800 bg-panel">
          {explorer && (
            <IdeSidebar
              root={root}
              tab={sideTab}
              onTab={setSideTab}
              selected={current?.path ?? null}
              dirtyPaths={files.filter(isDirty).map((f) => f.path)}
              onOpen={(p) => void open(p)}
              onPathChange={pathChanged}
              onOpenMatch={(path, m) => {
                setPendingSelect({ path, start: m.start, end: m.end })
                void open(path)
              }}
              onReplaced={(paths) => void reloadReplaced(paths)}
              onError={onError}
            />
          )}
          <section className="flex min-w-0 flex-1 flex-col">
            {files.length > 0 && (
              <IdeTabs
                tabs={files.map((f) => ({ path: f.path, dirty: isDirty(f) }))}
                active={current?.path ?? null}
                onSelect={setActive}
                onClose={(p) => void close(p)}
                onCloseAll={() => void closeAll()}
                actions={
                  current && (
                    <IdeFileActions
                      dirty={dirty}
                      saving={saving}
                      debuggable={ideLanguage(current.path) === 'javascript'}
                      onFind={() => setFindOpen(true)}
                      onDebugger={insertDebugger}
                      onLog={insertLog}
                      onAi={() => setAiOpen(true)}
                      claudeOpen={claudeOpen}
                      onClaude={() => {
                        // Il pannello si apre; un'istanza parte solo se non ce n'è già una (niente doppioni).
                        if (claudeOpen) return
                        setClaudeOpen(true)
                        if (ideClaudeTerminals.count() === 0) startIdeClaude(root, toast)
                      }}
                      onReload={() => void reloadFile()}
                      onSave={() => void save()}
                    />
                  )
                }
              />
            )}
            {current ? (
              <>
                {findOpen && (
                  <FindBar
                    content={current.content}
                    onReveal={(m) => setReveal({ path: current.path, ...m })}
                    onChange={(text) => update(current.path, { content: text })}
                    onClose={() => {
                      setFindOpen(false)
                      editorRef.current?.focus()
                    }}
                  />
                )}
                <CodeEditor
                  key={current.path}
                  textareaRef={editorRef}
                  value={current.content}
                  onChange={(v) => update(current.path, { content: v })}
                  onKeyDown={onKeyDown}
                  ariaLabel={`Contenuto di ${current.path}`}
                  language={ideLanguage(current.path)}
                  completions={ideLanguage(current.path) === 'javascript'}
                  minimap
                  caretAt={memory.caretOf(current.path)}
                  onCaret={(pos) => memory.setCaret(current.path, pos)}
                  reveal={reveal?.path === current.path ? reveal : undefined}
                />
                <div
                  role="status"
                  className="flex shrink-0 justify-end gap-4 border-slate-800 border-t px-3 py-1 text-slate-500 text-xs tabular-nums"
                >
                  <span>{current.content.split('\n').length.toLocaleString('it-IT')} righe</span>
                  <span>{current.content.length.toLocaleString('it-IT')} caratteri</span>
                </div>
              </>
            ) : (
              <p className="m-auto text-slate-500 text-sm">Apri un file dall'albero a sinistra.</p>
            )}
            <IdeTerminalPanel root={root} />
            {aiOpen && current && (
              <IdeAiPanel
                root={current.root}
                path={current.path}
                content={current.content}
                onApply={(text) => update(current.path, { content: text })}
                onClose={() => setAiOpen(false)}
              />
            )}
          </section>
          {claudeOpen && <IdeClaudePanel onClose={() => setClaudeOpen(false)} />}
        </div>
      )}
    </div>
  )
}
