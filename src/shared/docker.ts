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
  images: DockerImage[]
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

export interface DockerImage {
  id: string
  repository: string
  tag: string
  size: string
  created: string
}

export const mapImage = (o: Record<string, unknown>): DockerImage => ({
  id: String(o.ID ?? ''),
  repository: String(o.Repository ?? ''),
  tag: String(o.Tag ?? ''),
  size: String(o.Size ?? ''),
  created: String(o.CreatedSince ?? ''),
})

/** Nome di un'immagine (`nome`, `utente/nome`, `registro:porta/nome`, con `:tag` facoltativo): niente spazi, non inizia con «-». */
export const isImageRef = (v: unknown): v is string =>
  typeof v === 'string' &&
  v.length <= 255 &&
  /^[a-z0-9][a-z0-9._-]*(:[0-9]{1,5})?(\/[a-z0-9][a-z0-9._-]*)*(:[A-Za-z0-9_][A-Za-z0-9._-]{0,127})?$/.test(v)

/** Porta pubblicata `host:container` (es. 8080:80). */
export const isPortMapping = (v: unknown): v is string => {
  if (typeof v !== 'string') return false
  const m = /^(\d{1,5}):(\d{1,5})$/.exec(v)
  return Boolean(m) && [m?.[1], m?.[2]].every((n) => Number(n) >= 1 && Number(n) <= 65535)
}

export interface RunImageInput {
  image: string
  name: string
  ports: string[]
}

/** Valida l'avvio di un container da un'immagine e restituisce gli argomenti di `docker run -d`. */
export function runImageArgs(raw: unknown): string[] {
  const o = (raw ?? {}) as Record<string, unknown>
  if (!isImageRef(o.image)) throw new Error('Nome dell’immagine non valido.')
  const name = typeof o.name === 'string' ? o.name.trim() : ''
  if (name && !isDockerRef(name)) throw new Error('Nome del container non valido.')
  const ports = Array.isArray(o.ports) ? o.ports : []
  if (ports.length > 10 || !ports.every(isPortMapping))
    throw new Error('Porte non valide: usa host:container, es. 8080:80.')
  return ['run', '-d', ...(name ? ['--name', name] : []), ...ports.flatMap((p) => ['-p', p]), o.image]
}

/** Shell nel container (sh c'è in quasi tutte le immagini; da lì si può lanciare bash). */
export const execShellArgs = (ref: string): string[] => {
  if (!isDockerRef(ref)) throw new Error('Nome o id non valido.')
  return ['exec', '-it', ref, 'sh']
}

/** Pagina Docker Hub di un'immagine: ufficiali in `_/nome`, le altre in `r/utente/nome`; null per altri registri. */
export function dockerHubUrl(repository: string): string | null {
  if (!repository || repository === '<none>') return null
  const parts = repository.split('/')
  if (parts.length > 2 || (parts.length === 2 && /[.:]/.test(parts[0] ?? ''))) return null
  return parts.length === 1
    ? `https://hub.docker.com/_/${parts[0]}`
    : `https://hub.docker.com/r/${parts[0]}/${parts[1]}`
}

export const DOCKER_HUB_URL = 'https://hub.docker.com/'
