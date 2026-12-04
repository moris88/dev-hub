import { type ClaudeCodeState, NO_FOLDER_MESSAGE } from '@shared/claude-code'
import { FolderOpen, Loader2, Terminal } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Badge, btnPrimary, btnSecondary, field, PageHeader, useToast } from '../../components/ui'

/** La cartella vale per questo computer, come il percorso a cui si riferisce. */
const FOLDER_KEY = 'devhub.claude.dir'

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

/** Sezione Claude: apre un terminale con Claude Code nella cartella scelta. Senza cartella non parte. */
export function ClaudeView() {
  const toast = useToast()
  const [folder, setFolder] = useState(readFolder)
  const [state, setState] = useState<ClaudeCodeState | null>(null)
  const [opening, setOpening] = useState(false)
  const dir = folder.trim()

  const check = useCallback(async () => {
    setState(null)
    try {
      setState(await window.desktop.claudeCode.state())
    } catch {
      setState({ installed: false, version: '' })
    }
  }, [])
  useEffect(() => {
    void check()
  }, [check])

  const change = (value: string) => {
    setFolder(value)
    try {
      localStorage.setItem(FOLDER_KEY, value)
    } catch {
      // senza memoria locale la cartella vale finché la sezione resta aperta
    }
  }

  const pick = async () => {
    try {
      const chosen = await window.desktop.claudeCode.pickFolder()
      if (chosen) change(chosen)
    } catch (e) {
      toast('error', cleanError(e))
    }
  }

  const open = async (e: FormEvent) => {
    e.preventDefault()
    if (!dir || !state?.installed || opening) return
    setOpening(true)
    try {
      await window.desktop.claudeCode.open(dir)
      toast('success', 'Terminale aperto con Claude Code.')
    } catch (err) {
      toast('error', cleanError(err))
    } finally {
      setOpening(false)
    }
  }

  return (
    <div className="h-full space-y-4 overflow-y-auto px-6 py-5">
      <PageHeader
        title="Claude"
        text="Apre un terminale con Claude Code nella cartella che scegli. Claude Code deve essere installato sul computer."
      />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {!state ? (
          <p className="text-slate-500">Cerco Claude Code…</p>
        ) : state.installed ? (
          <>
            <span className="text-slate-300">Claude Code installato</span>
            {state.version && <Badge>v{state.version}</Badge>}
          </>
        ) : (
          <>
            <p role="alert" className="text-amber-300">
              Non trovo il comando «claude». Installa Claude Code, poi riavvia Dev Hub o riprova.
            </p>
            <button type="button" className={btnSecondary} onClick={() => void check()}>
              Riprova
            </button>
          </>
        )}
      </div>
      <form className="max-w-2xl space-y-3" onSubmit={(e) => void open(e)}>
        <label className="block space-y-1 text-slate-400 text-xs" htmlFor="claude-folder">
          Cartella di avvio
        </label>
        <div className="flex gap-2">
          <input
            id="claude-folder"
            className={`${field} min-w-0 flex-1 font-mono`}
            placeholder="es. E:\\Progetti\\mia-app"
            spellCheck={false}
            value={folder}
            onChange={(e) => change(e.target.value)}
          />
          <button type="button" className={btnSecondary} onClick={() => void pick()}>
            <FolderOpen size={15} /> Scegli cartella…
          </button>
        </div>
        {!dir && <p className="text-slate-500 text-sm">{NO_FOLDER_MESSAGE}</p>}
        <button type="submit" className={btnPrimary} disabled={!dir || !state?.installed || opening}>
          {opening ? <Loader2 size={15} className="animate-spin" /> : <Terminal size={15} />} Avvia Claude
          Code
        </button>
      </form>
    </div>
  )
}
