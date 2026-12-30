import { execFile } from 'node:child_process'
import { mergePath } from '@shared/node-versions'
import { applyNodeBinToPath } from './node-path'

const WINDOWS = process.platform === 'win32'
const SHORT = 15_000

/** PATH di un ambito (Machine o User) così come è scritto nel registro di Windows. */
function registryPath(scope: 'Machine' | 'User'): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `[Console]::OutputEncoding = [Text.Encoding]::UTF8; [Console]::Out.Write([Environment]::GetEnvironmentVariable('Path', '${scope}'))`,
      ],
      { timeout: SHORT, windowsHide: true, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (error) reject(new Error('Impossibile leggere il PATH dal registro di Windows.'))
        else resolve(String(stdout ?? '').trim())
      },
    )
  })
}

/**
 * Ricarica il PATH dal registro (sistema + utente) in `process.env`. Dev Hub avviato prima di un'installazione
 * non vede i programmi installati dopo: così `claude`, pnpm e Node installati di recente si trovano.
 * La cartella di nvm resta in testa, come all'avvio. Su macOS e Linux non fa nulla.
 */
export async function refreshWindowsPath(): Promise<void> {
  if (!WINDOWS) return
  const machine = await registryPath('Machine')
  const user = await registryPath('User')
  process.env.PATH = mergePath(process.env.PATH ?? '', machine, user, process.env)
  applyNodeBinToPath()
}
