import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  globalInstallSpecs,
  isNewerVersion,
  isNodeManager,
  isNodeUpdatable,
  isNodeVersion,
  isSemver,
  latestVersion,
  managerArgs,
  mergePath,
  NODE_MANAGER_LABEL,
  NODE_UPDATABLE,
  type NodeManagerId,
  type NodeManagerState,
  type NodeToolStatus,
  type NodeUpdatable,
  type NodeVersionAction,
  type NodeVersionsState,
  parseAvailable,
  parseGlobalVersions,
  parseInstalled,
  parseNodeVersion,
} from '@shared/node-versions'
import { applyNodeBinToPath } from './node-path'

const WINDOWS = process.platform === 'win32'
const SHORT = 15_000
const LONG = 10 * 60_000

interface Run {
  ok: boolean
  out: string
  err: string
}

const run = (
  file: string,
  args: string[],
  timeout: number,
  opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): Promise<Run> =>
  new Promise((resolve) => {
    execFile(
      file,
      args,
      { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024, ...opts },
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
      c.id === 'nvm-windows' ? ['list'] : c.id === 'nvm' ? ['ls', '--no-alias', '--no-colors'] : ['list'],
      SHORT,
    )
    let installed = list.ok ? parseInstalled(list.out) : []
    if (c.id === 'nvm' && list.ok) {
      // `nvm ls` senza `--no-alias` risolve gli alias lts/* con richieste di rete: impiega anche 20 secondi
      // e supera il tempo massimo, quindi l'elenco risultava vuoto. In uso è la versione `default`.
      const def = parseNodeVersion((await call(c.id, ['version', 'default'], SHORT)).out)
      installed = installed.map((e) => ({ ...e, current: e.version === def }))
    }
    managers.push({
      id: c.id,
      label: NODE_MANAGER_LABEL[c.id],
      managerVersion,
      installed,
    })
  }
  const node = await run('node', ['--version'], SHORT)
  return { managers, active: node.ok ? parseNodeVersion(node.out) : null, windows: WINDOWS }
}

/**
 * Esegue `npm install -g` dentro una versione di Node già installata, senza cambiare la versione in uso.
 * nvm e fnm hanno un «exec» per versione; nvm-windows no: si usa il npm della cartella della versione,
 * con quella cartella in testa al PATH del comando.
 */
