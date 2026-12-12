import { spawn } from 'node:child_process'
import { checkFolder } from './claude-terminal'
import { repoFolder } from './git'

/** Avvia un programma staccato e aspetta di sapere se è partito (un `ENOENT` arriva in modo asincrono). */
function launch(command: string, args: string[], cwd: string, shell = false): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, detached: true, stdio: 'ignore', shell, windowsHide: false })
    child.once('error', reject)
    child.once('spawn', () => {
      child.unref()
      resolve()
    })
  })
}

/** Terminali provati in ordine su Linux: quello predefinito di Debian/Ubuntu/Mint, poi i più comuni. */
const LINUX_TERMINALS = [
  'x-terminal-emulator',
  'gnome-terminal',
  'konsole',
  'xfce4-terminal',
  'mate-terminal',
  'tilix',
  'kitty',
  'alacritty',
  'xterm',
]

/** Apre un terminale nella cartella della repo: Windows Terminal se c'è, altrimenti la console di sistema. */
export async function openTerminal(id: string): Promise<void> {
  const cwd = await repoFolder(id)
  if (process.platform === 'win32') {
    try {
      await launch('wt.exe', ['-d', '.'], cwd)
    } catch {
      await launch('cmd.exe', ['/c', 'start', 'cmd.exe'], cwd)
    }
  } else if (process.platform === 'darwin') {
    await launch('open', ['-a', 'Terminal', '.'], cwd)
  } else {
    for (const term of LINUX_TERMINALS) {
      try {
        await launch(term, [], cwd)
        return
      } catch {
        // non installato: si prova il successivo
      }
    }
    throw new Error('Non trovo un terminale da aprire.')
  }
}

/** Apre la cartella della repo in VS Code (serve il comando `code` nel PATH). */
export async function openVscode(id: string): Promise<void> {
  await vscodeIn(await repoFolder(id))
}

/** Apre in VS Code una cartella scelta nell'IDE (validata come per il terminale). */
export async function openVscodeFolder(dir: unknown): Promise<void> {
  await vscodeIn(await checkFolder(dir))
}

async function vscodeIn(cwd: string): Promise<void> {
  // su Windows `code` è uno script .cmd: serve la shell; argomenti fissi, il percorso resta nel cwd
  await launch('code', ['.'], cwd, process.platform === 'win32').catch(() => {
    throw new Error(
      'Non riesco ad avviare VS Code: serve il comando «code» nel PATH (in VS Code: «Shell Command: Install code command in PATH»).',
    )
  })
}
