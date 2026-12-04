import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { npmPageUrl, packageArgs, parsePackageAction, parsePackageJson } from '@shared/git-packages'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => ({ root: '', output: [] as string[] }))
vi.mock('../src/main/services/git', () => ({ repoPath: async () => store.root }))
vi.mock('../src/main/services/git-hooks', () => ({
  emitOutput: (e: { text: string }) => void store.output.push(e.text),
}))

import { packagesInfo, packagesRun, packagesSave, scriptCommand } from '../src/main/services/git-packages'

describe('pacchetti: logica', () => {
  const add = { kind: 'add' as const, specs: ['zod@3'], type: 'devDependencies' as const }

  it('costruisce i comandi per ogni gestore e tipo di dipendenza', () => {
    expect(packageArgs({ pm: 'npm', berry: false }, add)).toEqual(['install', '--save-dev', 'zod@3'])
    expect(packageArgs({ pm: 'pnpm', berry: false }, add, true)).toEqual(['add', '-w', '--save-dev', 'zod@3'])
    expect(packageArgs({ pm: 'yarn', berry: true }, add, true)).toEqual(['add', '--dev', 'zod@3'])
    expect(packageArgs({ pm: 'npm', berry: false }, { kind: 'remove', name: 'zod' })).toEqual([
      'uninstall',
      'zod',
    ])
    expect(packageArgs({ pm: 'pnpm', berry: false }, { kind: 'install' })).toEqual(['install'])
  })

  it('rifiuta nomi che diventerebbero opzioni o comandi', () => {
    for (const bad of ['-g', 'a;rm', 'a&b', '../x', 'https://x.test/a.tgz'])
      expect(() => parsePackageAction({ kind: 'add', specs: [bad], type: 'dependencies' })).toThrow()
    expect(() => parsePackageAction({ kind: 'remove', name: '--force' })).toThrow()
    expect(() => parsePackageAction({ kind: 'add', specs: ['zod'], type: 'altro' })).toThrow()
  })

  it('controlla il package.json e costruisce il link a npm', () => {
    expect(() => parsePackageJson('{')).toThrow(/JSON non valido/)
    expect(() => parsePackageJson('{"dependencies":[1]}')).toThrow(/dependencies/)
    expect(npmPageUrl('@types/node')).toBe('https://www.npmjs.com/package/@types/node')
    expect(npmPageUrl('x?y')).toBe('https://www.npmjs.com/')
  })
})

describe('pacchetti: servizio', () => {
  const initial =
    '{\r\n  "dependencies": { "zod": "^3.0.0" },\r\n  "devDependencies": { "vitest": "1" }\r\n}\r\n'
  const file = () => path.join(store.root, 'package.json')
  const oldPath = process.env.PATH
  beforeAll(async () => {
    store.root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'devhub-pkg-')))
    await fs.writeFile(file(), initial)
    await fs.writeFile(path.join(store.root, 'pnpm-lock.yaml'), '')
    await fs.mkdir(path.join(store.root, 'node_modules/zod'), { recursive: true })
    await fs.writeFile(path.join(store.root, 'node_modules/zod/package.json'), '{"version":"3.2.1"}')
  })
  afterAll(async () => {
    process.env.PATH = oldPath
    await fs.rm(store.root, { recursive: true, force: true })
  })

  it('riconosce il gestore ed elenca le dipendenze con la versione installata', async () => {
    const info = await packagesInfo('r1')
    expect(info).toMatchObject({ pm: 'pnpm', lockfile: 'pnpm-lock.yaml', hasNodeModules: true })
    expect(info.packages).toEqual([
      { name: 'zod', type: 'dependencies', range: '^3.0.0', installed: '3.2.1' },
      { name: 'vitest', type: 'devDependencies', range: '1', installed: null },
    ])
  })

  it('salva mantenendo gli a capo e non sovrascrive un file cambiato', async () => {
    await packagesSave('r1', '{\n  "name": "x"\n}', initial)
    expect(await fs.readFile(file(), 'utf-8')).toBe('{\r\n  "name": "x"\r\n}\r\n')
    await expect(packagesSave('r1', '{}', initial)).rejects.toThrow(/cambiato su disco/)
  })

  it('prepara solo script esistenti e con un nome innocuo', async () => {
    await fs.writeFile(file(), '{"scripts":{"test:unit":"vitest","a&b":"echo"}}')
    expect((await packagesInfo('r1')).scripts.map((s) => s.name)).toEqual(['test:unit', 'a&b'])
    expect(await scriptCommand('r1', 'test:unit')).toEqual({
      cwd: store.root,
      parts: ['pnpm', 'run', 'test:unit'],
    })
    await expect(scriptCommand('r1', 'a&b')).rejects.toThrow(/caratteri/)
    await expect(scriptCommand('r1', 'manca')).rejects.toThrow(/non è più/)
  })

  it.skipIf(process.platform === 'win32')('esegue il gestore nella repo e ne mostra l’output', async () => {
    const bin = path.join(store.root, 'bin')
    await fs.mkdir(bin)
    await fs.writeFile(path.join(bin, 'pnpm'), '#!/bin/sh\necho "argomenti: $*"\n', { mode: 0o755 })
    process.env.PATH = `${bin}${path.delimiter}${oldPath}`
    const result = await packagesRun('r1', 'run', { kind: 'add', specs: ['zod'], type: 'peerDependencies' })
    expect(result).toEqual({ ok: true, stopped: false, note: '' })
    expect(store.output.join('')).toContain('argomenti: add --save-peer zod')
  })
})
