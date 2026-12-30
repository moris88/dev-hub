import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { type ClaudeCodeState, NO_FOLDER_MESSAGE } from '@shared/claude-code'
import { refreshWindowsPath } from './windows-path'

/** Su Windows la console cerca i programmi prima nella cartella corrente: questi file si spaccerebbero per `claude`. */
const SHADOWS = ['claude.exe', 'claude.cmd', 'claude.bat', 'claude.com']

/**
 * Controlla che `claude` sia installato (lanciato dalla cartella utente, mai da quella scelta).
 * Prima rilegge il PATH dal registro: Claude Code installato dopo l'avvio di Dev Hub deve comunque trovarsi.
 */
export async function claudeCodeState(): Promise<ClaudeCodeState> {
  await refreshWindowsPath().catch(() => undefined)
  return new Promise((resolve) => {
    // Su Windows serve la shell per `claude.cmd`: comando fisso in un'unica stringa, senza argomenti a parte (DEP0190).
    const windows = process.platform === 'win32'
    execFile(
      windows ? 'claude --version' : 'claude',
      windows ? [] : ['--version'],
      { cwd: os.homedir(), shell: windows, windowsHide: true, timeout: 20_000 },
      (error, stdout) =>
        resolve(
          error
            ? { installed: false, version: '', home: os.homedir() }
            : {
                installed: true,
                version: /\d+\.\d+\.\d+/.exec(String(stdout))?.[0] ?? '',
                home: os.homedir(),
              },
        ),
    )
  })
}

/** La cartella deve essere indicata, assoluta ed esistente: altrimenti non si avvia niente. */
export async function checkFolder(input: unknown): Promise<string> {
  const dir = typeof input === 'string' ? input.trim() : ''
  if (!dir) throw new Error(NO_FOLDER_MESSAGE)
  if (!path.isAbsolute(dir)) throw new Error('Indica il percorso completo della cartella.')
  const stat = await fs.stat(dir).catch(() => null)
  if (!stat?.isDirectory()) throw new Error(`La cartella non esiste: ${dir}`)
  return path.resolve(dir)
}

/**
 * Controlli prima di avviare Claude Code: cartella valida, comando installato e, su Windows, nessun
 * file nella cartella che verrebbe eseguito al suo posto. Restituisce la cartella.
 */
export async function prepareClaudeFolder(input: unknown): Promise<string> {
  const cwd = await checkFolder(input)
  if (!(await claudeCodeState()).installed)
    throw new Error('Claude Code non risulta installato: il comando «claude» non risponde.')
  if (process.platform === 'win32') {
    const shadow = (await fs.readdir(cwd)).find((f) => SHADOWS.includes(f.toLowerCase()))
    if (shadow)
      throw new Error(`Nella cartella c’è un file «${shadow}» che verrebbe eseguito al posto di Claude Code.`)
  }
  return cwd
}
