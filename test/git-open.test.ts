import { EventEmitter } from 'node:events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  calls: [] as { command: string; args: string[]; cwd: string; shell: boolean }[],
  failing: new Set<string>(),
}))
vi.mock('node:child_process', () => ({
  spawn: (command: string, args: string[], options: { cwd: string; shell?: boolean }) => {
    state.calls.push({ command, args, cwd: options.cwd, shell: options.shell === true })
    const child = Object.assign(new EventEmitter(), { unref: () => undefined })
    queueMicrotask(() =>
      state.failing.has(command) ? child.emit('error', new Error('ENOENT')) : child.emit('spawn'),
    )
    return child
  },
}))
vi.mock('../src/main/services/git', () => ({ repoFolder: async (id: string) => `/repo/${id}` }))

import { openTerminal, openVscode } from '../src/main/services/git-open'

const platform = (p: NodeJS.Platform) => Object.defineProperty(process, 'platform', { value: p })
const original = process.platform

beforeEach(() => {
  state.calls.length = 0
  state.failing.clear()
  platform(original)
})

describe('apri terminale e VS Code', () => {
  it('VS Code parte nella cartella della repo con argomenti fissi', async () => {
    await openVscode('r1')
    expect(state.calls).toEqual([
      { command: 'code', args: ['.'], cwd: '/repo/r1', shell: process.platform === 'win32' },
    ])
  })

  it('se «code» non c’è spiega come installarlo', async () => {
    state.failing.add('code')
    await expect(openVscode('r1')).rejects.toThrow(/comando «code» nel PATH/)
  })

  it('su Windows usa Windows Terminal e, se manca, la console di sistema', async () => {
    platform('win32')
    await openTerminal('r1')
    expect(state.calls[0]).toMatchObject({ command: 'wt.exe', args: ['-d', '.'], cwd: '/repo/r1' })
    state.calls.length = 0
    state.failing.add('wt.exe')
    await openTerminal('r1')
    expect(state.calls.map((c) => c.command)).toEqual(['wt.exe', 'cmd.exe'])
    expect(state.calls[1]).toMatchObject({ args: ['/c', 'start', 'cmd.exe'], cwd: '/repo/r1' })
  })

  it('su Linux senza terminale dà un errore comprensibile', async () => {
    platform('linux')
    for (const term of [
      'x-terminal-emulator',
      'gnome-terminal',
      'konsole',
      'xfce4-terminal',
      'mate-terminal',
      'tilix',
      'kitty',
      'alacritty',
      'xterm',
    ])
      state.failing.add(term)
    await expect(openTerminal('r1')).rejects.toThrow(/Non trovo un terminale/)
  })

  it('su Linux prova il terminale successivo se il primo manca', async () => {
    platform('linux')
    state.failing.add('x-terminal-emulator')
    await expect(openTerminal('r1')).resolves.toBeUndefined()
  })
})
