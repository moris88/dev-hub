/** Docker dall'app, solo via CLI `docker` (nessun Docker Desktop richiesto): tipi, validazione e lettura dell'output. */

export interface DockerContainer {
  id: string
  name: string
  image: string
  /** running, exited, paused, created… */
  state: string
  /** Testo di `docker ps` (es. «Up 2 hours»). */
  status: string
  ports: string
}
export interface DockerVolume {
  name: string
  driver: string
}
export interface DockerNetwork {
  id: string
  name: string
  driver: string
  scope: string
}
export interface DockerState {
  /** false se il comando `docker` non c'è o il demone non risponde: la sezione resta disabilitata. */
  available: boolean
  /** Motivo, quando non disponibile. */
  reason: string
  version: string
  containers: DockerContainer[]
  volumes: DockerVolume[]
  networks: DockerNetwork[]
}

export type DockerKind = 'container' | 'volume' | 'network'
export type DockerAction = 'start' | 'stop' | 'restart' | 'remove'
export type ComposeAction = 'up' | 'down' | 'ps' | 'logs'

/** Nomi e id Docker: niente spazi né caratteri di shell, e non possono iniziare con «-» (sarebbe un'opzione). */
export const isDockerRef = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(v)

export function isDockerKind(v: unknown): v is DockerKind {
  return v === 'container' || v === 'volume' || v === 'network'
}
export function isDockerAction(v: unknown): v is DockerAction {
  return v === 'start' || v === 'stop' || v === 'restart' || v === 'remove'
}
export function isComposeAction(v: unknown): v is ComposeAction {
  return v === 'up' || v === 'down' || v === 'ps' || v === 'logs'
}

/** Argomenti di `docker` per un'azione su una risorsa; errore se l'azione non esiste per quel tipo. */
export function dockerArgs(kind: DockerKind, action: DockerAction, ref: string): string[] {
  if (!isDockerRef(ref)) throw new Error('Nome o id non valido.')
  if (kind === 'container') {
    if (action === 'remove') return ['rm', '-f', ref]
    return [action, ref]
  }
  if (action !== 'remove')
    throw new Error(`Su ${kind === 'volume' ? 'un volume' : 'una rete'} si può solo eliminare.`)
  return [kind, 'rm', ref]
}

export function composeArgs(action: ComposeAction): string[] {
  switch (action) {
    case 'up':
      return ['compose', 'up', '-d', '--build']
    case 'down':
      return ['compose', 'down']
    case 'ps':
      return ['compose', 'ps', '-a']
    case 'logs':
      return ['compose', 'logs', '--no-color', '--tail', '200']
  }
}

/** File che Docker Compose riconosce nella cartella di progetto. */
export const COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml']

/** `--format '{{json .}}'` stampa un oggetto JSON per riga: righe vuote o rotte vengono ignorate. */
export function parseJsonLines(out: string): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = []
  for (const line of out.split(/\r?\n/)) {
    const t = line.trim()
    if (!t.startsWith('{')) continue
    try {
      const o: unknown = JSON.parse(t)
      if (o && typeof o === 'object') rows.push(o as Record<string, unknown>)
    } catch {
      // riga non JSON: si salta
    }
  }
  return rows
}
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export const mapContainer = (o: Record<string, unknown>): DockerContainer => ({
  id: str(o.ID).slice(0, 12),
  name: str(o.Names).split(',')[0] ?? '',
  image: str(o.Image),
  state: str(o.State) || 'unknown',
  status: str(o.Status),
  ports: str(o.Ports),
})
export const mapVolume = (o: Record<string, unknown>): DockerVolume => ({
  name: str(o.Name),
  driver: str(o.Driver),
})
export const mapNetwork = (o: Record<string, unknown>): DockerNetwork => ({
  id: str(o.ID).slice(0, 12),
  name: str(o.Name),
  driver: str(o.Driver),
  scope: str(o.Scope),
})
/** Reti create da Docker stesso: non si possono eliminare. */
export const isBuiltinNetwork = (name: string) => name === 'bridge' || name === 'host' || name === 'none'
