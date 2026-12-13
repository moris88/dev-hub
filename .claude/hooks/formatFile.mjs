// PostToolUse: formatta e corregge con Biome il file appena modificato
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// Legge l'payload JSON inviato da Claude Code sullo standard input (fd 0)
const input = JSON.parse(readFileSync(0, 'utf8'))

// Estrae il percorso del file modificato dal tool (es. Edit, Write, MultiEdit)
const filePath = input.tool_input?.file_path
if (!filePath) process.exit(0)

// Risolve la root del progetto e calcola il percorso relativo normalizzato con '/'
const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const rel = path.relative(root, filePath).split(path.sep).join('/')

// Ignora file esterni alla directory del progetto per sicurezza e velocità
if (rel.startsWith('..') || path.isAbsolute(rel)) process.exit(0)

/**
 * Esegue un comando tramite `pnpm exec` all'interno della root del progetto.
 * Non lancia eccezioni fatali: eventuali diagnostiche vengono stampate su stderr
 * così Claude può leggerle senza interrompere il flusso.
 */
const run = (args) => {
  try {
    // shell: true è necessario su Windows per risolvere correttamente pnpm.cmd
    execFileSync('pnpm', ['exec', ...args, `"${filePath}"`], {
      cwd: root,
      stdio: 'pipe',
      shell: true,
    })
  } catch (error) {
    // Mostra stdout/stderr (es. errori di lint non risolti) senza bloccare l'hook
    const output = error.stderr?.toString() || error.stdout?.toString() || error.message
    console.error(output.trim())
  }
}

// Estensioni supportate da Biome (JS/TS, JSX/TSX, JSON/JSONC, CSS)
if (/\.(ts|tsx|js|jsx|mjs|cjs|mts|cts|json|jsonc|css)$/.test(rel)) {
  // `check --write` applica formattazione e fix sicuri in un solo passaggio.
  // Se vuoi applicare anche i fix "unsafe" (es. rimozione variabili/import non usati),
  // aggiungi '--unsafe' nell'array qui sotto.
  run(['biome', 'check', '--write', '--unsafe'])
}
