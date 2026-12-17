import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  auditArgs,
  auditToMarkdown,
  buildMigrationPrompt,
  detectPackageManager,
  fixArgs,
  forceFixSteps,
  isPackageName,
  minVersion,
  parseAudit,
  parseYarnBerryAudit,
} from '../src/shared/git-audit'

const fx = (name: string) => readFileSync(path.join(__dirname, 'fixtures/audit', name), 'utf-8')
const NOW = '2026-12-04T10:00:00Z'

describe('gestore dal lockfile', () => {
  it('riconosce i tre gestori e Yarn 2+', () => {
    expect(detectPackageManager(['package.json', 'pnpm-lock.yaml'])?.pm).toBe('pnpm')
    expect(detectPackageManager(['package-lock.json'])?.pm).toBe('npm')
    expect(detectPackageManager(['yarn.lock'])).toMatchObject({
      pm: 'yarn',
      berry: false,
    })
    expect(detectPackageManager(['yarn.lock'], 'yarn@4.9.2')).toMatchObject({
      pm: 'yarn',
      berry: true,
    })
    expect(detectPackageManager(['yarn.lock'], '', true)?.berry).toBe(true)
    expect(detectPackageManager(['package.json'])).toBeNull()
  })

  it('con due lockfile vince il campo packageManager', () => {
    expect(detectPackageManager(['package-lock.json', 'pnpm-lock.yaml'], 'npm@10.0.0')?.pm).toBe('npm')
  })

  it('argomenti costanti e correzioni per gestore', () => {
    expect(auditArgs('npm', false)).toEqual(['audit', '--json'])
    expect(auditArgs('yarn', true)).toEqual(['npm', 'audit', '--json'])
    expect(fixArgs('npm', false, [])).toEqual(['audit', 'fix'])
    expect(fixArgs('pnpm', false, [])).toEqual(['audit', '--fix=update'])
    expect(fixArgs('yarn', false, ['a', 'b'])).toEqual(['upgrade', 'a', 'b'])
    expect(fixArgs('yarn', false, [])).toBeNull()
    expect(fixArgs('yarn', true, ['a'])).toBeNull()
    expect(forceFixSteps('npm', false, [])).toEqual([['audit', 'fix', '--force']])
    expect(forceFixSteps('pnpm', false, ['a'])).toEqual([
      ['update', '--latest', 'a'],
      ['audit', '--fix=override'],
    ])
    expect(forceFixSteps('pnpm', false, [])).toEqual([['audit', '--fix=override']])
    expect(forceFixSteps('yarn', false, ['a'])).toEqual([['upgrade', '--latest', 'a']])
    expect(forceFixSteps('yarn', false, [])).toBeNull()
    expect(forceFixSteps('yarn', true, ['a'])).toBeNull()
  })

  it('nomi di pacchetto validi e niente opzioni camuffate', () => {
    expect(isPackageName('lodash')).toBe(true)
    expect(isPackageName('@scope/pkg')).toBe(true)
    for (const bad of ['--force', '-x', 'a b', 'a;rm', '../x', '', '$(x)'])
      expect(isPackageName(bad), bad).toBe(false)
  })
})

