/** Porte TCP in ascolto su localhost e il processo che le usa. Parser puri, senza moduli Node. */

export interface ListeningPort {
  address: string
  port: number
  pid: number
  /** Nome del programma (es. «node.exe»), «sconosciuto» se non si legge. */
  name: string
  /** Processo di sistema o l'app stessa: non si termina da qui. */
  locked: boolean
}

export interface PortsSnapshot {
  entries: ListeningPort[]
  /** Avviso sopra l'elenco (es. processi di altri utenti non visibili). Vuoto = nessuno. */
  note: string
}

export interface ListenRow {
  address: string
  port: number
  pid: number
}

const LOCAL_HOSTS = new Set(['127.0.0.1', '::1', '0.0.0.0', '::', 'localhost'])

/** Raggiungibile da localhost: loopback e «tutte le interfacce» (un dev server su 0.0.0.0 risponde anche lì). */
export function isLocalhostAddress(address: string): boolean {
  const host = address.replace(/%.*$/, '')
  return LOCAL_HOSTS.has(host) || host.startsWith('127.')
}

/** «127.0.0.1:3000», «[::1]:3000», «*:3000» → indirizzo e porta; null se non sono validi. */
export function splitAddress(text: string): { address: string; port: number } | null {
  const i = text.lastIndexOf(':')
  if (i <= 0) return null
  const raw = text.slice(0, i).replace(/^\[|\]$/g, '')
  const port = Number(text.slice(i + 1))
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null
  return { address: raw === '*' ? '0.0.0.0' : raw, port }
}

/** Indirizzi remoti di un socket in ascolto: `netstat` non ne mostra uno vero. */
const NO_PEER = new Set(['0.0.0.0:0', '[::]:0'])

/**
 * Output di `netstat -ano -p TCP`. Le righe in ascolto hanno l'indirizzo remoto vuoto:
 * così il parser non dipende dalla lingua di Windows («LISTENING» o «ASCOLTO»).
 */
export function parseNetstat(out: string): ListenRow[] {
  const rows: ListenRow[] = []
  for (const line of out.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/)
    if (parts.length < 5 || parts[0] !== 'TCP' || !NO_PEER.has(parts[2] ?? '')) continue
    const local = splitAddress(parts[1] ?? '')
    const pid = Number(parts[parts.length - 1])
    if (!local || !Number.isInteger(pid)) continue
    rows.push({ ...local, pid })
  }
  return rows
}

/** Output di `tasklist /FO CSV /NH`: «nome.exe»,«1234»,… → mappa pid → nome. */
export function parseTasklist(out: string): Map<number, string> {
  const names = new Map<number, string>()
  for (const line of out.split(/\r?\n/)) {
    const m = /^"([^"]*)","(\d+)"/.exec(line)
    if (m) names.set(Number(m[2]), m[1] ?? '')
  }
  return names
}

export interface SsResult {
  rows: ListenRow[]
  names: Map<number, string>
  /** Socket senza processo leggibile (di altri utenti): non si possono terminare. */
  hidden: number
}

/** Output di `ss -H -ltnp`: «LISTEN 0 511 127.0.0.1:3000 0.0.0.0:* users:(("node",pid=1234,fd=21))». */
export function parseSs(out: string): SsResult {
  const rows: ListenRow[] = []
  const names = new Map<number, string>()
  let hidden = 0
  for (const line of out.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/)
    if (parts[0] !== 'LISTEN') continue
    const local = splitAddress(parts[3] ?? '')
    if (!local) continue
    const who = /\(\("([^"]+)",pid=(\d+)/.exec(line)
    if (!who) {
      hidden += 1
      continue
    }
    const pid = Number(who[2])
    names.set(pid, who[1] ?? 'sconosciuto')
    rows.push({ ...local, pid })
  }
  return { rows, names, hidden }
}

/** Processi da non terminare: pid non validi, l'app stessa, il sistema (Windows 0 e 4; Linux init = 1). */
export function isProtectedPid(pid: number, ownPid: number, platform: NodeJS.Platform): boolean {
  if (!Number.isInteger(pid) || pid <= 0 || pid === ownPid) return true
  return platform === 'win32' ? pid <= 4 : pid === 1
}

/** Solo le porte raggiungibili da localhost, senza doppioni, ordinate per porta. */
export function toEntries(
  rows: ListenRow[],
  names: Map<number, string>,
  ownPid: number,
  platform: NodeJS.Platform,
): ListeningPort[] {
  const seen = new Set<string>()
  const out: ListeningPort[] = []
  for (const r of rows) {
    if (!isLocalhostAddress(r.address)) continue
    const key = `${r.address}:${r.port}:${r.pid}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({
      address: r.address,
      port: r.port,
      pid: r.pid,
      name: names.get(r.pid) ?? 'sconosciuto',
      locked: isProtectedPid(r.pid, ownPid, platform),
    })
  }
  return out.sort((a, b) => a.port - b.port || a.pid - b.pid)
}
