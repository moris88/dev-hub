import {
  defaultVersion,
  managerArgs,
  mergePath,
  parseAvailable,
  parseInstalled,
  parseNodeVersion,
} from '@shared/node-versions'
import { describe, expect, it } from 'vitest'

describe('versioni di Node', () => {
  it('nvm-windows: elenco installate con quella in uso', () => {
    const out = '\r\n  * 20.11.0 (Currently using 64-bit executable)\r\n    18.19.1\r\n    16.20.2\r\n'
    expect(parseInstalled(out)).toEqual([
      { version: '20.11.0', current: true },
      { version: '18.19.1', current: false },
      { version: '16.20.2', current: false },
    ])
  })
  it('nvm: salta gli alias e segna quella in uso con «->»', () => {
    const out = [
      '       v18.19.1',
      '->     v20.11.0',
      '         system',
      'default -> 20 (-> v20.11.0)',
      'lts/iron -> v20.11.0',
    ].join('\n')
    expect(parseInstalled(out)).toEqual([
      { version: '20.11.0', current: true },
      { version: '18.19.1', current: false },
    ])
  })
  it('fnm: «*» è la versione attiva, «system» e gli alias si ignorano', () => {
    const out = '* v20.11.0 default\n* v18.19.1\n* system\n'
    expect(parseInstalled(out).map((v) => v.version)).toEqual(['20.11.0', '18.19.1'])
  })
  it('fnm: in uso è solo la versione «default», anche se tutte hanno «*»', () => {
    expect(parseInstalled('* v18.19.1\n* v20.11.0 default\n')).toEqual([
      { version: '20.11.0', current: true },
      { version: '18.19.1', current: false },
    ])
  })
  it('nvm (Linux): in uso è il «default», non il Node nel PATH di Dev Hub segnato con «->»', () => {
    const out = [
      '->     v24.21.0 *',
      '       v24.24.0 *',
      'default -> 24.24.0 (-> v24.24.0 *)',
      'node -> stable (-> v24.24.0 *) (default)',
    ].join('\n')
    expect(parseInstalled(out)).toEqual([
      { version: '24.24.0', current: true },
      { version: '24.21.0', current: false },
    ])
    expect(defaultVersion(out)).toBe('24.24.0')
    expect(defaultVersion('       v18.19.1')).toBeNull()
  })
  it('disponibili: tabella di nvm-windows e righe di ls-remote, dal più recente e senza doppioni', () => {
    const table =
      '|   CURRENT    |     LTS      |  OLD STABLE  | OLD UNSTABLE |\n|   22.1.0     |   20.12.2    |   0.12.18    |   0.11.16    |\n|   22.0.0     |   20.12.1    |   0.12.17    |   0.11.15    |'
    expect(parseAvailable(table, 4)).toEqual(['22.1.0', '22.0.0', '20.12.2', '20.12.1'])
    expect(parseAvailable('        v18.19.0   (LTS: Hydrogen)\nv20.11.1 (Iron)\nv20.11.1', 5)).toEqual([
      '20.11.1',
      '18.19.0',
    ])
  })
  it('versione da node --version e fnm current', () => {
    expect(parseNodeVersion('v22.3.0\n')).toBe('22.3.0')
    expect(parseNodeVersion('none')).toBeNull()
  })
  it('comandi per gestore e azione; versioni non valide rifiutate', () => {
    expect(managerArgs('fnm', 'use', '20.11.0')).toEqual(['default', '20.11.0'])
    expect(managerArgs('nvm', 'use', '20.11.0')).toEqual(['alias', 'default', '20.11.0'])
    expect(managerArgs('nvm-windows', 'use', '20.11.0')).toEqual(['use', '20.11.0'])
    expect(managerArgs('fnm', 'uninstall', '18.19.1')).toEqual(['uninstall', '18.19.1'])
    expect(() => managerArgs('fnm', 'install', '20; rm -rf /')).toThrow()
  })
  it('PATH da registro: sistema, poi utente, poi quello già in uso, senza doppioni', () => {
    const env = { USERPROFILE: 'C:\\Users\\moris', Path: 'x' }
    const merged = mergePath(
      'C:\\Old\\bin;C:\\Windows\\system32',
      'C:\\Windows\\system32;C:\\Program Files\\nodejs\\',
      '%USERPROFILE%\\AppData\\Local\\pnpm;C:\\Program Files\\nodejs',
      env,
    )
    expect(merged).toBe(
      [
        'C:\\Windows\\system32',
        'C:\\Program Files\\nodejs\\',
        'C:\\Users\\moris\\AppData\\Local\\pnpm',
        'C:\\Old\\bin',
      ].join(';'),
    )
  })
  it('PATH da registro: le variabili sconosciute restano come sono e le voci vuote spariscono', () => {
    expect(mergePath(';;C:\\a;', '%NOPE%\\b;;', '', {})).toBe('%NOPE%\\b;C:\\a')
  })
})
