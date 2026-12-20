import type { NodeManagerState, NodeVersionAction, NodeVersionsState } from '@shared/node-versions'
import { isNodeVersion } from '@shared/node-versions'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  ListRow,
  listBox,
  useToast,
} from '../../components/ui'
import { cleanError } from '../git/HistoryTab'
import { GlobalPackages } from './GlobalPackages'
import { NodeModulesCleaner } from './NodeModulesCleaner'
import { NodeToolsInstall } from './NodeToolsInstall'

/** Strumenti → Node.js: versioni di Node installate con nvm / fnm, installazione, rimozione e cambio di versione. */
export function NodeTool() {
  const toast = useToast()
  const [state, setState] = useState<NodeVersionsState | null>(null)
  const [busy, setBusy] = useState('')
  const [revision, setRevision] = useState(0)

  const load = useCallback(async () => {
    setBusy('load')
    try {
      setState(await window.desktop.nodeVersions.state())
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }, [toast])
  useEffect(() => {
    void load()
  }, [load])

  const refreshPath = async () => {
    setBusy('path')
    try {
      setState(await window.desktop.nodeVersions.refreshPath())
      toast('success', 'PATH aggiornato dal registro: pnpm e Node installati dopo l’avvio ora si trovano.')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  const act = async (m: NodeManagerState, action: NodeVersionAction, version: string, done: string) => {
    setBusy(`${m.id}:${action}:${version}`)
    try {
      await window.desktop.nodeVersions.run(m.id, action, version)
      toast('success', done)
      setState(await window.desktop.nodeVersions.state())
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  if (!state) return <p className="text-slate-500 text-sm">Cerco nvm e fnm…</p>
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-slate-300">
          Node nel PATH di Dev Hub: <b>{state.active ? `v${state.active}` : 'non trovato'}</b>
        </span>
        <button
          type="button"
          className={btnSecondary}
          disabled={!!busy}
          onClick={() => {
            // rimonta anche la sezione pnpm e yarn: si azzerano i controlli di versione mostrati
            setRevision((r) => r + 1)
            void load()
          }}
        >
          {busy === 'load' ? 'Aggiorno…' : 'Aggiorna'}
        </button>
        {state.windows && (
          <button
            type="button"
            className={btnSecondary}
            disabled={!!busy}
            title="Rilegge il PATH di Windows senza riavviare nulla: utile dopo aver installato pnpm o Node con l'app aperta"
            onClick={() => void refreshPath()}
          >
            {busy === 'path' ? 'Aggiorno il PATH…' : 'Aggiorna PATH'}
          </button>
        )}
      </div>
      {state.managers.length === 0 && (
        <Empty>
          Non trovo nvm (nvm-windows su Windows) né fnm. Installane uno e riapri Dev Hub: qui potrai
          installare, rimuovere e cambiare versione di Node.
          <span className="mt-3 flex flex-wrap justify-center gap-4">
            <a
              className="text-emerald-400 underline"
              href="https://github.com/coreybutler/nvm-windows/releases"
              target="_blank"
              rel="noreferrer"
            >
              Scarica nvm-windows
            </a>
            <a
              className="text-emerald-400 underline"
              href="https://github.com/Schniz/fnm#installation"
              target="_blank"
              rel="noreferrer"
            >
              Installa fnm
            </a>
            <a
              className="text-emerald-400 underline"
              href="https://github.com/nvm-sh/nvm#installing-and-updating"
              target="_blank"
              rel="noreferrer"
            >
              nvm per macOS/Linux
            </a>
          </span>
        </Empty>
      )}
      {state.managers.map((m) => (
        <ManagerCard key={m.id} m={m} busy={busy} onAct={(a, v, d) => act(m, a, v, d)} />
      ))}
      <NodeToolsInstall key={revision} managers={state.managers} onDone={() => void load()} />
      <GlobalPackages />
      <NodeModulesCleaner />
    </div>
  )
}

function ManagerCard({
  m,
  busy,
  onAct,
}: {
  m: NodeManagerState
  busy: string
  onAct: (action: NodeVersionAction, version: string, done: string) => Promise<void>
}) {
  const toast = useToast()
  const [available, setAvailable] = useState<string[] | null>(null)
  const [pick, setPick] = useState('')
  const [loading, setLoading] = useState(false)
  const installed = new Set(m.installed.map((v) => v.version))

  const loadAvailable = async () => {
    setLoading(true)
    try {
      const list = (await window.desktop.nodeVersions.available(m.id)).filter((v) => !installed.has(v))
      setAvailable(list)
      setPick(list[0] ?? '')
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setLoading(false)
    }
  }

  const remove = async (version: string) => {
    const ok = await askConfirm({
      title: `Rimuovere Node ${version}?`,
      text: `Disinstallo la versione ${version} con ${m.label}.`,
      confirmLabel: 'Rimuovi',
      danger: true,
    })
    if (ok) await onAct('uninstall', version, `Node ${version} rimosso.`)
  }

  const working = !!busy
  return (
    <section className="space-y-3 border border-slate-800 p-4" aria-label={m.label}>
      <div className="flex items-center gap-2">
        <h3 className="font-semibold text-sm">{m.label}</h3>
        <Badge>v{m.managerVersion}</Badge>
      </div>
      {m.installed.length === 0 && (
        <p className="text-slate-500 text-sm">Nessuna versione di Node installata.</p>
      )}
      {m.installed.length > 0 && (
        <ul aria-label={`Versioni installate con ${m.label}`} className={listBox}>
          {m.installed.map((v) => (
            <ListRow
              key={v.version}
              title={
                <span className="flex items-center gap-2 font-mono">
                  v{v.version}
                  {v.current && <Badge>in uso</Badge>}
                </span>
              }
              actions={
                v.current ? undefined : (
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={working}
                    aria-label={`Usa ${v.version}`}
                    onClick={() => void onAct('use', v.version, `Node ${v.version} impostato.`)}
                  >
                    Usa questa
                  </button>
                )
              }
              onDelete={v.current ? undefined : () => void remove(v.version)}
              deleteDisabled={working}
              deleteLabel={`Rimuovi Node ${v.version}`}
            />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <button
          type="button"
          className={btnSecondary}
          disabled={working || loading}
          onClick={() => void loadAvailable()}
        >
          {loading ? 'Cerco…' : 'Versioni disponibili'}
        </button>
        {available && (
          <select
            className={field}
            aria-label="Versione da installare"
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            {available.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
        <input
          className={field}
          aria-label="Altra versione"
          placeholder="es. 20.11.0"
          value={available ? '' : pick}
          disabled={!!available}
          onChange={(e) => setPick(e.target.value.trim().replace(/^v/, ''))}
        />
        <button
          type="button"
          className={btnPrimary}
          disabled={working || !isNodeVersion(pick)}
          onClick={() => void onAct('install', pick, `Node ${pick} installato.`)}
        >
          {busy === `${m.id}:install:${pick}` ? 'Installo…' : 'Installa'}
        </button>
      </div>
    </section>
  )
}
