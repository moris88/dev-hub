// PreToolUse: blocca la modifica di file generati, lockfile e file con segreti
import { readFileSync } from 'node:fs'
import path from 'node:path'

const input = JSON.parse(readFileSync(0, 'utf8'))
const filePath = input.tool_input?.file_path
if (!filePath) process.exit(0)

const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd()
const rel = path.relative(root, filePath).split(path.sep).join('/')
if (rel.startsWith('..') || path.isAbsolute(rel)) process.exit(0)
const name = path.basename(rel)

const checks = [
  [!rel.includes('/') && rel.endsWith('.html'), 'gli HTML in root sono generati da scripts/generate-html.js'],
  [/^(app|dist|coverage)\//.test(rel), 'cartella generata'],
  [/^\.env(\..+)?$/.test(name) && name !== '.env.example', 'file con segreti'],
  [name === '.npmrc' || /\.(pem|key)$/.test(name), 'file con segreti'],
  [name === 'pnpm-lock.yaml' || name === 'package-lock.json', 'lockfile: usare pnpm add/remove'],
]
const blocked = checks.find(([match]) => match)
if (blocked) {
  console.error(`Modifica bloccata su ${rel}: ${blocked[1]}.`)
  process.exit(2)
}
