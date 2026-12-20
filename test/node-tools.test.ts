import {
  globalInstallSpecs,
  isNewerVersion,
  latestVersion,
  parseGlobalVersions,
  pickInstalledVersion,
  prependPath,
} from '@shared/node-versions'
import { describe, expect, it } from 'vitest'

describe('versioni di npm, pnpm e yarn in una versione di Node', () => {
  it('confronta le versioni semver', () => {
    expect(isNewerVersion('11.0.1', '11.0.0')).toBe(true)
    expect(isNewerVersion('12.0.0', '11.21.3')).toBe(true)
    expect(isNewerVersion('11.0.0', '11.0.0')).toBe(false)
    expect(isNewerVersion('10.9.9', '11.0.0')).toBe(false)
    expect(isNewerVersion('x', '11.0.0')).toBe(false)
  })

  it('legge le versioni globali da npm ls --json', () => {
    const json = JSON.stringify({
      dependencies: { pnpm: { version: '11.0.0' }, yarn: { version: '1.22.22' }, rotto: {} },
    })
    expect(parseGlobalVersions(json)).toEqual({ pnpm: '11.0.0', yarn: '1.22.22' })
    expect(parseGlobalVersions('non è json')).toEqual({})
    expect(parseGlobalVersions('{}')).toEqual({})
  })

  it('prende la versione più recente da npm view (stringa o elenco)', () => {
    expect(latestVersion('["11.0.0","11.0.1","10.9.0"]')).toBe('11.0.1')
    expect(latestVersion('"1.22.22"')).toBe('1.22.22')
    expect(latestVersion('[]')).toBeNull()
    expect(latestVersion('errore')).toBeNull()
  })

  it('pnpm e yarn da installare: solo nomi noti, senza doppioni', () => {
    expect(globalInstallSpecs(['yarn', 'pnpm', 'pnpm'])).toEqual(['pnpm@11', 'yarn@1'])
    expect(globalInstallSpecs(['npm', 'rm -rf', 3])).toEqual([])
  })
})

describe('cartella di riferimento per npm, pnpm e yarn', () => {
  it('l’alias di nvm si risolve sulla versione installata', () => {
    expect(pickInstalledVersion('26.15.1\n', ['26.15.1', '20.11.0'])).toBe('26.15.1')
    expect(pickInstalledVersion('26', ['26.1.0', '26.15.1', '20.11.0'])).toBe('26.15.1')
    expect(pickInstalledVersion('v20.11.0', ['26.15.1'])).toBeNull()
    expect(pickInstalledVersion('lts/*', ['26.15.1'])).toBeNull()
  })

  it('il PATH mette la cartella in testa senza doppioni', () => {
    expect(prependPath('/usr/bin:/bin', ['/home/u/.nvm/bin'], ':')).toBe('/home/u/.nvm/bin:/usr/bin:/bin')
    expect(prependPath('/usr/bin:/home/u/.nvm/bin/', ['/home/u/.nvm/bin'], ':')).toBe(
      '/home/u/.nvm/bin:/usr/bin',
    )
    expect(prependPath('C:\\Windows;c:\\nvm\\v20', ['C:\\NVM\\v20\\'], ';')).toBe(
      'C:\\NVM\\v20\\;C:\\Windows',
    )
  })
})
