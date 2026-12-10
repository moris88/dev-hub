import { spawn } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { safeIdePath } from '@shared/ide'
import {
  type CheckResult,
  MAX_PROBLEMS,
  type Problem,
  type ProblemSource,
  parseBiomeGithub,
  parseEslintJson,
  parsePrettierList,
  parseTsc,
} from '@shared/ide-problems'
import { checkFolder } from './claude-terminal'
import { killTree } from './git-run'

const TIMEOUT_MS = 120_000
const MAX_OUTPUT = 8 * 1024 * 1024
let busy = false

/** Esegue lo script JS di uno strumento con il Node di Electron: niente shell, argomenti fissi. */
function runNode(cwd: string, script: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', NO_COLOR: '1', FORCE_COLOR: '0' },
      windowsHide: true,
    })
    let out = ''
    const add = (b: Buffer) => {
      if (out.length < MAX_OUTPUT) out += b.toString('utf8')
    }
    child.stdout.on('data', add)
    child.stderr.on('data', add)
    const timer = setTimeout(() => {
      killTree(child)
      reject(new Error('tempo scaduto'))
    }, TIMEOUT_MS)
    child.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    // Gli strumenti escono ≠0 quando trovano problemi: conta l'output.
    child.on('close', () => {
      clearTimeout(timer)
      resolve(out)
    })
  })
}

const bin = (root: string, rel: string) => {
  const p = path.join(root, 'node_modules', rel)
  return existsSync(p) ? p : null
}

/**
 * Controlla il progetto con gli strumenti installati nella cartella: TypeScript su tutto il
 * progetto, Biome / ESLint / Prettier solo sul file indicato.
 */
export async function ideCheck(rootInput: unknown, relInput: unknown): Promise<CheckResult> {
  const root = await fs.realpath(await checkFolder(rootInput))
  const rel = safeIdePath(relInput)
  if (!rel) throw new Error('File non valido.')
  if (busy) throw new Error('Un controllo è già in corso.')
  busy = true
  const problems: Problem[] = []
  const ran: ProblemSource[] = []
  const notes: string[] = []
  const attempt = async (source: ProblemSource, fn: () => Promise<Problem[]>) => {
    try {
      problems.push(...(await fn()))
      ran.push(source)
    } catch (e) {
      notes.push(`${source}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  try {
    const tsc = bin(root, 'typescript/bin/tsc')
    if (tsc && existsSync(path.join(root, 'tsconfig.json')))
      await attempt('TypeScript', async () =>
        parseTsc(await runNode(root, tsc, ['--noEmit', '--pretty', 'false', '-p', '.']), root),
      )
    const biome = bin(root, '@biomejs/biome/bin/biome')
    if (biome)
      await attempt('Biome', async () =>
        parseBiomeGithub(await runNode(root, biome, ['check', '--reporter=github', '--', rel]), root),
      )
    const eslint = bin(root, 'eslint/bin/eslint.js')
    if (eslint)
      await attempt('ESLint', async () =>
        parseEslintJson(await runNode(root, eslint, ['-f', 'json', '--', rel]), root),
      )
    const prettier = bin(root, 'prettier/bin/prettier.cjs')
    if (prettier && !biome)
      await attempt('Prettier', async () =>
        parsePrettierList(
          await runNode(root, prettier, ['--list-different', '--ignore-unknown', '--', rel]),
          root,
        ),
      )
    if (!tsc && !biome && !eslint && !prettier)
      notes.push('Nessuno strumento trovato in node_modules (TypeScript, Biome, ESLint, Prettier).')
    return { problems: problems.slice(0, MAX_PROBLEMS), ran, notes }
  } finally {
    busy = false
  }
}
