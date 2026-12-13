import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { looksLikePatch, parseApplyNumstat } from '@shared/git-patch'
import { afterAll, describe, expect, it } from 'vitest'

const gitAvailable = spawnSync('git', ['--version']).status === 0
const dirs: string[] = []

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true })
})

describe('riconoscimento della patch', () => {
  it('accetta un diff git e un diff unificato', () => {
    expect(looksLikePatch('diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b\n')).toBe(true)
    expect(looksLikePatch('--- a/x\n+++ b/x\n@@ -1 +1 @@\n')).toBe(true)
  })

  it('rifiuta un testo qualunque', () => {
    expect(looksLikePatch('ciao, questo non è un diff\n')).toBe(false)
    expect(looksLikePatch('')).toBe(false)
  })
})

describe('numstat di git apply', () => {
  it('legge aggiunte, tolte e percorso, binari compresi', () => {
    const files = parseApplyNumstat('3\t1\tsrc/a.ts\n-\t-\tlogo.png\n0\t2\tcartella con spazi/b.md\n')
    expect(files).toEqual([
      { path: 'src/a.ts', added: 3, deleted: 1 },
      { path: 'logo.png', added: null, deleted: null },
      { path: 'cartella con spazi/b.md', added: 0, deleted: 2 },
    ])
  })

  it('ignora le righe incomplete', () => {
    expect(parseApplyNumstat('\nsenza tab\n')).toEqual([])
  })
})

describe.skipIf(!gitAvailable)('applicazione di una patch con git', () => {
  it('controlla, applica e lascia le modifiche nel worktree (anche in stage con --index)', () => {
    const cwd = mkdtempSync(path.join(os.tmpdir(), 'devhub-patch-'))
    dirs.push(cwd)
    const git = (args: string[], input?: string) =>
      execFileSync('git', args, {
        cwd,
        stdio: ['pipe', 'pipe', 'ignore'],
        input,
        encoding: 'utf8',
      })
    const lines = Array.from({ length: 12 }, (_, i) => `riga ${i + 1}`)
    git(['init', '-q'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])
    writeFileSync(path.join(cwd, 'a.txt'), `${lines.join('\n')}\n`)
    git(['add', '.'])
    git(['commit', '-q', '-m', 'init'])

    // Patch creata da una modifica vera, poi annullata: la applichiamo da file.
    const edited = [...lines]
    edited[2] = 'RIGA 3 CAMBIATA'
    writeFileSync(path.join(cwd, 'a.txt'), `${edited.join('\n')}\n`)
    const patch = git(['diff', '--no-color'])
    git(['checkout', '--', 'a.txt'])
    expect(readFileSync(path.join(cwd, 'a.txt'), 'utf8')).not.toContain('CAMBIATA')

    const numstat = git(['apply', '--numstat'], patch)
    expect(parseApplyNumstat(numstat)).toEqual([{ path: 'a.txt', added: 1, deleted: 1 }])
    expect(spawnSync('git', ['apply', '--check'], { cwd, input: patch }).status).toBe(0)

    git(['apply'], patch)
    expect(readFileSync(path.join(cwd, 'a.txt'), 'utf8')).toContain('RIGA 3 CAMBIATA')
    expect(git(['diff', '--cached', '--name-only']).trim()).toBe('')
  })

  it('una patch che non si applica viene rifiutata dal controllo', () => {
    const cwd = mkdtempSync(path.join(os.tmpdir(), 'devhub-patch-'))
    dirs.push(cwd)
    const git = (args: string[]) => execFileSync('git', args, { cwd, stdio: 'ignore' })
    git(['init', '-q'])
    git(['config', 'user.email', 'test@example.com'])
    git(['config', 'user.name', 'Test'])
    writeFileSync(path.join(cwd, 'a.txt'), 'uno\n')
    git(['add', '.'])
    git(['commit', '-q', '-m', 'init'])
    const bad = '--- a/a.txt\n+++ b/a.txt\n@@ -1 +1 @@\n-altro\n+nuovo\n'
    expect(spawnSync('git', ['apply', '--check'], { cwd, input: bad }).status).not.toBe(0)
  })
})
