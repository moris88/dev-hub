import { execFile } from 'node:child_process'
import { type PortsSnapshot, parseNetstat, parseSs, parseTasklist, toEntries } from '@shared/ports'

const TIMEOUT_MS = 15_000
const KILL_WAIT_MS = 2_000

/** Esegue un comando senza shell; ritorna l'output anche se esce con errore (es. `ss` con permessi limitati). */
function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout) => {
        if (error && !stdout) reject(error)
        else resolve(String(stdout ?? ''))
      },
    )
  })
}

/** Porte in ascolto su localhost con il programma che le usa. */
export async function listPorts(): Promise<PortsSnapshot> {
  if (process.platform === 'win32') {
    const [net, tasks] = await Promise.all([
      run('netstat', ['-ano', '-p', 'TCP']),
      run('tasklist', ['/FO', 'CSV', '/NH']),
    ])
    return {
      entries: toEntries(parseNetstat(net), parseTasklist(tasks), process.pid, 'win32'),
      note: '',
    }
  }
  if (process.platform === 'linux') {
    const out = await run('ss', ['-H', '-ltnp']).catch(() => {
      throw new Error('Per elencare le porte serve il comando «ss» (pacchetto iproute2).')
    })
    const parsed = parseSs(out)
    return {
      entries: toEntries(parsed.rows, parsed.names, process.pid, 'linux'),
      note: parsed.hidden ? `${parsed.hidden} porte di altri utenti non mostrano il programma.` : '',
    }
  }
  throw new Error('Il controllo delle porte è disponibile solo su Windows e Linux.')
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Termina il processo che è in ascolto sul pid indicato, dopo aver riverificato che lo sia ancora. */
export async function killPort(input: unknown): Promise<void> {
  if (typeof input !== 'number' || !Number.isInteger(input)) throw new Error('Processo non valido.')
  const { entries } = await listPorts()
  const target = entries.find((e) => e.pid === input)
  if (!target) throw new Error('Il processo non è più in ascolto su localhost.')
  if (target.locked) throw new Error('Questo processo di sistema non si termina da qui.')
  if (process.platform === 'win32') {
    await new Promise<void>((resolve, reject) => {
      execFile('taskkill', ['/PID', String(input), '/T', '/F'], { windowsHide: true }, (error) => {
        if (error) reject(new Error('Impossibile terminare il processo.'))
        else resolve()
      })
    })
    return
  }
  try {
    process.kill(input, 'SIGTERM')
  } catch {
    throw new Error('Impossibile terminare il processo (permesso negato o già chiuso).')
  }
  for (let waited = 0; waited < KILL_WAIT_MS; waited += 100) {
    await sleep(100)
    if (!alive(input)) return
  }
  try {
    process.kill(input, 'SIGKILL')
  } catch {
    // Già terminato nel frattempo.
  }
}
