import os from 'node:os'
import { isTerminalId, parseTerminalStart, ptyLoadMessage, terminalSize } from '@shared/terminal'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({ spawned: [] as FakePty[] }))
interface FakePty {
  file: string
  cwd: string
  env: Record<string, string>
  written: string[]
  killed: boolean
  data: (text: string) => void
  exit: (code: number) => void
}

vi.mock('node-pty', () => ({
  spawn: (file: string, _args: string[], options: { cwd: string; env: Record<string, string> }) => {
    const pty: FakePty = {
      file,
      cwd: options.cwd,
      env: options.env,
      written: [],
      killed: false,
      data: () => undefined,
      exit: () => undefined,
    }
    fake.spawned.push(pty)
    return {
      write: (text: string) => pty.written.push(text),
      resize: () => undefined,
      kill: () => {
        pty.killed = true
      },
      onData: (cb: (text: string) => void) => {
        pty.data = cb
      },
      onExit: (cb: (e: { exitCode: number }) => void) => {
        pty.exit = (exitCode) => cb({ exitCode })
      },
    }
  },
}))

import {
  startTerminal,
  stopAllTerminals,
  stopTerminal,
  terminalShells,
  writeTerminal,
} from '../src/main/services/terminal'

const ID = 'term-0001'
const input = (over: Record<string, unknown> = {}) => ({
  id: ID,
  shell: terminalShells()[0]?.id,
  cwd: '',
  cols: 80,
  rows: 24,
  ...over,
})
const owner = () => {
  const out: string[] = []
  const codes: number[] = []
  return {
    out,
    codes,
    id: 1,
    data: (e: { data: string }) => void out.push(e.data),
    exit: (e: { code: number }) => void codes.push(e.code),
  }
}

describe('terminale: controlli sull’input', () => {
  it('accetta solo id e shell previsti e limita le dimensioni', () => {
    expect(isTerminalId('a'.repeat(8))).toBe(true)
    expect(isTerminalId('../x')).toBe(false)
    expect(() => parseTerminalStart({ id: ID, shell: 'rm -rf' })).toThrow()
    expect(() => parseTerminalStart({ id: 'x', shell: 'cmd' })).toThrow()
    expect(terminalSize(0, 10_000)).toEqual({ cols: 2, rows: 300 })
    expect(terminalSize('a', undefined)).toEqual({ cols: 80, rows: 24 })
  })
})

describe('terminale: servizio', () => {
  beforeEach(() => {
    fake.spawned.length = 0
  })
  afterEach(stopAllTerminals)

  it('parte nella cartella utente, inoltra output e input, segnala la fine', async () => {
    const o = owner()
    await startTerminal(input(), o)
    const pty = fake.spawned[0] as FakePty
    expect(pty.cwd).toBe(os.homedir())
    expect(pty.env.TERM).toBe('xterm-256color')
    expect(pty.env.ELECTRON_RUN_AS_NODE).toBeUndefined()
    pty.data('ciao')
    writeTerminal(1, ID, 'ls\r')
    writeTerminal(2, ID, 'estraneo')
    expect(o.out).toEqual(['ciao'])
    expect(pty.written).toEqual(['ls\r'])
    pty.exit(3)
    expect(o.codes).toEqual([3])
  })

  it('con una cartella inesistente non parte', async () => {
    await expect(startTerminal(input({ cwd: '/non/esiste/qui' }), owner())).rejects.toThrow(/non esiste/)
    expect(fake.spawned).toHaveLength(0)
  })

  it('lo chiude solo chi lo ha aperto', async () => {
    await startTerminal(input(), owner())
    stopTerminal(2, ID)
    expect(fake.spawned[0]?.killed).toBe(false)
    stopTerminal(1, ID)
    expect(fake.spawned[0]?.killed).toBe(true)
  })
})

describe('ptyLoadMessage', () => {
  it('spiega la glibc troppo vecchia senza citare pnpm', () => {
    const err = new Error(
      "/lib/x86_64-linux-gnu/libc.so.6: version `GLIBC_2.42' not found (required by pty.node)",
    )
    const msg = ptyLoadMessage(err, true)
    expect(msg).toContain('glibc 2.42')
    expect(msg).not.toContain('pnpm')
  })
  it('in sviluppo suggerisce pnpm install', () => {
    expect(ptyLoadMessage(new Error('Cannot find module'), false)).toContain('pnpm install')
  })
  it("nell'app installata mostra la causa", () => {
    expect(ptyLoadMessage(new Error('boom\nstack'), true)).toBe('Il terminale non è disponibile: boom')
  })
})
