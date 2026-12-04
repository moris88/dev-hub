import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  COMPOSE_FILES,
  composeArgs,
  type DockerState,
  dockerArgs,
  isComposeAction,
  isDockerAction,
  isDockerKind,
  isDockerRef,
  mapContainer,
  mapNetwork,
  mapVolume,
  parseJsonLines,
} from '@shared/docker'
import { repoPath } from './git'

const SHORT = 15_000
const LONG = 10 * 60_000

interface Run {
  ok: boolean
  out: string
  err: string
}
const docker = (args: string[], timeout = SHORT, cwd?: string): Promise<Run> =>
  new Promise((resolve) => {
    execFile(
      'docker',
      args,
      { timeout, cwd, windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout, stderr) =>
        resolve({
          ok: !error,
          out: String(stdout ?? ''),
          err: String(stderr || error?.message || '').trim(),
        }),
    )
  })

const fail = (r: Run, fallback: string) => new Error(r.err.split('\n').slice(-3).join('\n') || fallback)

/** Docker c'è e risponde? Altrimenti la sezione si mostra disabilitata con il motivo. */
export async function dockerState(): Promise<DockerState> {
  const empty: DockerState = {
    available: false,
    reason: '',
    version: '',
    containers: [],
    volumes: [],
    networks: [],
  }
  const v = await docker(['version', '--format', '{{.Server.Version}}'])
  if (!v.ok) {
    const missing = /ENOENT|not found|non è riconosciuto/i.test(v.err)
    return {
      ...empty,
      reason: missing
        ? 'Il comando «docker» non è installato o non è nel PATH.'
        : 'Il demone Docker non risponde: avvialo (o avvia il servizio/WSL) e riprova.',
    }
  }
  const [ps, vol, net] = await Promise.all([
    docker(['ps', '-a', '--format', '{{json .}}']),
    docker(['volume', 'ls', '--format', '{{json .}}']),
    docker(['network', 'ls', '--format', '{{json .}}']),
  ])
  return {
    available: true,
    reason: '',
    version: v.out.trim(),
    containers: parseJsonLines(ps.out).map(mapContainer),
    volumes: parseJsonLines(vol.out).map(mapVolume),
    networks: parseJsonLines(net.out).map(mapNetwork),
  }
}

export async function dockerRun(kind: unknown, action: unknown, ref: unknown): Promise<void> {
  if (!isDockerKind(kind) || !isDockerAction(action)) throw new Error('Azione non valida.')
  if (!isDockerRef(ref)) throw new Error('Nome o id non valido.')
  const r = await docker(dockerArgs(kind, action, ref), 60_000)
  if (!r.ok) throw fail(r, 'Docker ha risposto con un errore.')
}

export async function dockerLogs(ref: unknown): Promise<string> {
  if (!isDockerRef(ref)) throw new Error('Nome o id non valido.')
  const r = await docker(['logs', '--tail', '300', '--timestamps', ref], 30_000)
  if (!r.ok) throw fail(r, 'Impossibile leggere i log.')
  // i log del container arrivano su stdout e stderr: `docker logs` li separa come il container
  return [r.out, r.err].filter(Boolean).join('\n')
}

/** Il file compose della repo, se c'è. */
export async function dockerComposeFile(id: string): Promise<string | null> {
  const cwd = await repoPath(id)
  for (const name of COMPOSE_FILES) {
    try {
      await fs.access(path.join(cwd, name))
      return name
    } catch {
      // prova il nome successivo
    }
  }
  return null
}

export async function dockerCompose(id: string, action: unknown): Promise<string> {
  if (!isComposeAction(action)) throw new Error('Azione non valida.')
  if (!(await dockerComposeFile(id))) throw new Error('In questa repo non c’è un file compose.')
  const r = await docker(composeArgs(action), action === 'up' ? LONG : 60_000, await repoPath(id))
  if (!r.ok) throw fail(r, 'Docker Compose ha risposto con un errore.')
  // compose scrive l'avanzamento su stderr
  return [r.out, r.err].filter(Boolean).join('\n')
}
