import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { hunkPatch } from '@shared/git-hunks'
import { afterAll, describe, expect, it } from 'vitest'

const gitAvailable = spawnSync('git', ['--version']).status === 0
const dirs: string[] = []

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

/** Stesso comando usato da `discardHunk` nel servizio: ripristina un solo blocco nel worktree. */
function discardOne(cwd: string, file: string, index: number): void {
  const diff = execFileSync('git', ['diff', '--no-color', '--', file], { cwd, encoding: 'utf8' })
  const patch = hunkPatch(diff, index)
  if (patch === null) throw new Error('blocco assente')
  const result = spawnSync('git', ['apply', '--reverse', '--recount'], {
    cwd,
    input: patch,
    encoding: 'utf8',
  })
  if (result.status !== 0) throw new Error(result.stderr)
}

describe.skipIf(!gitAvailable)('ripristino di un blocco con git apply', () => {
  it('ripristina solo il blocco scelto e lascia gli altri', () => {
    const cwd = mkdtempSync(path.join(os.tmpdir(), 'devhub-hunk-'))
    dirs.push(cwd)
    const lines = Array.from({ length: 30 }, (_, i) => `riga ${i + 1}`)
    const git = (args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore' })
    git(['init', '-q'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])
    writeFileSync(path.join(cwd, 'a.txt'), `${lines.join('\n')}\n`)
    git(['add', '.'])
    git(['commit', '-q', '-m', 'init'])

    const edited = [...lines]
    edited[1] = 'RIGA 2 CAMBIATA'
    edited[27] = 'RIGA 28 CAMBIATA'
    writeFileSync(path.join(cwd, 'a.txt'), `${edited.join('\n')}\n`)

    discardOne(cwd, 'a.txt', 0)

    const after = readFileSync(path.join(cwd, 'a.txt'), 'utf8').split(/\r?\n/)
    expect(after[1]).toBe('riga 2')
    expect(after[27]).toBe('RIGA 28 CAMBIATA')
  })
})