describe('parser su output reali', () => {
  it('npm audit (formato 2)', () => {
    const r = parseAudit('npm', false, fx('npm.json'), NOW)
    expect(r.total).toBe(2)
    expect(r.vulns.map((v) => v.name)).toEqual(['minimist', 'lodash'])
    expect(r.vulns[0]).toMatchObject({
      severity: 'critical',
      direct: true,
      fix: 'safe',
      fixVersion: '1.2.8',
    })
    expect(r.counts).toMatchObject({ critical: 1, high: 1 })
    expect(r.vulns[1]?.advisories).toBeGreaterThan(1)
  })

  it('pnpm audit: avvisi raggruppati per pacchetto, diretta e correzione', () => {
    const r = parseAudit('pnpm', false, fx('pnpm.json'), NOW)
    expect(r.vulns.map((v) => v.name).sort()).toEqual(['lodash', 'minimist'])
    const mini = r.vulns.find((v) => v.name === 'minimist')
    expect(mini).toMatchObject({
      direct: true,
      fix: 'safe',
      installed: '1.2.0',
    })
    expect(mini?.advisories).toBeGreaterThanOrEqual(2)
    expect(mini?.fixVersion).toMatch(/^1\.2\.\d+$/)
    const lodash = r.vulns.find((v) => v.name === 'lodash')
    expect(lodash?.fix).toBe('safe')
    expect(Number(lodash?.fixVersion.split('.')[1])).toBeGreaterThanOrEqual(17)
  })

  it('pnpm audit: badge produzione o sviluppo dal percorso e dalle dipendenze del package.json', () => {
    const advisory = (name: string, paths: string[]) => ({
      module_name: name,
      severity: 'high',
      title: `vuln ${name}`,
      url: 'https://example.test',
      vulnerable_versions: '<1.0.0',
      patched_versions: '>=1.0.0',
      findings: [{ version: '0.9.0', paths }],
    })
    const json = {
      advisories: {
        1: advisory('semver', ['.>electron-updater>semver']),
        2: advisory('tar', ['.>electron-builder>app-builder-lib>tar']),
        3: advisory('minimatch', ['.>electron-builder>minimatch', '.>electron-updater>minimatch']),
      },
    }
    const raw = JSON.stringify(json)
    const scopes = (prod?: string[]) =>
      Object.fromEntries(parseAudit('pnpm', false, raw, NOW, prod).vulns.map((v) => [v.name, v.scope]))
    // senza l'elenco di produzione il badge non si sa: null
    expect(scopes()).toEqual({ semver: null, tar: null, minimatch: null })
    // con l'elenco: passa da una dipendenza di produzione = produzione; altrimenti sviluppo
    expect(scopes(['electron-updater'])).toEqual({
      semver: 'prod',
      tar: 'dev',
      minimatch: 'prod',
    })
    expect(scopes(['electron-updater', 'electron-builder'])).toEqual({
      semver: 'prod',
      tar: 'prod',
      minimatch: 'prod',
    })
    expect(scopes(['react'])).toEqual({
      semver: 'dev',
      tar: 'dev',
      minimatch: 'dev',
    })
  })

  it('npm e yarn non hanno il dato: badge assente', () => {
    expect(
      parseAudit('yarn', false, fx('yarn1.ndjson'), NOW, ['lodash']).vulns.every((v) => v.scope === null),
    ).toBe(true)
  })

  it('yarn 1: righe JSON, avvisi raggruppati', () => {
    const r = parseAudit('yarn', false, fx('yarn1.ndjson'), NOW)
    expect(r.vulns.map((v) => v.name).sort()).toEqual(['lodash', 'minimist'])
    expect(r.vulns.every((v) => v.direct)).toBe(true)
    expect(r.total).toBe(2)
  })

  it('output non riconosciuto o errore del gestore: lancia', () => {
    expect(() => parseAudit('npm', false, 'non è json', NOW)).toThrow(/non riconosciuto/)
    expect(() =>
      parseAudit('npm', false, '{"error":{"code":"ENOAUDIT","summary":"audit non disponibile"}}', NOW),
    ).toThrow(/audit non disponibile/)
    expect(() => parseAudit('yarn', false, 'testo qualsiasi', NOW)).toThrow(/non riconosciuto/)
  })

  it('nessuna vulnerabilità: report vuoto', () => {
    const r = parseAudit(
      'npm',
      false,
      '{"auditReportVersion":2,"vulnerabilities":{},"metadata":{"vulnerabilities":{"total":0}}}',
      NOW,
    )
    expect(r.total).toBe(0)
    expect(auditToMarkdown(r, { repo: 'x', date: 'oggi' })).toContain('Nessuna vulnerabilità')
  })

  it('un salto di versione maggiore è segnalato (pnpm)', () => {
    const json = JSON.stringify({
      advisories: {
        '1': {
          module_name: 'old',
          severity: 'high',
          title: 'T',
          url: 'u',
          vulnerable_versions: '<2.0.0',
          patched_versions: '>=2.0.1',
          findings: [{ version: '1.4.0', paths: ['.>app>old'] }],
        },
      },
      metadata: { vulnerabilities: { high: 1 } },
    })
    const r = parseAudit('pnpm', false, json, NOW)
    expect(r.vulns[0]).toMatchObject({
      fix: 'major',
      fixVersion: '2.0.1',
      direct: false,
    })
  })

  it('senza versione corretta: nessuna correzione', () => {
    const json = JSON.stringify({
      advisories: {
        '1': {
          module_name: 'x',
          severity: 'low',
          title: 'T',
          url: '',
          vulnerable_versions: '*',
          patched_versions: '<0.0.0',
          findings: [],
        },
      },
    })
    expect(parseAudit('pnpm', false, json, NOW).vulns[0]?.fix).toBe('none')
  })

  it('yarn 2+ (formato non verificato): legge le righe con children, correzione sconosciuta', () => {
    const line = JSON.stringify({
      value: 'minimist',
      children: {
        ID: 1,
        Issue: 'Prototype Pollution',
        URL: 'u',
        Severity: 'critical',
        'Vulnerable Versions': '<1.2.6',
        'Tree Versions': ['1.2.0'],
        Dependents: ['a@workspace:.'],
      },
    })
    const r = parseYarnBerryAudit(line, NOW)
    expect(r.vulns[0]).toMatchObject({
      name: 'minimist',
      severity: 'critical',
      installed: '1.2.0',
      fix: 'unknown',
      direct: null,
    })
  })
})

describe('report e prompt', () => {
  it('il report ordina per gravità e separa migrazioni e pacchetti senza correzione', () => {
    const r = parseAudit('npm', false, fx('npm.json'), NOW)
    r.vulns.push({
      name: 'a|b',
      severity: 'low',
      title: 'x',
      url: '',
      range: '',
      installed: '1.0.0',
      direct: false,
      fix: 'major',
      fixVersion: '3.0.0',
      advisories: 1,
      scope: null,
    })
    r.vulns.push({
      name: 'morto',
      severity: 'low',
      title: 'y',
      url: '',
      range: '',
      installed: '',
      direct: true,
      fix: 'none',
      fixVersion: '',
      advisories: 1,
      scope: null,
    })
    r.total = r.vulns.length
    const md = auditToMarkdown(r, { repo: 'demo', date: '4/12/2026' })
    expect(md.indexOf('Critica')).toBeLessThan(md.indexOf('Alta'))
    expect(md).toContain('a\\|b')
    expect(md).toContain('## Da migrare a mano')
    expect(md).toContain('## Senza correzione')
  })

  it('minVersion e prompt di migrazione', () => {
    expect(minVersion('>=4.17.21')).toBe('4.17.21')
    expect(minVersion('<0.0.0')).toBe('')
    const p = buildMigrationPrompt({
      name: 'old',
      from: '1.4.0',
      to: '2.0.1',
      title: 'Problema',
      direct: false,
      pm: 'pnpm',
      usages: [{ path: 'src/a.ts', line: 3, text: "import old from 'old'" }],
      language: 'it',
    })
    expect(p).toContain('1.4.0')
    expect(p).toContain('src/a.ts:3')
    expect(p).toContain('indiretta')
  })
})
