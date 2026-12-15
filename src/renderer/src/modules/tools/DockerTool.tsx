import {
  type ComposeAction,
  DOCKER_HUB_URL,
  type DockerAction,
  type DockerKind,
  type DockerState,
  isBuiltinNetwork,
} from '@shared/docker'
import type { GitRepo } from '@shared/git'
import { Box, Boxes, ExternalLink, FileCode, HardDrive, Layers, Network, SquareTerminal } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  askConfirm,
  Badge,
  btnDanger,
  btnPrimary,
  btnSecondary,
  Empty,
  field,
  type TabItem,
  Tabs,
  useToast,
} from '../../components/ui'
import { useOpenInBrowser } from '../../components/useOpenInBrowser'
import { cleanError } from '../git/HistoryTab'
import { DockerFiles } from './DockerFiles'
import { DockerImages } from './DockerImages'
import { DockerShell } from './DockerShell'

type Section = 'container' | 'image' | 'volume' | 'network' | 'compose' | 'files'
const SECTIONS: TabItem<Section>[] = [
  { id: 'container', icon: Box, label: 'Container' },
  { id: 'image', icon: Layers, label: 'Immagini' },
  { id: 'volume', icon: HardDrive, label: 'Volumi' },
  { id: 'network', icon: Network, label: 'Reti' },
  { id: 'compose', icon: Boxes, label: 'Compose' },
  { id: 'files', icon: FileCode, label: 'Crea Dockerfile e compose' },
]

