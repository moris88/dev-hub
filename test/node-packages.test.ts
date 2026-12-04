import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { explainNpmError, globalInstallArgs, parsePackageSpec } from '@shared/node-packages'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { installGlobalPackage } from '../src/main/services/node-packages'

describe('pacchetti npm globali', () => {
  it('accetta nomi, scope, versioni e tag', () => {
    for (const ok of ['typescript', ' pnpm@9 ', '@angular/cli', '@vue/cli@5.0.8', 'npm@latest'])
      expect(parsePackageSpec(ok)).toBe(ok.trim())
  })
  it('rifiuta opzioni, percorsi, URL, archivi, più pacchetti e caratteri di shell', () => {
    for (const bad of [
      '',
      '-g',
      '--prefix=x',
      './pkg',
      'a b',
      'a;rm',
      'a&&b',
      'a@^1',
      'user/repo',
      'x.tgz',
      'https://x.it/a',
      'file:../a',
    ])
      expect(() => parsePackageSpec(bad), bad).toThrow()
  })
  it('l’installazione è sempre globale', () => {
    expect(globalInstallArgs('typescript')).toContain('--global')
  })
  it('spiega gli errori comuni', () => {
    expect(explainNpmError('npm error code E404')).toMatch(/non trovati/)
    expect(explainNpmError('boh')).toBe('')
  })
})

describe.skipIf(process.platform === 'win32')('installazione con un npm finto', () => {
  let dir = ''
  const oldPath = process.env.PATH
  beforeAll(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'npm-finto-'))
    const npm = path.join(dir, 'npm')
    writeFileSync(
      npm,
      '#!/bin/sh\necho "$@"\ncase "$*" in *manca*) echo "npm error code E404" >&2; exit 1;; *lento*) sleep 30;; esac\n',
    )
    chmodSync(npm, 0o755)
    process.env.PATH = `${dir}${path.delimiter}${oldPath}`
  })
  afterAll(() => {
    process.env.PATH = oldPath
    rmSync(dir, { recursive: true, force: true })
  })

  it('invia l’output in diretta e riporta l’esito', async () => {
    let text = ''
    const r = await installGlobalPackage('a', 'cowsay', (e) => {
      text += e.text
    })
    expect(r.exitCode).toBe(0)
    expect(r.error).toBeUndefined()
    expect(text).toContain('install --global')
  })
  it('spiega un fallimento', async () => {
    const r = await installGlobalPackage('b', 'manca', () => undefined)
    expect(r.error).toMatch(/non trovati/)
  })
  it('ferma l’installazione alla scadenza e libera il posto', async () => {
    const r = await installGlobalPackage('c', 'lento', () => undefined, 200)
    expect(r.timedOut).toBe(true)
    expect((await installGlobalPackage('d', 'cowsay', () => undefined)).exitCode).toBe(0)
  })
})
