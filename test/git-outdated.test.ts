import { outdatedArgs, parseOutdated } from '@shared/git-outdated'
import { parsePackageAction } from '@shared/git-packages'
import { describe, expect, it } from 'vitest'

describe('parseOutdated', () => {
  it('legge il formato di pnpm e lo ordina per nome', () => {
    const raw = JSON.stringify({
      glob: {
        current: '15.0.0',
        latest: '15.0.3',
        wanted: '15.0.0',
        isDeprecated: false,
        dependencyType: 'dependencies',
      },
      '@types/adm-zip': { current: '0.6.0', latest: '0.6.0', wanted: '0.6.0', isDeprecated: true },
    })
    expect(parseOutdated(raw)).toEqual([
      {
        name: '@types/adm-zip',
        current: '0.6.0',
        wanted: '0.6.0',
        latest: '0.6.0',
        deprecated: true,
        type: null,
      },
      { name: 'glob', current: '15.0.0', wanted: '15.0.0', latest: '15.0.3', deprecated: false, type: null },
    ])
  })

  it('accetta il formato di npm, dove una versione può mancare', () => {
    const raw = JSON.stringify({
      zod: { wanted: '3.25.1', latest: '4.0.0', dependent: 'app', location: 'x' },
    })
    expect(parseOutdated(raw)).toEqual([
      { name: 'zod', current: null, wanted: '3.25.1', latest: '4.0.0', deprecated: false, type: null },
    ])
  })

  it('senza output né aggiornamenti: lista vuota', () => {
    expect(parseOutdated('')).toEqual([])
    expect(parseOutdated('{}')).toEqual([])
  })

  it('scarta nomi non validi e voci senza versione più recente', () => {
    const raw = JSON.stringify({
      '../evil': { latest: '1.0.0' },
      ok: { current: '1.0.0' },
      fine: { latest: '2.0.0' },
    })
    expect(parseOutdated(raw).map((p) => p.name)).toEqual(['fine'])
  })

  it('output che non è un elenco: errore leggibile', () => {
    expect(() => parseOutdated('non json')).toThrow('elenco leggibile')
    expect(() => parseOutdated('[]')).toThrow('elenco leggibile')
  })
})

describe('outdatedArgs', () => {
  it('argomenti fissi per npm e pnpm, nessuno per Yarn', () => {
    expect(outdatedArgs('npm')).toEqual(['outdated', '--json'])
    expect(outdatedArgs('pnpm')).toEqual(['outdated', '--format', 'json'])
    expect(outdatedArgs('yarn')).toBeNull()
  })
})

describe('aggiornamento di un pacchetto', () => {
  it('l’azione add accetta il tag latest con la sezione giusta', () => {
    expect(
      parsePackageAction({ kind: 'add', specs: ['@types/node@latest'], type: 'devDependencies' }),
    ).toEqual({
      kind: 'add',
      specs: ['@types/node@latest'],
      type: 'devDependencies',
    })
  })
})
