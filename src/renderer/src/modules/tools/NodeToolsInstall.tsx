import { NODE_TOOLS, type NodeManagerState, type NodeTool } from '@shared/node-versions'
import { useState } from 'react'
import { Checkbox } from '../../components/Checkbox'
import { askConfirm, btnPrimary, field, Label, useToast } from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { NodeToolVersions } from './NodeToolVersions'

/** Strumenti → Node.js: installa pnpm e/o yarn con npm dentro una versione di Node già installata. */
export function NodeToolsInstall({ managers, onDone }: { managers: NodeManagerState[]; onDone: () => void }) {
  const toast = useToast()
  const usable = managers.filter((m) => m.installed.length > 0)
  const [managerId, setManagerId] = useState('')
  const [version, setVersion] = useState('')
  const [picked, setPicked] = useState<Record<NodeTool, boolean>>({ pnpm: true, yarn: false })
  const [busy, setBusy] = useState(false)

  const manager = usable.find((m) => m.id === managerId) ?? usable[0]
  const installed = manager?.installed ?? []
  const current =
    installed.find((v) => v.version === version) ?? installed.find((v) => v.current) ?? installed[0]
  const tools = NODE_TOOLS.filter((t) => picked[t])

  if (!manager || !current) {
    return (
      <section className="space-y-2 border border-slate-800 p-4" aria-label="pnpm e yarn">
        <h3 className="font-semibold text-sm">pnpm e yarn</h3>
        <p className="text-slate-500 text-sm">
          Installa prima una versione di Node con nvm o fnm: pnpm e yarn si installano dentro una di quelle.
        </p>
      </section>
    )
  }

  const install = async () => {
    const label = tools.join(' e ')
    const ok = await askConfirm({
      title: `Installare ${label}?`,
      text: `Li installo con npm dentro Node ${current.version} (${manager.label}). La versione in uso non cambia.`,
      confirmLabel: 'Installa',
    })
    if (!ok) return
    setBusy(true)
    try {
      await window.desktop.nodeVersions.installTools(manager.id, current.version, tools)
      toast('success', `${label} installato in Node ${current.version}.`)
      onDone()
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 border border-slate-800 p-4" aria-label="pnpm e yarn">
      <h3 className="font-semibold text-sm">pnpm e yarn</h3>
      <p className="text-slate-500 text-xs">
        Installati con npm dentro una versione di Node già presente: pnpm 11 e yarn classico (1.x). La
        versione in uso non cambia. Dev Hub usa npm, pnpm e yarn della versione predefinita di nvm (su Windows
        quella attiva): installali lì per trovarli nei suoi comandi.
      </p>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <Label text="Gestore" className="w-40">
          <select
            className={field}
            aria-label="Gestore di Node"
            value={manager.id}
            disabled={busy}
            onChange={(e) => {
              setManagerId(e.target.value)
              setVersion('')
            }}
          >
            {usable.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Versione di Node" className="w-56">
          <select
            className={field}
            aria-label="Versione di Node"
            value={current.version}
            disabled={busy}
            onChange={(e) => setVersion(e.target.value)}
          >
            {installed.map((v) => (
              <option key={v.version} value={v.version}>
                v{v.version}
                {v.current ? ' (in uso)' : ''}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Strumenti">
          <div className="flex h-[2.125rem] items-center gap-4 text-slate-200">
            {NODE_TOOLS.map((t) => (
              <label key={t} className="flex items-center gap-2">
                <Checkbox
                  checked={picked[t]}
                  disabled={busy}
                  onChange={(v) => setPicked((p) => ({ ...p, [t]: v }))}
                />
                {t}
              </label>
            ))}
          </div>
        </Label>
        <button
          type="button"
          className={btnPrimary}
          disabled={busy || tools.length === 0}
          onClick={() => void install()}
        >
          {busy ? 'Installo…' : 'Installa'}
        </button>
      </div>
      <NodeToolVersions
        key={`${manager.id}:${current.version}`}
        managerId={manager.id}
        managerLabel={manager.label}
        version={current.version}
        onDone={onDone}
      />
    </section>
  )
}