/** Strumenti → Docker: lavora solo con il comando `docker` (niente Docker Desktop); se manca, la sezione è disabilitata. */
export function DockerTool() {
  const toast = useToast()
  const [state, setState] = useState<DockerState | null>(null)
  const [section, setSection] = useState<Section>('container')
  const [busy, setBusy] = useState('')
  const [output, setOutput] = useState<{ title: string; text: string } | null>(null)
  const [repos, setRepos] = useState<GitRepo[]>([])
  const [repoId, setRepoId] = useState('')
  const [composeFile, setComposeFile] = useState<string | null>(null)
  const [shell, setShell] = useState<string | null>(null)
  const openInBrowser = useOpenInBrowser()

  const load = useCallback(async () => {
    setBusy('load')
    try {
      setState(await window.desktop.docker.state())
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }, [toast])
  useEffect(() => {
    void load()
    // l'elenco delle repo serve solo alla scheda Compose: se non c'è, la scheda resta vuota
    void Promise.resolve()
      .then(() => window.desktop.git.repos.list())
      .then(setRepos)
      .catch(() => setRepos([]))
  }, [load])
  useEffect(() => {
    if (!repoId) return setComposeFile(null)
    void window.desktop.docker
      .composeFile(repoId)
      .then(setComposeFile)
      .catch(() => setComposeFile(null))
  }, [repoId])

  const act = async (kind: DockerKind, action: DockerAction, ref: string, ask?: string) => {
    if (
      ask &&
      !(await askConfirm({
        title: 'Confermi?',
        text: ask,
        confirmLabel: 'Elimina',
        danger: true,
      }))
    )
      return
    setBusy(`${kind}:${action}:${ref}`)
    try {
      await window.desktop.docker.run(kind, action, ref)
      setState(await window.desktop.docker.state())
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }
  const logs = async (ref: string) => {
    setBusy(`logs:${ref}`)
    try {
      setOutput({
        title: `Log di ${ref}`,
        text: (await window.desktop.docker.logs(ref)) || '(nessun log)',
      })
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }
  const compose = async (action: ComposeAction) => {
    setBusy(`compose:${action}`)
    try {
      const text = await window.desktop.docker.compose(repoId, action)
      setOutput({ title: `docker compose ${action}`, text: text || '(fatto)' })
      setState(await window.desktop.docker.state())
    } catch (e) {
      toast('error', cleanError(e))
    } finally {
      setBusy('')
    }
  }

  if (!state) return <p className="text-slate-500 text-sm">Cerco Docker…</p>
  if (!state.available)
    return (
      <div className="space-y-3 text-sm" role="status">
        <p className="text-amber-300">Docker non è disponibile: {state.reason}</p>
        <p className="text-slate-400">
          Dev Hub usa solo il comando <code>docker</code> (anche senza Docker Desktop, ad esempio dentro WSL).
        </p>
        <p className="flex flex-wrap gap-4">
          <a
            className="text-emerald-400 underline"
            href="https://docs.docker.com/desktop/setup/install/windows-install/"
            target="_blank"
            rel="noreferrer"
          >
            Scarica Docker Desktop per Windows
          </a>
          <a
            className="text-emerald-400 underline"
            href="https://docs.docker.com/engine/install/"
            target="_blank"
            rel="noreferrer"
          >
            Docker Engine (Linux/WSL)
          </a>
        </p>
        <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void load()}>
          Riprova
        </button>
      </div>
    )

  const row = 'flex flex-wrap items-center gap-2 border-slate-800 border-b px-3 py-2 text-sm'
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-slate-300">
          Docker <b>{state.version}</b>
        </span>
        <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => void load()}>
          {busy === 'load' ? 'Aggiorno…' : 'Aggiorna'}
        </button>
        <button type="button" className={btnSecondary} onClick={() => void openInBrowser(DOCKER_HUB_URL)}>
          <ExternalLink size={14} /> Apri Docker Hub
        </button>
      </div>
      {shell && <DockerShell container={shell} onClose={() => setShell(null)} />}
      <Tabs<Section>
        inline
        label="Sezioni Docker"
        tabs={SECTIONS.map((s) => (s.id === 'image' ? { ...s, badge: state.images.length } : s))}
        value={section}
        onChange={setSection}
      />
      {section === 'image' && <DockerImages images={state.images} onChanged={load} />}
      {section === 'files' && <DockerFiles repos={repos} />}

      {section === 'container' &&
        (state.containers.length === 0 ? (
          <Empty>Nessun container.</Empty>
        ) : (
          <ul aria-label="Container" className="border border-slate-800">
            {state.containers.map((c) => (
              <li key={c.id} className={row}>
                <span className="min-w-64 flex-1">
                  <b className="break-all">{c.name}</b> <span className="text-slate-500">{c.image}</span>
                  <span className="block text-slate-500 text-xs">
                    {c.status} {c.ports && `· ${c.ports}`}
                  </span>
                </span>
                <Badge>{c.state === 'running' ? 'in esecuzione' : c.state}</Badge>
                {c.state === 'running' ? (
                  <>
                    <button
                      type="button"
                      className={btnSecondary}
                      disabled={!!busy}
                      onClick={() => void act('container', 'stop', c.id)}
                    >
                      Ferma {c.name}
                    </button>
                    <button
                      type="button"
                      className={btnSecondary}
                      disabled={!!busy}
                      onClick={() => void act('container', 'restart', c.id)}
                    >
                      Riavvia {c.name}
                    </button>
                    <button type="button" className={btnSecondary} onClick={() => setShell(c.name)}>
                      <SquareTerminal size={14} /> Terminale {c.name}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={btnPrimary}
                    disabled={!!busy}
                    onClick={() => void act('container', 'start', c.id)}
                  >
                    Avvia {c.name}
                  </button>
                )}
                <button
                  type="button"
                  className={btnSecondary}
                  disabled={!!busy}
                  onClick={() => void logs(c.id)}
                >
                  Log {c.name}
                </button>
                <button
                  type="button"
                  className={btnDanger}
                  disabled={!!busy}
                  onClick={() =>
                    void act(
                      'container',
                      'remove',
                      c.id,
                      `Eliminare il container «${c.name}»? Anche se è in esecuzione.`,
                    )
                  }
                >
                  Elimina {c.name}
                </button>
              </li>
            ))}
          </ul>
        ))}

      {section === 'volume' &&
        (state.volumes.length === 0 ? (
          <Empty>Nessun volume.</Empty>
        ) : (
          <ul aria-label="Volumi" className="border border-slate-800">
            {state.volumes.map((v) => (
              <li key={v.name} className={row}>
                <span className="min-w-0 flex-1 break-all">{v.name}</span>
                <span className="text-slate-500 text-xs">{v.driver}</span>
                <button
                  type="button"
                  className={btnDanger}
                  disabled={!!busy}
                  onClick={() =>
                    void act(
                      'volume',
                      'remove',
                      v.name,
                      `Eliminare il volume «${v.name}»? I dati al suo interno andranno persi.`,
                    )
                  }
                >
                  Elimina volume {v.name}
                </button>
              </li>
            ))}
          </ul>
        ))}

      {section === 'network' &&
        (state.networks.length === 0 ? (
          <Empty>Nessuna rete.</Empty>
        ) : (
          <ul aria-label="Reti" className="border border-slate-800">
            {state.networks.map((n) => (
              <li key={n.id} className={row}>
                <span className="min-w-0 flex-1 break-all">{n.name}</span>
                <span className="text-slate-500 text-xs">
                  {n.driver} · {n.scope}
                </span>
                {!isBuiltinNetwork(n.name) && (
                  <button
                    type="button"
                    className={btnDanger}
                    disabled={!!busy}
                    onClick={() => void act('network', 'remove', n.name, `Eliminare la rete «${n.name}»?`)}
                  >
                    Elimina rete {n.name}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ))}

      {section === 'compose' && (
        <div className="space-y-3 text-sm">
          <select
            aria-label="Repo"
            className={field}
            value={repoId}
            onChange={(e) => setRepoId(e.target.value)}
          >
            <option value="">Scegli una repo…</option>
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          {repoId && !composeFile && (
            <p className="text-slate-400">In questa repo non c’è un file compose.</p>
          )}
          {repoId && composeFile && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400">{composeFile}</span>
              <button
                type="button"
                className={btnPrimary}
                disabled={!!busy}
                onClick={() => void compose('up')}
              >
                {busy === 'compose:up' ? 'Avvio…' : 'Compose up'}
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={!!busy}
                onClick={() => void compose('ps')}
              >
                Stato
              </button>
              <button
                type="button"
                className={btnSecondary}
                disabled={!!busy}
                onClick={() => void compose('logs')}
              >
                Log
              </button>
              <button
                type="button"
                className={btnDanger}
                disabled={!!busy}
                onClick={() => void compose('down')}
              >
                Compose down
              </button>
            </div>
          )}
        </div>
      )}

      {output && (
        <section aria-label="Output" className="border border-slate-800">
          <div className="flex items-center justify-between border-slate-800 border-b px-3 py-1.5 text-xs">
            <span className="text-slate-300">{output.title}</span>
            <button type="button" className={btnSecondary} onClick={() => setOutput(null)}>
              Chiudi
            </button>
          </div>
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap p-3 font-mono text-slate-300 text-xs">
            {output.text}
          </pre>
        </section>
      )}
    </div>
  )
}
