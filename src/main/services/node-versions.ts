import { execFile } from 'node:child_process'
import {
  isNodeManager,
  isNodeVersion,
  managerArgs,
  NODE_MANAGER_LABEL,
  type NodeManagerId,
  type NodeManagerState,
  type NodeVersionAction,
  type NodeVersionsState,
  parseAvailable,
  parseInstalled,
  parseNodeVersion,
} from '@shared/node-versions'

const WINDOWS = process.platform === 'win32'
const SHORT = 15_000
const LONG = 10 * 60_000

interface Run {
  ok: boolean
  out: string
  err: string
}

const run = (file: string, args: string[], timeout: number): Promise<Run> =>
  new Promise((resolve) => {
    execFile(
      file,
      args,
      { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout, stderr) =>
        resolve({ ok: !error, out: String(stdout ?? ''), err: String(stderr || error?.message || '') }),
    )
  })

/** nvm per macOS/Linux è una funzione di shell, non un programma: si carica `nvm.sh` e si lancia lì. */
// biome-ignore lint/suspicious/noTemplateCurlyInString: sintassi di shell, non un template JS
const NVM_SH = '. "${NVM_DIR:-$HOME/.nvm}/nvm.sh" >/dev/null 2>&1 && nvm'

function call(id: NodeManagerId, args: string[], timeout: number): Promise<Run> {
  if (id === 'nvm') {
    // la shell eredita il PATH di Dev Hub, quindi nvm considera «attivo» il Node con cui gira l'app e ne
    // rifiuterebbe la rimozione: prima si esce da quella versione (vale solo per questa shell)
    const prefix = args[0] === 'uninstall' ? `${NVM_SH} deactivate >/dev/null 2>&1; nvm` : NVM_SH
    return run('bash', ['-c', `${prefix} ${args.join(' ')}`], timeout)
  }
  return run(id === 'fnm' ? 'fnm' : 'nvm', args, timeout)
}

/** Quali gestori sono installati (dal comando di versione) e cosa hanno già scaricato. */
export async function nodeVersionsState(): Promise<NodeVersionsState> {
  const candidates: { id: NodeManagerId; version: string[] }[] = [
    ...(WINDOWS
      ? [{ id: 'nvm-windows' as const, version: ['version'] }]
      : [{ id: 'nvm' as const, version: ['--version'] }]),
    { id: 'fnm', version: ['--version'] },
  ]
  const managers: NodeManagerState[] = []
  for (const c of candidates) {
    const v = await call(c.id, c.version, SHORT)
    const managerVersion = parseNodeVersion(v.out)
    if (!v.ok || !managerVersion) continue
    const list = await call(
      c.id,
      c.id === 'nvm-windows' ? ['list'] : c.id === 'nvm' ? ['ls', '--no-colors'] : ['list'],
      SHORT,
    )
    managers.push({
      id: c.id,
      label: NODE_MANAGER_LABEL[c.id],
      managerVersion,
      installed: list.ok ? parseInstalled(list.out) : [],
    })
  }
  const node = await run('node', ['--version'], SHORT)
  return { managers, active: node.ok ? parseNodeVersion(node.out) : null }
}

export async function nodeVersionsAvailable(id: unknown): Promise<string[]> {
  if (!isNodeManager(id)) throw new Error('Gestore non valido.')
  const r = await call(
    id,
    id === 'nvm-windows'
      ? ['list', 'available']
      : id === 'nvm'
        ? ['ls-remote', '--no-colors']
        : ['ls-remote'],
    60_000,
  )
  if (!r.ok) throw new Error(r.err.trim() || 'Impossibile leggere le versioni disponibili (sei online?).')
  return parseAvailable(r.out)
}

/** Installa, rimuove o imposta una versione; l'errore del gestore arriva com'è, ripulito. */
export async function nodeVersionsRun(
  id: unknown,
  action: NodeVersionAction,
  version: unknown,
): Promise<string> {
  if (!isNodeManager(id)) throw new Error('Gestore non valido.')
  if (action !== 'install' && action !== 'uninstall' && action !== 'use')
    throw new Error('Azione non valida.')
  if (!isNodeVersion(version)) throw new Error('Versione non valida: usa il formato 20.11.0.')
  const r = await call(id, managerArgs(id, action, version), LONG)
  if (!r.ok) {
    const text = (r.err || r.out).trim().split('\n').slice(-4).join('\n')
    throw new Error(
      id === 'nvm-windows' && action === 'use' && /admin|permission|EPERM/i.test(text)
        ? 'nvm per Windows ha bisogno dei permessi di amministratore per cambiare versione: avvia Dev Hub come amministratore.'
        : text || 'Operazione non riuscita.',
    )
  }
  return r.out.trim().split('\n').slice(-1)[0] ?? ''
}
