import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  calls: [] as { command: string; args: string[]; cwd: string }[],
  installed: true,
}))
vi.mock('node:child_process', () => ({
  execFile: (_f: string, _a: string[], _o: unknown, done: (e: Error | null, out: string) => void) =>
    done(state.installed ? null : new Error('ENOENT'), '2.1.0 (Claude Code)'),
}))
vi.mock('node-pty', () => ({
  spawn: (command: string, args: string[], options: { cwd: string }) => {
    state.calls.push({ command, args, cwd: options.cwd })
    return { onData: () => undefined, onExit: () => undefined, kill: () => undefined }
  },
}))

import { startTerminal, stopAllTerminals, terminalShells } from '../src/main/services/terminal'

const open = (cwd: unknown) =>
  startTerminal(
    { id: 'claude-0001', shell: 'claude', cwd, cols: 80, rows: 24 },
    { id: 1, data: () => undefined, exit: () => undefined },
  )

const dir = mkdtempSync(path.join(os.tmpdir(), 'claude-dir-'))
const original = process.platform
const platform = (p: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value: p })

beforeEach(() => {
  state.calls.length = 0
  state.installed = true
  platform(original)
  stopAllTerminals()
})
afterAll(() => {
  platform(original)
  rmSync(dir, { recursive: true, force: true })
})

describe('avvio di Claude Code', () => {
  it('non avvia mai senza una cartella valida', async () => {
    for (const bad of ['', '   ', undefined, 'relativa/cartella', path.join(dir, 'manca')])
      await expect(open(bad)).rejects.toThrow()
    expect(state.calls).toEqual([])
  })
  it('non parte se Claude Code manca', async () => {
    state.installed = false
    await expect(open(dir)).rejects.toThrow(/non risulta installato/)
    expect(state.calls).toEqual([])
  })
  it('su Windows lancia claude nel terminale integrato, col percorso solo nel cwd', async () => {
    platform('win32')
    await open(dir)
    expect(state.calls).toHaveLength(1)
    expect(state.calls[0]).toMatchObject({ args: ['/d', '/c', 'claude'], cwd: dir })
    expect(state.calls[0]?.command).toMatch(/cmd\.exe$/)
    expect(terminalShells().map((s) => s.id)).not.toContain('claude')
  })
  it('su Windows rifiuta una cartella con un finto claude', async () => {
    platform('win32')
    const fake = path.join(dir, 'claude.cmd')
    writeFileSync(fake, '')
    await expect(open(dir)).rejects.toThrow(/claude\.cmd/)
    rmSync(fake)
    expect(state.calls).toEqual([])
  })
})
