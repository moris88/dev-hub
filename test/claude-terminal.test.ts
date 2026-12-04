import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  calls: [] as { command: string; args: string[]; cwd: string }[],
  installed: true,
  failing: new Set<string>(),
}))
vi.mock('node:child_process', () => ({
  execFile: (_f: string, _a: string[], _o: unknown, done: (e: Error | null, out: string) => void) =>
    done(state.installed ? null : new Error('ENOENT'), '2.1.0 (Claude Code)'),
  spawn: (command: string, args: string[], options: { cwd: string }) => {
    state.calls.push({ command, args, cwd: options.cwd })
    const child = Object.assign(new EventEmitter(), { unref: () => undefined })
    queueMicrotask(() =>
      state.failing.has(command) ? child.emit('error', new Error('ENOENT')) : child.emit('spawn'),
    )
    return child
  },
}))

import { openClaudeCode } from '../src/main/services/claude-terminal'

const dir = mkdtempSync(path.join(os.tmpdir(), 'claude-dir-'))
const original = process.platform
const platform = (p: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value: p })

beforeEach(() => {
  state.calls.length = 0
  state.installed = true
  state.failing.clear()
  platform(original)
})
afterAll(() => {
  platform(original)
  rmSync(dir, { recursive: true, force: true })
})

describe('avvio di Claude Code', () => {
  it('non avvia mai senza una cartella valida', async () => {
    for (const bad of ['', '   ', undefined, 'relativa/cartella', path.join(dir, 'manca')])
      await expect(openClaudeCode(bad)).rejects.toThrow()
    expect(state.calls).toEqual([])
  })
  it('non apre il terminale se Claude Code manca', async () => {
    state.installed = false
    await expect(openClaudeCode(dir)).rejects.toThrow(/non risulta installato/)
    expect(state.calls).toEqual([])
  })
  it('su Windows usa Windows Terminal o la console, col percorso solo nel cwd', async () => {
    platform('win32')
    state.failing.add('wt.exe')
    await openClaudeCode(dir)
    expect(state.calls.map((c) => c.command)).toEqual(['wt.exe', 'cmd.exe'])
    expect(state.calls[1]).toMatchObject({ args: ['/c', 'start', 'cmd.exe', '/k', 'claude'], cwd: dir })
  })
  it('su Windows rifiuta una cartella con un finto claude', async () => {
    platform('win32')
    const fake = path.join(dir, 'claude.cmd')
    writeFileSync(fake, '')
    await expect(openClaudeCode(dir)).rejects.toThrow(/claude\.cmd/)
    rmSync(fake)
    expect(state.calls).toEqual([])
  })
})