function npmWith(id: NodeManagerId, version: string, args: string[], timeout: number): Promise<Run> {
  if (id === 'nvm') {
    // npm della versione direttamente, con la sua cartella bin in testa al PATH: `nvm exec` carica nvm.sh
    // ogni volta (decine di secondi sotto carico) ed è più lento di qualunque limite ragionevole.
    const nvmDir = process.env.NVM_DIR || path.join(os.homedir(), '.nvm')
    const bin = path.join(nvmDir, 'versions', 'node', `v${version}`, 'bin')
    if (existsSync(path.join(bin, 'npm'))) {
      return run(path.join(bin, 'npm'), args, timeout, {
        env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}` },
      })
    }
    return run('bash', ['-c', `${NVM_SH} exec --silent ${version} npm ${args.join(' ')}`], timeout)
  }
  if (id === 'fnm') return run('fnm', ['exec', `--using=${version}`, 'npm', ...args], timeout)
  const home = process.env.NVM_HOME
  const dir = home ? path.join(home, `v${version}`) : ''
  if (!dir || !existsSync(path.join(dir, 'npm.cmd')))
    throw new Error(
      `Non trovo Node ${version} in nvm-windows (cartella NVM_HOME). Se l'hai appena installato, riavvia Dev Hub.`,
    )
  return run('cmd.exe', ['/d', '/s', '/c', `npm.cmd ${args.join(' ')}`], timeout, {
    cwd: dir,
    env: { ...process.env, PATH: `${dir};${process.env.PATH ?? ''}` },
  })
}

const VIEW = 60_000

/** Versioni di npm, pnpm e yarn dentro la versione di Node scelta, con l'ultima della stessa major. */
export async function nodeVersionsToolStatus(id: unknown, version: unknown): Promise<NodeToolStatus[]> {
  if (!isNodeManager(id)) throw new Error('Gestore non valido.')
  if (!isNodeVersion(version)) throw new Error('Versione non valida: usa il formato 20.11.0.')
  const npmOut = (await npmWith(id, version, ['--version'], VIEW)).out.trim()
  const globals = parseGlobalVersions(
    (await npmWith(id, version, ['ls', '-g', '--depth=0', '--json'], VIEW)).out,
  )
  const installedOf: Record<NodeUpdatable, string | null> = {
    npm: isSemver(npmOut) ? npmOut : null,
    pnpm: globals.pnpm ?? null,
    yarn: globals.yarn ?? null,
  }
  return Promise.all(
    NODE_UPDATABLE.map(async (name): Promise<NodeToolStatus> => {
      const installed = installedOf[name]
      if (!installed) return { name, installed: null, latest: null, update: null }
      const major = installed.split('.')[0] ?? ''
      // senza rete il registro non risponde: lo strumento resta mostrato, senza proposta
      const view = await npmWith(id, version, ['view', `${name}@${major}`, 'version', '--json'], VIEW)
      const latest = view.ok ? latestVersion(view.out) : null
      const update = latest && isNewerVersion(latest, installed) ? latest : null
      return { name, installed, latest, update }
    }),
  )
}

/** Aggiorna npm, pnpm o yarn alla versione proposta, dentro la versione di Node scelta. */
export async function nodeVersionsUpdateTool(
  id: unknown,
  version: unknown,
  name: unknown,
  to: unknown,
): Promise<string> {
  if (!isNodeManager(id)) throw new Error('Gestore non valido.')
  if (!isNodeVersion(version)) throw new Error('Versione non valida: usa il formato 20.11.0.')
  if (!isNodeUpdatable(name)) throw new Error('Strumento non valido.')
  if (!isSemver(to)) throw new Error('Versione da installare non valida.')
  const r = await npmWith(id, version, ['install', '-g', `${name}@${to}`], LONG)
  if (!r.ok) {
    const text = (r.err || r.out).trim().split('\n').slice(-4).join('\n')
    throw new Error(text || 'Aggiornamento non riuscito.')
  }
  return r.out.trim().split('\n').slice(-1)[0] ?? ''
}

/** Installa pnpm e/o yarn con npm nella versione di Node scelta (Windows e macOS/Linux). */
export async function nodeVersionsInstallTools(
  id: unknown,
  version: unknown,
  tools: unknown,
): Promise<string> {
  if (!isNodeManager(id)) throw new Error('Gestore non valido.')
  if (!isNodeVersion(version)) throw new Error('Versione non valida: usa il formato 20.11.0.')
  const specs = Array.isArray(tools) ? globalInstallSpecs(tools) : []
  if (specs.length === 0) throw new Error('Scegli almeno pnpm o yarn.')
  const r = await npmWith(id, version, ['install', '-g', ...specs], LONG)
  if (!r.ok) {
    const text = (r.err || r.out).trim().split('\n').slice(-4).join('\n')
    throw new Error(text || 'Installazione non riuscita.')
  }
  return r.out.trim().split('\n').slice(-1)[0] ?? ''
}

/** PATH di un ambito (Machine o User) così come è scritto nel registro di Windows. */
async function registryPath(scope: 'Machine' | 'User'): Promise<string> {
  const r = await run(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Console]::Out.Write([Environment]::GetEnvironmentVariable('Path', '${scope}'))`,
    ],
    SHORT,
  )
  if (!r.ok) throw new Error('Impossibile leggere il PATH dal registro di Windows.')
  return r.out.trim()
}

/**
 * Ricarica il PATH dal registro (sistema + utente) senza riavviare nulla: Dev Hub e i processi che avvia
 * da ora usano il PATH aggiornato, così pnpm e Node installati dopo l'avvio si trovano.
 */
export async function nodeVersionsRefreshPath(): Promise<NodeVersionsState> {
  if (!WINDOWS) throw new Error('L’aggiornamento del PATH dal registro è solo per Windows.')
  const machine = await registryPath('Machine')
  const user = await registryPath('User')
  process.env.PATH = mergePath(process.env.PATH ?? '', machine, user, process.env)
  applyNodeBinToPath() // il registro non contiene la cartella di nvm: la si riaggiunge
  return nodeVersionsState()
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
